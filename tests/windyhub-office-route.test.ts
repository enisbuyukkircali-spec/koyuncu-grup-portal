import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {serveWindyHub} from '../lib/windyhub';
import {WINDYHUB_VIEW,WINDYHUB_OFFICE,canManageWindyHub,type Identity} from '../lib/permissions';
import {mappedOffice} from '../lib/windyhub-offices';

const user:Identity={id:'41',username:'demo',email:'demo@example.test',photo:null,
 first_name:'Test',last_name:'User',must_change_password:false,roles:['EMPLOYEE'],permissions:[WINDYHUB_OFFICE]};
const adb:Identity={...user,windyHubOffice:'ADB'};
const ist:Identity={...user,windyHubOffice:'IST'};
const full:Identity={...user,permissions:[WINDYHUB_VIEW]};
const cutoff='2026-12-23';
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const revision=sha('fixture');
const izmir={code:'ADB',gidisat:{office:'İzmir Adnan Menderes Havalimanı',defaultCutoff:cutoff},nps:{scores:[{score:7.4}]}};
const istanbul={code:'IST',gidisat:{office:'İstanbul Havalimanı',defaultCutoff:cutoff},nps:{scores:[{score:8.6}]}};
const shell=(body:string)=>'<html><head><link rel="icon" href="/assets/windyhub-bi-favicon-32-v1.png"></head><body><a class="kp-logo"><img src="/brand/koyuncu-grup.png" alt="Koyuncu Grup"></a><button id="accountLogout"></button>'+body+
 '<script type="module" src="./pwa.mjs"></script></body></html>';
const secret='FULL-REPORT-ONLY';
const deniedAssets=['data.json','gidisat-data.json','gidisat-budget.json','gidisat-matches.json',
 'sales-2026.json','nps-data.json','dashboard-data.json','dashboard-overview.json','partner-reports.json',
 'unrelated-future.json','app.mjs','executive.mjs','sales.mjs','nps.mjs','gidisat-export.mjs','partner-pdf.mjs'];

