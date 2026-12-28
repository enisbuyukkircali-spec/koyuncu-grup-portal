import {createHash} from 'node:crypto';
import {readFile, realpath} from 'node:fs/promises';
import {isAbsolute, resolve, sep} from 'node:path';
import {promisify} from 'node:util';
import {gunzip} from 'node:zlib';
import {officeMatches} from './windyhub-offices';
import {can, canViewWindyHub, officeOnly, type Identity} from './permissions';
import {portalMenu, portalMenuPaths} from './portal-menu';

const unzip = promisify(gunzip);
const mime: Record<string,string> = {
  css:'text/css; charset=utf-8', js:'text/javascript; charset=utf-8',
  mjs:'text/javascript; charset=utf-8', json:'application/json; charset=utf-8',
  png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', ico:'image/x-icon',
  svg:'image/svg+xml', woff2:'font/woff2', pdf:'application/pdf',
};
const denied = new Set(['pwa.mjs','sw.js','offline-core.js','offline-manifest.json','offline-session.json','manifest.webmanifest','assets/login.js']);
// Only this closed set of presentation assets can be requested by employees.
// The single dataset URL is resolved exclusively by the live session.
const officeAssets=new Set([
 'style.css','bulletin.css','pwa.css','office.css','office.mjs',
 'bulletin-icons.mjs','bulletin-nav.mjs','gidisat-model.mjs','gidisat-company-fleet.mjs',
 'gidisat-range.mjs','gidisat-fleet-period.mjs','assets/windyhub-bi-favicon-32-v1.png',
 ...['source-sans-3','source-serif-4'].flatMap(f=>['latin','latin-ext'].map(lang=>'assets/fonts/'+f+'-'+lang+'-wght-normal.woff2')),
]);
function reportSubject(actor:Identity){
 return officeOnly(actor)?actor.id+':office:'+actor.windyHubOffice:actor.id;
}
const reportOrigin='https://giris.koyuncuport.com/_group-report/';
const maxAssetBytes=128*1024*1024;
const maxManifestBytes=256*1024;
const privateHeaders = {
  'Cache-Control':'private, no-store, max-age=0', 'Vary':'Cookie',
  'X-Content-Type-Options':'nosniff', 'X-Robots-Tag':'noindex, nofollow, noarchive',
  'Cross-Origin-Resource-Policy':'same-origin', 'Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
};

type FileEntry = {url:string; sha256:string; bytes:number};
type Manifest = {schema:number; revision:string; cutoff:string; files:FileEntry[]};
type Source = {dir:string} | {token:string};

// Finish verification before sending any bytes. Large datasets must use a
// streaming response, without a fixed-length Vercel function payload.
function assetBody(data:Uint8Array){
  if(data.length<=4*1024*1024)return new Uint8Array(data);
  let offset=0;
  return new ReadableStream<Uint8Array>({
    pull(controller){
      const end=Math.min(offset+64*1024,data.length);
      controller.enqueue(data.subarray(offset,end));
      offset=end;
      if(offset===data.length)controller.close();
    },
  });
}
function reply(status:number, body:string | Uint8Array, contentType='text/plain; charset=utf-8'){
  return new Response(typeof body==='string'?body:assetBody(body), {
    status, headers:{...privateHeaders,'Content-Type':contentType},
  });
}
function go(location:string){
  return new Response(null,{status:303,headers:{...privateHeaders,Location:location}});
}
function errorPage(status:number, title:string, message:string){
  return reply(status,'<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><main style="max-width:32rem;margin:15vh auto;padding:24px;font:16px/1.5 system-ui;color:#153455"><h1>'+title+'</h1><p>'+message+'</p><a href="/">Koyuncu Grup ana sayfasına dön</a></main></html>', 'text/html; charset=utf-8');
}
function validPath(parts:string[]){
  return parts.every(s=>/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(s) && !s.includes('..'));
}
async function readPrivate(dir:string, file:string) {
  const actual=await realpath(resolve(dir,file));
  if(!actual.startsWith(dir+sep))throw Error('File outside release');
  return readFile(actual);
}
async function reportSource(path?:string):Promise<Source>{
  if(!path){
    const token=process.env.WINDYHUB_ORIGIN_TOKEN;
    if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error('Missing private deployment');
    return {token};
  }
  if(!isAbsolute(path))throw Error('Absolute private report path required');
  // Resolve an atomic "current" symlink once per request, never a path passed by the browser.
  const dir=await realpath(path);
  if(dir===sep||dir.split(sep).some(part=>['public','.next','httpdocs','public_html'].includes(part)))throw Error('Private directory required');
  return {dir};
}

async function readRemote(token:string, name:string, limit:number, expectedRevision?:string) {
  // Never forward browser headers or accept a destination from the manifest.
  const url=reportOrigin+name;
  const response=await fetch(url,{
    method:'GET', redirect:'error', cache:'no-store', credentials:'omit',
    headers:{Authorization:'Bearer '+token,'Accept-Encoding':'gzip'},
    signal:AbortSignal.timeout(20000),
  });
  const revision=response.headers.get('x-windyhub-revision');
  if(response.status!==200||response.redirected||(response.url&&response.url!==url)||
     !revision||!/^[a-f0-9]{64}$/.test(revision)||(expectedRevision&&revision!==expectedRevision)||!response.body){
    await response.body?.cancel();
    throw Error('Invalid report response');
  }
  // Native fetch decodes HTTP gzip. Bound the decoded body, not Content-Length.
  const reader=response.body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){
        await reader.cancel();
        throw Error('Oversized report response');
      }
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  return {data:Buffer.concat(chunks,size),revision};
}

