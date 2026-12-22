import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {serveWindyHub} from '../lib/windyhub';
import type {Identity} from '../lib/permissions';

const actor:Identity={id:'42',username:'staff',email:'staff@example.test',first_name:'Test',last_name:'User',
  roles:['EMPLOYEE'],permissions:['portal.home.view','windyhub.view'],must_change_password:false,photo:null};
const base='https://giris.koyuncuport.com/_group-report/';
const token=Buffer.alloc(32,251).toString('base64url');
const checksum=(s:string)=>createHash('sha256').update(s).digest('hex');
const revision=checksum('release');
const shell='<html><head><link rel="manifest" href="/manifest.webmanifest"></head><body>'+
  '<div id="accountToolbar" hidden><span id="accountName"></span><a id="accountUsers" href="/auth/users" hidden>users</a>'+
  '<button id="accountLogout"></button></div><script type="module" src="./pwa.mjs"></script>'+
  '<script type="module" src="./app.mjs"></script></body></html>';
const files:Record<string,string>={
  'offline-shell.html':shell, 'app.mjs':'export const ready=true;',
  'vendor/pdf-lib.mjs':'export const version="test";', 'sales-2026.json':'["güncel"]',
};
const manifestFor=(contents:Record<string,string>)=>({schema:1,revision,cutoff:'2026-12-21',
  files:Object.entries(contents).map(([name,value])=>({url:'/'+name,sha256:checksum(value),bytes:Buffer.byteLength(value)}))});
const response=(body:string,rev=revision)=>new Response(body,{headers:{'X-WindyHub-Revision':rev}});
function fixture(t:TestContext, get:(name:string)=>Response= name=>name==='offline-manifest.json'?
  response(JSON.stringify(manifestFor(files))):response(files[name])){
  const previous=process.env.WINDYHUB_ORIGIN_TOKEN;
  process.env.WINDYHUB_ORIGIN_TOKEN=token;
  t.after(()=>{
    if(previous===undefined)delete process.env.WINDYHUB_ORIGIN_TOKEN;
    else process.env.WINDYHUB_ORIGIN_TOKEN=previous;
  });
  const calls:Request[]=[];
  t.mock.method(globalThis,'fetch',async(input:RequestInfo|URL,init?:RequestInit)=>{
    const req=new Request(input,init);
    calls.push(req);
    return get(req.url.slice(base.length));
  });
  return calls;
}

test('only portal sessions with individual permission can trigger a private report read',async t=>{
  const calls=fixture(t);
  const denied={...actor,roles:['SUPER_ADMIN'],permissions:['portal.home.view']};
  for(const path of [[],['session'],['sales-2026.json'],['vendor','pdf-lib.mjs']]){
    const unsigned=await serveWindyHub(null,path);
    assert.equal(unsigned.status,path.length?401:303);
    if(!path.length)assert.equal(unsigned.headers.get('location'),'/login');
    assert.equal((await serveWindyHub(denied,path)).status,403);
  }
  for(const path of [['offline-shell.html'],['offline-manifest.json'],['sw.js'],['pwa.mjs'],['assets','login.js'],
    ['..','sales-2026.json'],['a/b.mjs'],['%2Fapp.mjs'],['sales-2026.json.gz']]){
    assert.equal((await serveWindyHub(actor,path)).status,404);
  }
  for(const input of ['',token.slice(1),token+'=',token.slice(1)+'/']){
    process.env.WINDYHUB_ORIGIN_TOKEN=input;
    assert.equal((await serveWindyHub(actor,[])).status,503);
  }
  assert.equal(calls.length,0);
});

