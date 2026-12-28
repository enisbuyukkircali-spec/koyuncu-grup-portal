import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm,symlink,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {serveWindyHub} from '../lib/windyhub';
import type {Identity} from '../lib/permissions';

const employee:Identity={id:'42',username:'test',email:'test@example.test',first_name:'Test',last_name:'User',roles:['EMPLOYEE'],permissions:['portal.home.view'],must_change_password:false,photo:null};
const allowed={...employee,permissions:[...employee.permissions,'windyhub.view']};
const shell='<html><head><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/assets/windyhub-bi-apple-180-v1.png"><link rel="icon" href="/assets/windyhub-bi-favicon-32-v1.png"></head><body><a class="kp-logo"><img alt="Koyuncu Grup" src="/brand/koyuncu-grup.png"></a><a class="brand"><img src="/brand/koyuncu-grup.png" alt="Koyuncu Grup"></a><div id="accountToolbar" hidden><span id="accountName"></span><a id="accountUsers" href="/auth/users" hidden>users</a><button id="accountLogout"></button></div><script type="module" src="./pwa.mjs"></script></body></html>';
const sample='{"test":true}';
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
async function fixture(){
 const dir=await mkdtemp(join(tmpdir(),'windyhub-'));
 const files=[['offline-shell.html',shell],['data.json',sample],['app.mjs','export const test=1;'],['unused.html','ignored']];
 const manifest={schema:1,revision:sha('release'),cutoff:'2026-12-21',files:files.map(([file,s])=>({url:'/'+file,bytes:Buffer.byteLength(s),sha256:sha(s)}))};
 for(const [file,s] of files){
   if(file==='data.json')await writeFile(join(dir,file+'.gz'),gzipSync(s));
   else await writeFile(join(dir,file),s);
 }
 await writeFile(join(dir,'offline-manifest.json'),JSON.stringify(manifest));
 return dir;
}

test('no second login for authorized user; personal permission required before reading release',async t=>{
 const dir=await fixture();
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const denied={...employee,roles:['SUPER_ADMIN']};
 assert.equal((await serveWindyHub(null,[],dir)).headers.get('location'),'/login');
 assert.equal((await serveWindyHub({...allowed,must_change_password:true},[],dir)).headers.get('location'),'/change-password');
 for(const file of [[],['session'],['app.mjs'],['data.json'],['offline-shell.html'],['assets','logo.png']]){
  for(const actor of [denied,employee]){
    const r=await serveWindyHub(actor,file,dir);
    assert.equal(r.status,403);
    assert.match(r.headers.get('cache-control')!,/no-store/);
    assert.ok(!(await r.text()).includes(sample));
  }
  if(file.length)assert.equal((await serveWindyHub(null,file,dir)).status,401);
 }
 const report=await serveWindyHub({...allowed,username:'<test>'},[],dir);
 assert.equal(report.status,200);
 const html=await report.text();
 assert.ok(html.includes('<base href="/windyhub/">'));
 assert.ok(html.includes('src="/windyhub-session.js"'));
 assert.ok(html.includes('← Grup Portalı'));
 assert.equal((html.match(/src="\/brand\/koyuncu-grup-klasik\.png"/g)??[]).length,2);
 assert.match(html, /href="\/icon\.ico\?v=06"/);
 assert.match(html, /href="\/icon\.svg\?v=06"/);
  assert.match(html, /#portalSidebar \.kp-logo::after\{[^}]+background:url\("\/icon\.svg\?v=06"\)[^}]+opacity:\.1;pointer-events:none/);
 assert.doesNotMatch(html,/windyhub-bi-(favicon|apple)|\/brand\/koyuncu-grup\.png/);
 assert.doesNotMatch(html,/auth\/|\.\/pwa\.mjs|<test>|manifest.webmanifest/);
 assert.deepEqual(await (await serveWindyHub(allowed,['session'],dir)).json(),{subject:'42',cutoff:'2026-12-21',revision:sha('release')});
 assert.equal(await (await serveWindyHub(allowed,['data.json'],dir)).text(),sample);
 assert.equal((await serveWindyHub(allowed,['app.mjs'],dir)).status,200);
 assert.equal((await serveWindyHub(employee,['data.json'],dir)).status,403);
});
test('only exact listed and verified assets are available, with no static bypass',async t=>{
 const dir=await fixture();
 t.after(()=>rm(dir,{recursive:true,force:true}));
 for(const path of [['..','data.json'],['%2Fdata.json'],['data.json.gz'],['unused.html'],['unlisted.json'],['offline-shell.html'],['offline-manifest.json'],['sw.js'],['pwa.mjs'],['data.json/']]){
   assert.equal((await serveWindyHub(allowed,path,dir)).status,404);
 }
 await writeFile(join(dir,'app.mjs'),'bad');
 assert.equal((await serveWindyHub(allowed,['app.mjs'],dir)).status,503);
 await unlink(join(dir,'app.mjs'));
 await symlink(import.meta.filename,join(dir,'app.mjs'));
 assert.equal((await serveWindyHub(allowed,['app.mjs'],dir)).status,503);
 assert.equal((await serveWindyHub(allowed,[],undefined)).status,503);
 assert.equal((await serveWindyHub(allowed,[],'public')).status,503);
});


test('report shell keeps allowed portal links in sidebar order and encodes the signed-in display name',async t=>{
 const dir=await fixture();
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const actor={...allowed,permissions:[...allowed.permissions,'calendar.view_own','portal.communications.view'],
   first_name:'Özge"><b>',last_name:'Örnek'};
 const response=await serveWindyHub(actor,[],dir);
 assert.equal(response.status,200);
 const html=await response.text();
 const meta=(key:string)=>decodeURIComponent(html.match(new RegExp('<meta name="'+key+'" content="([^"]*)">'))![1]);
 assert.equal(meta('kp-actor'),'Özge"><b> Örnek');
 assert.ok(!html.includes(actor.first_name)&&!html.includes(actor.email));
 assert.deepEqual(JSON.parse(meta('kp-portal-links')),[
   {name:'Haberler',href:'/news'}, {name:'WindyHub',href:'/windyhub'}, {name:'Operasyon',href:'/operations/vehicle-tracking'}, {name:'Ajandam',href:'/calendar'}
 ]);
 assert.ok(!html.includes('/admin'));
});
