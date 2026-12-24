import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {grantInitialWindyHub,validateWindyHubOwner} from './grant-windyhub';

type Settings=Readonly<Record<string,string|undefined>>;

async function checkTransport(settings:Settings) {
 const key=settings.KOYUNCUPORT_ENTRY_KEY??'';
 const token=settings.WINDYHUB_ORIGIN_TOKEN??'';
 if(![key,token].every(v=>/^[A-Za-z0-9_-]{43}$/.test(v))||key===token||
    settings.APP_URL!=='https://koyuncuport.com')throw Error('Missing portal transport');
 const response=await fetch('https://giris.koyuncuport.com/_group-report/offline-manifest.json',{
   headers:{Authorization:'Bearer '+token,'Accept-Encoding':'gzip'},
   redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)
 });
 if(response.status!==200){console.error('Rapor bağlantısı kurulamadı.',response.status);throw Error('Report unavailable');}
 const manifest=await response.json();
 if(!/^[a-f0-9]{64}$/.test(manifest.revision)||manifest.revision!==response.headers.get('x-windyhub-revision')||
    !Array.isArray(manifest.files)||!['/offline-shell.html','/app.mjs','/data.json','/office-shell.html','/office.mjs','/office.css','/office-reports/ADB.json','/office-reports/IST.json'].every(url=>manifest.files.some((f:{url:string})=>f.url===url)))throw Error('Invalid release');
 console.log('Güvenli rapor bağlantısı doğrulandı.');
}

function nextBuild(){
 const env={...process.env};
 // Operator input is not needed by the compiler or the client bundle.
 delete env.KOYUNCUPORT_OWNER_USERNAME;
 delete env.KOYUNCUPORT_OWNER_EMAIL;
 const result=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build'],{stdio:'inherit',env});
 return result.status===0;
}

// This branch uses an existing portal database. No general migrations, role seeds
// or account creation belong in a deployment build.
export async function buildPortal(settings:Settings,compile:()=>boolean=nextBuild){
 const validate=settings.KOYUNCUPORT_VALIDATE_OWNER==='1';
 const grant=settings.KOYUNCUPORT_INITIAL_GRANT==='1';
 if(grant&&!validate)throw Error('validation required');
 const username=settings.KOYUNCUPORT_OWNER_USERNAME??'';
 const email=settings.KOYUNCUPORT_OWNER_EMAIL??'';
 if(compile===nextBuild&&settings.VERCEL_ENV==='production'){
  // Test only against the in-memory PostgreSQL fixture, without live credentials.
  const checks=spawnSync(process.execPath,['--import','tsx','--test','--test-reporter=spec',
   'tests/permission-editor.test.ts','tests/windyhub-client.test.ts','tests/windyhub-route.test.ts',
   'tests/windyhub-remote.test.ts','tests/windyhub-permissions.test.ts','tests/windyhub-office-route.test.ts'
  ],{stdio:'inherit',env:{NODE_ENV:'test',PATH:process.env.PATH,HOME:process.env.HOME}});
  if(checks.status!==0)throw Error('Office access tests failed');
  await (await import('./office-rollout')).checkReports();
  await checkTransport(settings);
 }else if(validate&&compile===nextBuild)await checkTransport(settings);
 const ownerId=validate?await validateWindyHubOwner(username,email):undefined;
 if(validate)console.log('Portal doğrulaması başarılı.');
 if(!compile())throw Error('build failed');
 if(compile===nextBuild&&settings.VERCEL_ENV==='production'&&settings.APP_URL==='https://koyuncuport.com'){
  await (await import('./office-rollout')).applyVerifiedPlan();
 }
 if(grant&&ownerId){
  await grantInitialWindyHub(username,email,ownerId);
  console.log('WindyHub izin kontrolü başarılı.');
 }
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 buildPortal(process.env).then(()=>process.exit(0)).catch(()=>{
  console.error('Portal dağıtımı başarısız.');
  process.exit(1);
 });
}