async function release(source:Source){
  const name='offline-manifest.json';
  const {data,revision}='dir' in source?
    {data:await readPrivate(source.dir,name),revision:undefined}:
    await readRemote(source.token,name,maxManifestBytes);
  const manifest:Manifest=JSON.parse(data.toString('utf8'));
  if(manifest.schema!==1 || typeof manifest.revision!=='string'||!/^[0-9a-f]{64}$/.test(manifest.revision) ||
     (revision&&manifest.revision!==revision)||
     !/^\d{4}-\d{2}-\d{2}$/.test(manifest.cutoff) || !Array.isArray(manifest.files) ||
     !manifest.files.length || manifest.files.length>300)throw Error('Invalid WindyHub manifest');
  const seen=new Set<string>();
  for(const file of manifest.files){
    if(typeof file.url!=='string'||!file.url.startsWith('/')||!validPath(file.url.slice(1).split('/'))||
       seen.has(file.url)||!Number.isSafeInteger(file.bytes)||file.bytes<=0||file.bytes>maxAssetBytes||
       typeof file.sha256!=='string'||!/^[a-f0-9]{64}$/.test(file.sha256))throw Error('Invalid report entry');
    seen.add(file.url);
  }
  return manifest;
}

async function readVerified(source:Source, name:string, entry:FileEntry, revision:string){
  let data:Buffer;
  if('token' in source){
    data=(await readRemote(source.token,name,entry.bytes,revision)).data;
  }else{
    try{data=await readPrivate(source.dir,name);}
    catch(e){
      if(!name.endsWith('.json')||(e as NodeJS.ErrnoException).code!=='ENOENT')throw e;
      data=await unzip(await readPrivate(source.dir,name+'.gz'),{maxOutputLength:entry.bytes});
    }
  }
  if(data.length!==entry.bytes||createHash('sha256').update(data).digest('hex')!==entry.sha256)throw Error('Invalid report asset');
  return data;
}

// Native "Save as PDF" uses the print layout, independently of in-app downloads.
// Hide the report even if its section is still mounted while viewing NPS.
const officePrintStyle = `<style media="print">
  #gidisatPage, body[data-page=gidisat] > * { display:none !important }
  body[data-page=gidisat]::before {
    display:block;
    content:"Gidişat Tablosu yalnızca ekranda görüntülenebilir.";
  }
</style>`;

// The portal owns branding for both full and office report shells. Keep the
// report release immutable and do not expose any additional private assets.
const portalBrandHead = '<link rel="icon" type="image/x-icon" href="/icon.ico?v=06">'+
  '<link rel="icon" type="image/svg+xml" href="/icon.svg?v=06">'+
  '<style id="kp-group-brand">'+
  '.kp-logo .group-wordmark,.topbar .brand .group-wordmark{display:block;position:relative;overflow:hidden;flex:none;aspect-ratio:1500/634;line-height:0}'+
  '.kp-logo .group-wordmark{width:96px;filter:grayscale(1) invert(1) contrast(1.6);mix-blend-mode:screen;opacity:.92}'+
  '.topbar .brand .group-wordmark{width:78px;mix-blend-mode:multiply}'+
  '.kp-logo .group-wordmark img,.topbar .brand .group-wordmark img{display:block;position:absolute;max-width:none;max-height:none;height:auto;width:118.26667%;left:-9.06667%;top:-26.82%;filter:none;object-fit:initial}'+
  '@media screen and (min-width:1024px){'+
  '#portalSidebar .kp-logo{margin-left:0;padding-left:24px;position:relative;overflow:hidden;isolation:isolate;background:var(--nav,#00152c)}'+
  '#portalSidebar .kp-logo::after{content:"";position:absolute;top:50%;right:-9px;transform:translateY(-50%);width:clamp(74px,calc(100% - 119px),92px);aspect-ratio:1;background:url("/icon.svg?v=06") center / contain no-repeat;filter:brightness(0) invert(1);opacity:.1;pointer-events:none}'+
  '#portalSidebar .kp-logo .group-wordmark{z-index:1}}'+
  '</style>';
const portalWordmark = '<span class="group-wordmark"><img src="/brand/koyuncu-grup-klasik.png" alt="Koyuncu Grup" width="1774" height="887"></span>';