test('home, session, lazy modules and JSON use only the fixed authenticated origin and keep navigation local',async t=>{
  const calls=fixture(t);
  const page=await serveWindyHub(actor,[]);
  assert.equal(page.status,200);
  const html=await page.text();
  assert.match(html,/<base href="\/windyhub\/">/);
  assert.ok(html.includes('src="/windyhub-session.js"')&&html.includes('src="./app.mjs"')&&html.includes('href="/"'));
  assert.doesNotMatch(html,/giris\.koyuncuport|_group-report|\.\/pwa\.mjs|\/auth\//);
  assert.ok(!html.includes(token));
  assert.deepEqual(await (await serveWindyHub(actor,['session'])).json(),{subject:actor.id,revision,cutoff:'2026-12-21'});
  for(const name of ['vendor/pdf-lib.mjs','sales-2026.json']){
    const res=await serveWindyHub(actor,name.split('/'));
    assert.equal(res.status,200);
    assert.equal(await res.text(),files[name]);
    assert.match(res.headers.get('content-type')!,name.endsWith('.mjs')?/javascript/:/json/);
    assert.match(res.headers.get('cache-control')!,/no-store/);
    assert.equal(res.headers.has('authorization'),false);
    assert.equal(res.headers.has('location'),false);
  }
  assert.equal((await serveWindyHub(actor,['missing.json'])).status,404);
  const m='offline-manifest.json';
  assert.deepEqual(calls.map(req=>req.url),[m,'offline-shell.html',m,m,'vendor/pdf-lib.mjs',m,'sales-2026.json',m].map(name=>base+name));
  for(const req of calls){
    assert.equal(req.method,'GET');
    assert.equal(req.redirect,'error');
    assert.equal(req.cache,'no-store');
    assert.equal(req.credentials,'omit');
    assert.equal(req.headers.get('authorization'),'Bearer '+token);
    assert.equal(req.headers.get('accept-encoding'),'gzip');
    assert.equal(req.headers.has('cookie'),false);
  }
});

test('upstream failure, redirection, mixed releases and invalid bytes fail closed before serving any report data',async t=>{
  const manifest=manifestFor(files);
  const serialized=JSON.stringify(manifest);
  const file=files['sales-2026.json'];
  let replyManifest=()=>response(serialized),replyFile=()=>response(file);
  const calls=fixture(t,name=>name==='offline-manifest.json'?replyManifest():replyFile());
  for(const bad of [
    ()=>new Response(serialized), ()=>response(serialized,checksum('other')),
    ()=>response(JSON.stringify({...manifest,files:[...manifest.files,manifest.files[0]]})),
    ()=>response(serialized.replace('/app.mjs','/../app.mjs')),
    ()=>response(serialized+' '.repeat(256*1024)), ()=>new Response(token,{status:403}),
    ()=>Response.redirect('https://example.test/'), ()=>{throw Error('Timeout');}
  ]){
    replyManifest=bad;
    const res=await serveWindyHub(actor,[]);
    assert.equal(res.status,503);
    assert.ok(!(await res.text()).includes(token));
  }
  assert.ok(calls.every(req=>req.url===base+'offline-manifest.json'));
  replyManifest=()=>response(serialized);
  for(const bad of [()=>new Response(file),()=>response(file,checksum('other')),()=>response(file+'!'),
    ()=>response(file.slice(1)),()=>response(file.replace('g','a')),()=>new Response(file,{status:206}),
    ()=>Response.redirect('https://example.test/')]){
    replyFile=bad;
    const res=await serveWindyHub(actor,['sales-2026.json']);
    assert.equal(res.status,503);
    assert.equal(await res.text(),'Rapor yüklenemedi.');
  }
});

test('large JSON is checked after native gzip decoding then streamed without forwarding origin headers',async t=>{
  const name='sales-2026.json';
  const payload=JSON.stringify({rows:'A'.repeat(5*1024*1024)});
  const zip=gzipSync(payload);
  const manifest=JSON.stringify(manifestFor({...files,[name]:payload}));
  fixture(t,file=>{
    if(file==='offline-manifest.json')return response(manifest);
    // Native fetch returns decoded bytes and preserves the response headers.
    const decoded=new Response(new Uint8Array(zip)).body!.pipeThrough(new DecompressionStream('gzip'));
    return new Response(decoded,{headers:{'X-WindyHub-Revision':revision,'Content-Encoding':'gzip','Content-Length':String(zip.length)}});
  });
  const res=await serveWindyHub(actor,[name]);
  assert.equal(res.status,200);
  assert.equal(res.headers.has('content-encoding'),false);
  assert.equal(res.headers.has('content-length'),false);
  const reader=res.body!.getReader();
  const hash=createHash('sha256');
  let n=0, total=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    n++;total+=value.length;hash.update(value);
  }
  assert.ok(n>1);
  assert.equal(total,Buffer.byteLength(payload));
  assert.equal(hash.digest('hex'),checksum(payload));
});