async function fixture(t:TestContext, payload:unknown=izmir){
 const dir=await mkdtemp(join(tmpdir(),'windyhub-office-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 await mkdir(join(dir,'office-reports'));
 const contents:Record<string,string>={
  'offline-shell.html':shell(secret),
  'office-shell.html':shell('<button data-page="gidisat"></button><button data-page="nps"></button>'),
  'office-reports/ADB.json':JSON.stringify(payload),
  'office-reports/IST.json':JSON.stringify(istanbul),
  'office.mjs':'export const test=true;',
  'office.css':'.office{}',
  ...Object.fromEntries(deniedAssets.map(name=>[name,secret])),
 };
 const files=[];
 for(const [name,text] of Object.entries(contents)){
  const file=join(dir,name);
  if(name.endsWith('.json'))await writeFile(file+'.gz',gzipSync(text));
  else await writeFile(file,text);
  files.push({url:'/'+name,bytes:Buffer.byteLength(text),sha256:sha(text)});
 }
 await writeFile(join(dir,'offline-manifest.json'),JSON.stringify({schema:1,revision,cutoff,files}));
 return dir;
}

test('employees require an exact active office and explicit access before any report files are read',async()=>{
 const paths=[[],['session'],['office.mjs'],['office.json'],['data.json']];
 const denied:Identity[]=[user,{...adb,permissions:[WINDYHUB_OFFICE,WINDYHUB_VIEW]},{...adb,permissions:[]},{...adb,roles:[]},
  ...[null,'','FAKE','all','İstanbul','adb','constructor'].map(windyHubOffice=>({...user,windyHubOffice}))];
 for(const actor of denied)for(const parts of paths){
  // This relative path would fail with 503 if the release lookup ran.
  const res=await serveWindyHub(actor,parts,'unavailable');
  assert.equal(res.status,403);
  assert.match(res.headers.get('cache-control')!,/no-store/);
 }
 const pending={...adb,must_change_password:true};
 assert.equal((await serveWindyHub(null,[],'unavailable')).headers.get('location'),'/login');
 assert.equal((await serveWindyHub(pending,[],'unavailable')).headers.get('location'),'/change-password');
 for(const parts of paths.slice(1)){
  assert.equal((await serveWindyHub(null,parts,'unavailable')).status,401);
  assert.equal((await serveWindyHub(pending,parts,'unavailable')).status,403);
 }
 assert.equal(mappedOffice('Windycar',izmir.gidisat.office),'ADB');
 assert.equal(mappedOffice('Windycar',istanbul.gidisat.office),'IST');
 assert.equal(mappedOffice('Windycar','İstanbul'),null);
 assert.equal(mappedOffice('Other',istanbul.gidisat.office),null);
});

test('the same URL returns only the current assignment, including after a reassignment or logout',async t=>{
 const dir=await fixture(t);
 for(const [actor,expected] of [[adb,izmir],[ist,istanbul]] as const){
  const subject=actor.id+':office:'+expected.code;
  const home=await serveWindyHub(actor,[],dir);
  assert.equal(home.status,200);
  const html=await home.text();
  assert.ok(html.includes('name="windyhub-subject" content="'+encodeURIComponent(subject)+'"'));
  assert.ok(html.includes('src="/windyhub-session.js"'));
  assert.match(html, /src="\/brand\/koyuncu-grup-klasik\.png"/);
  assert.match(html, /href="\/icon\.svg\?v=06"/);
  assert.match(html, /#portalSidebar \.kp-logo::after\{[^}]+background:url\("\/icon\.svg\?v=06"\)[^}]+opacity:\.1;pointer-events:none/);
  assert.doesNotMatch(html,/windyhub-bi-favicon|\/brand\/koyuncu-grup\.png/);
  assert.doesNotMatch(html,/FULL-REPORT-ONLY/);
  assert.deepEqual([...html.matchAll(/data-page="(.*?)"/g)].map(m=>m[1]),['gidisat','nps']);
  assert.deepEqual(await (await serveWindyHub(actor,['session'],dir)).json(),{revision,cutoff,subject});
  for(const name of ['office.css','office.mjs'])assert.equal((await serveWindyHub(actor,[name],dir)).status,200);
  const data=await serveWindyHub(actor,['office.json'],dir);
  assert.equal(data.status,200);
  assert.equal(data.headers.get('vary'),'Cookie');
  assert.match(data.headers.get('cache-control')!,/private.*no-store/);
  assert.deepEqual(await data.json(),expected);
 }
 assert.equal((await serveWindyHub({...adb,permissions:[]},['office.json'],dir)).status,403);
 assert.equal((await serveWindyHub(null,['office.json'],dir)).status,401);
 assert.equal((await serveWindyHub(null,['session'],dir)).status,401);
});

test('direct access to full reports and internal office files stays closed even for mixed roles',async t=>{
 const dir=await fixture(t);
 const mixed={...adb,roles:['EMPLOYEE','SUPER_ADMIN'],permissions:[WINDYHUB_OFFICE,'windyhub.manage']};
 assert.equal(canManageWindyHub(mixed),false);
 for(const actor of [adb,mixed]){
  for(const name of deniedAssets){
   const r=await serveWindyHub(actor,[name],dir);
   assert.equal(r.status,403,name);
   assert.ok(!(await r.text()).includes(secret));
  }
  assert.deepEqual(await (await serveWindyHub(actor,['office.json'],dir)).json(),izmir);
 }
 for(const actor of [adb,full])for(const path of [['office-shell.html'],['office-reports','ADB.json'],['office-reports','IST.json']]){
  assert.equal((await serveWindyHub(actor,path,dir)).status,404);
 }
 assert.equal((await serveWindyHub(full,['office.json'],dir)).status,404);
 assert.equal(await (await serveWindyHub(full,['data.json'],dir)).text(),secret);
});

test('office Gidişat is screen-only, while full access retains Excel and PDF export',async t=>{
 const dir=await fixture(t);
 for(const actor of [ist,adb,{...ist,roles:['MANAGER','SUPER_ADMIN']}]){
  const page=await serveWindyHub(actor,[],dir);
  assert.equal(page.status,200);
  const policy=page.headers.get('content-security-policy')!;
  assert.match(policy,/; sandbox /);
  assert.doesNotMatch(policy,/allow-downloads/);
  assert.match(policy,/worker-src 'none'/);
  const html=await page.text();
  assert.match(html,/<style media="print">\s*#gidisatPage,[^{}]*\{ display:none !important/);
  assert.doesNotMatch(html,/gExcelDownload|gPdfDownload|#npsPage/);
  for(const asset of ['gidisat.mjs','gidisat-export.mjs','excel-logo.mjs','vendor/pdf-lib.mjs',
    'gidisat.pdf','gidisat.xlsx','gidisat.xls','gidisat.csv']){
   assert.equal((await serveWindyHub(actor,asset.split('/'),dir)).status,403,asset);
  }
 }
 const page=await serveWindyHub(full,[],dir);
 assert.equal(page.status,200);
 assert.doesNotMatch(page.headers.get('content-security-policy')!,/sandbox/);
 assert.doesNotMatch(await page.text(),/yalnızca ekranda görüntülenebilir/);
 assert.equal((await serveWindyHub(full,['gidisat-export.mjs'],dir)).status,200);
});

test('a wrong code, branch name, cutoff or corrupt entry never returns another branch or a full fallback',async t=>{
 for(const invalid of [istanbul,{...izmir,gidisat:istanbul.gidisat},
   {...izmir,gidisat:{...izmir.gidisat,defaultCutoff:'2026-12-22'}}]){
  const dir=await fixture(t,invalid);
  const res=await serveWindyHub(adb,['office.json'],dir);
  assert.equal(res.status,503);
  assert.doesNotMatch(await res.text(),/İstanbul|İzmir|FULL-REPORT-ONLY/);
 }
 const dir=await fixture(t);
 const changed=JSON.stringify(izmir).replace('7.4','9.7');
 await writeFile(join(dir,'office-reports','ADB.json.gz'),gzipSync(changed));
 assert.equal((await serveWindyHub(adb,['office.json'],dir)).status,503);
 assert.equal((await serveWindyHub({...adb,windyHubOffice:'SAW'},['office.json'],dir)).status,404);
});