// Keep the original report and its relative URLs. Replace its standalone login and offline UI.
function renderShell(html:string, manifest:Manifest, actor:Identity) {
  const label=actor.username.replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  if(!html.includes('src="./pwa.mjs"')||!html.includes('id="accountLogout"')||!html.includes('<head>'))throw Error('Unrecognized shell');
  const links=portalMenu.filter(({id})=>can(actor,id)).map(({name})=>({name,href:portalMenuPaths[name]}));
  const displayName=[actor.first_name,actor.last_name].filter(Boolean).join(' ').trim();
  const navigation='<meta name="kp-portal-links" content="'+encodeURIComponent(JSON.stringify(links))+'">'+
    '<meta name="kp-actor" content="'+encodeURIComponent(displayName)+'">'+
    (officeOnly(actor)?officePrintStyle:'');
  const updated=html
    .replace(/<link\b[^>]*\brel=["'](?:icon|shortcut icon|apple-touch-icon(?:-precomposed)?)["'][^>]*>/gi,'')
    .replace(/<img\b[^>]*\bsrc=(["'])\/brand\/koyuncu-grup\.png\1[^>]*>/gi,portalWordmark)
    .replace('<head>','<head>'+portalBrandHead+'<base href="/windyhub/"><meta name="windyhub-revision" content="'+manifest.revision+'"><meta name="windyhub-subject" content="'+encodeURIComponent(reportSubject(actor))+'">'+navigation)
    .replace(/<link rel="manifest"[^>]*>/g,'')
    .replaceAll('href="/assets/','href="/windyhub/assets/')
    .replace('src="./pwa.mjs"','src="/windyhub-session.js"')
    .replace('aria-label="WindyHub ana sayfası"','aria-label="Koyuncu Grup ana sayfasına dön"')
    .replace('id="accountToolbar" hidden','id="accountToolbar"')
    .replace('<span id="accountName"></span>','<span id="accountName">'+label+'</span>')
    .replace(/<a id="accountUsers"[^>]*>[^<]*<\/a>/,'<a href="/">← Grup Portalı</a>')
    .replace('href="/auth/password"','href="/change-password"')
    .replace('href="/auth/login"','href="/login"')
    .replace('Çevrimdışı kopya hazırlanıyor','Veri tarihi · '+manifest.cutoff.split('-').reverse().join('.'))
    .replace(/<button id="pwaInstall"[^>]*>[^<]*<\/button>/,'')
    .replace(/<dialog id="pwaInstallDialog"[\s\S]*?<\/dialog>/,'');
  if(!updated.includes('src="/windyhub-session.js"')||updated.includes('/auth/'))throw Error('Incomplete shell adaptation');
  return updated;
}

export async function serveWindyHub(actor:Identity|null, parts:string[], releasePath?:string):Promise<Response> {
  const home=parts.length===0;
  if(!actor)return home?go('/login'):reply(401,'Oturum açın.');
  if(actor.must_change_password)return home?go('/change-password'):reply(403,'Şifre değişimi gerekiyor.');
  if(!canViewWindyHub(actor))return home?
    errorPage(403,'Erişim izniniz yok','Bu raporu görüntülemek için portal yöneticinizden yetki isteyebilirsiniz.'):
    reply(403,'Erişim izniniz yok.');
  const path=parts.join('/');
  const limited=officeOnly(actor);
  // Internal bundle names are never public routes, including for full users.
  if(parts[0]==='office-reports'||path==='office-shell.html')return reply(404,'Bulunamadı.');
  if(limited&&!home&&path!=='session'&&path!=='office.json'&&!officeAssets.has(path))return reply(403,'Erişim izniniz yok.');
  if(!limited&&path==='office.json')return reply(404,'Bulunamadı.');
  const ext=path.split('.').pop()!;
  if(!validPath(parts)||denied.has(path)||(!home&&path!=='session'&&!Object.hasOwn(mime,ext)))return reply(404,'Bulunamadı.');
  try{
    const source=await reportSource(releasePath);
    const manifest=await release(source);
    if(path==='session')return reply(200,JSON.stringify({revision:manifest.revision,cutoff:manifest.cutoff,subject:reportSubject(actor)}),mime.json);
    const file=home?(limited?'office-shell.html':'offline-shell.html'):
      limited&&path==='office.json'?'office-reports/'+actor.windyHubOffice+'.json':path;
    const entry=manifest.files.find(item=>item.url==='/'+file);
    if(!entry)return reply(404,'Bulunamadı.');
    const bytes=await readVerified(source,file,entry,manifest.revision);
    if(limited&&path==='office.json'){
      const data=JSON.parse(bytes.toString('utf8'));
      if(data.code!==actor.windyHubOffice||!officeMatches(data.code,data.gidisat?.office)||data.gidisat?.defaultCutoff!==manifest.cutoff)
        throw Error('Office report does not match assignment');
    }
    if(home){
      const page=reply(200,renderShell(bytes.toString('utf8'),manifest,actor),'text/html; charset=utf-8');
      if(limited){
        // The office allowlist excludes all export modules. Also deny downloads
        // generated in this document, including client-side blobs.
        page.headers.set('Content-Security-Policy',privateHeaders['Content-Security-Policy']+
          '; sandbox allow-same-origin allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox');
      }
      return page;
    }
    return reply(200,bytes,mime[ext]);
  }catch{
    return home?errorPage(503,'Rapor şu anda açılamıyor','Lütfen birkaç dakika sonra tekrar deneyin.'):
      reply(503,'Rapor yüklenemedi.');
  }
}
