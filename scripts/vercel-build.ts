import {migrateFinanceProduction} from '../lib/finance-migration';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {grantInitialWindyHub,validateWindyHubOwner} from './grant-windyhub';
import {migratePasswordReset} from '../lib/password-reset-migration';
import {smtpSettings,sendPasswordResetMail} from '../lib/password-reset-mail';
import {randomInt} from 'node:crypto';
import nodemailer from 'nodemailer';
import {resolve4,reverse} from 'node:dns/promises';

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
    !Array.isArray(manifest.files)||!['/offline-shell.html','/app.mjs','/data.json'].every(url=>manifest.files.some((f:{url:string})=>f.url===url)))throw Error('Invalid release');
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
 if(validate&&compile===nextBuild)await checkTransport(settings);
 const ownerId=validate?await validateWindyHubOwner(username,email):undefined;
 if(validate)console.log('Portal doğrulaması başarılı.');
 if(compile===nextBuild){const tests=spawnSync(process.execPath,['--import','tsx','--test','tests/finance.test.ts','tests/permission-editor.test.ts','tests/password-reset.test.ts'],{stdio:'inherit',env:{...process.env,NODE_ENV:'test'}});if(tests.status!==0)throw Error('portal tests failed');}
 if(compile===nextBuild&&settings.PASSWORD_RESET_ENABLED==='1'){
  if(!/^[A-Za-z0-9_-]{43}$/.test(settings.PASSWORD_RESET_SECRET??''))throw Error('Password reset secret missing');
  smtpSettings(settings);
 }
 if(compile===nextBuild && settings.VERCEL_ENV==='preview' && settings.PASSWORD_RESET_SMTP_TEST_TO){
  const to=settings.PASSWORD_RESET_SMTP_TEST_TO;
  try{
   const original=await resolve4('mail.koyuncuport.com');const candidate=await resolve4(settings.PASSWORD_RESET_SMTP_HOST!);const matching=original.filter(ip=>candidate.includes(ip));if(!matching.length)throw Error('SMTP DNS mapping not verified');const ptr=await reverse(matching[0]);if(!ptr.some(v=>v.toLowerCase()===settings.PASSWORD_RESET_SMTP_HOST!.toLowerCase()))throw Error('SMTP PTR not verified');console.log('IHS_SMTP_DNS: verified matching provider host and PTR');
   let chosen:number|undefined;
   for(const port of [465,587]){
    const {from,...config}=smtpSettings({...settings,PASSWORD_RESET_SMTP_PORT:String(port)});
    const transport=nodemailer.createTransport({...config,tls:{minVersion:'TLSv1.2',rejectUnauthorized:true},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,logger:false,debug:false});
    try{await transport.verify();chosen=port;console.log('IHS_SMTP_VERIFY: PASS',port);break;}
    catch(err){const e=err as Error & {code?:string;responseCode?:number;command?:string};const msg=e.message||'';const category=/certificate|hostname|altname|self.signed/i.test(msg)?'CERTIFICATE':/timed out|timeout/i.test(msg)?'TIMEOUT':/refused|ECONNREFUSED/i.test(msg)?'REFUSED':/ENETUNREACH|EHOSTUNREACH/i.test(msg)?'UNREACHABLE':/ENOTFOUND|DNS/i.test(msg)?'DNS':/ECONNRESET|socket hang/i.test(msg)?'RESET':/AUTH|authentication/i.test(msg)?'AUTH':'OTHER';console.log('IHS_SMTP_VERIFY: FAIL',port,e.code||'UNKNOWN',category,e.responseCode||'');if(category==='CERTIFICATE'){const names=msg.match(/DNS:[*a-z0-9.-]+/gi)||[];console.log('IHS_SMTP_CERT_NAMES:',names.join(','));const c=(e as unknown as {cert?:{subject?:{CN?:string},subjectaltname?:string}}).cert; if(c)console.log('IHS_SMTP_CERT_CN:',c.subject?.CN?.replace(/[^*a-z0-9.-]/gi,'')||'',(c.subjectaltname?.match(/DNS:[*a-z0-9.-]+/gi)||[]).join(','));}}
    finally{transport.close();}
   }
   if(!chosen)throw Error('Neither secure SMTP port verified');
   process.env.PASSWORD_RESET_SMTP_PORT=String(chosen);
   await sendPasswordResetMail({to,name:'Test Kullanıcısı',code:String(randomInt(0,1000000)).padStart(6,'0')});
   console.log('IHS_SMTP_TEST: ACCEPTED; TLS required; approved template sent.');
  }catch(error){
   const e=error as {code?:string;responseCode?:number;command?:string};
   console.error('IHS_SMTP_TEST: FAILED',e.code||'UNKNOWN',e.responseCode||'',e.command||'');
   throw Error('SMTP smoke test failed');
  }
 }
 if(!compile())throw Error('build failed');
 if(compile===nextBuild&&settings.VERCEL_ENV==='production'){await migrateFinanceProduction();console.log('Finans şeması ve dört onay hesabı doğrulandı.');}
 if(compile===nextBuild&&settings.VERCEL_ENV==='production'&&settings.PASSWORD_RESET_ENABLED==='1'){await migratePasswordReset();console.log('Şifre yenileme şeması hazır.');}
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

