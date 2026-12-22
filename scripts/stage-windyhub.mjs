// Run after the approved private WindyHub build. Keep report bytes outside this repository.
import {mkdir,mkdtemp,readFile,writeFile,realpath,symlink,rename,rm,lstat} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {dirname,isAbsolute,join,sep} from 'node:path';

process.umask(0o077);
const [source,dest,expected] = process.argv.slice(2);
if(!source||!dest||!isAbsolute(dest)||!expected||!/^[a-f0-9]{12,64}$/.test(expected)){
  throw Error('Use node scripts/stage-windyhub.mjs <report> <private absolute directory> <approved revision or prefix>');
}
const src=await realpath(source);
await mkdir(dest,{recursive:true,mode:0o700});
const root=await realpath(dest);
const repo=await realpath(new URL('..',import.meta.url));
if(root===sep||root===repo||root.startsWith(repo+sep)||root.split(sep).some(s=>['public','public_html','httpdocs','.next'].includes(s))){
  throw Error('Report releases must be outside the portal and public web roots');
}
const raw=await readFile(join(src,'offline-manifest.json'));
const m=JSON.parse(raw);
if(m.schema!==1||!/^[a-f0-9]{64}$/.test(m.revision)||!m.revision.startsWith(expected)||
   !/^\d{4}-\d{2}-\d{2}$/.test(m.cutoff)||!Array.isArray(m.files)||m.files.length>300)throw Error('Release metadata mismatch');
const temp=await mkdtemp(join(root,'.staging-'));
const pointer=join(root,'.link-'+randomUUID());
try{
  let total=0;
  const seen=new Set();
  for(const file of m.files){
    if(!/^\/[a-zA-Z0-9_./-]+$/.test(file.url)||file.url.includes('..')||file.url.includes('//')||
       file.url.includes('/.')||seen.has(file.url)||!Number.isSafeInteger(file.bytes)||file.bytes<=0||file.bytes>128*1024*1024)throw Error('Invalid file list');
    seen.add(file.url);
    const name=file.url.slice(1);
    async function read(name){
      const path=await realpath(join(src,name));
      if(!path.startsWith(src+sep))throw Error('Not a release file');
      return readFile(path);
    }
    let input;
    try{input=await read(name);}
    catch(e){
      if(e.code!=='ENOENT'||!name.endsWith('.json'))throw e;
      input=gunzipSync(await read(name+'.gz'),{maxOutputLength:file.bytes});
    }
    if(input.length!==file.bytes||createHash('sha256').update(input).digest('hex')!==file.sha256)throw Error('Release asset mismatch: '+name);
    total+=input.length;
    const target=join(temp,name);
    await mkdir(dirname(target),{recursive:true,mode:0o700});
    await writeFile(target,input,{mode:0o600,flag:'wx'});
  }
  if(total!==m.totalBytes||!['/app.mjs','/offline-shell.html','/data.json','/pwa.css','/view-toggle.mjs','/view-toggle.css'].every(s=>seen.has(s)))throw Error('Incomplete release');
  await writeFile(join(temp,'offline-manifest.json'),raw,{mode:0o600,flag:'wx'});
  const current=join(root,'current');
  const previous=await lstat(current).catch(e=>{if(e.code!=='ENOENT')throw e;return null});
  if(previous&&!previous.isSymbolicLink())throw Error('Expected a symbolic link for current');
  const final=join(root,m.revision+'-'+randomUUID());
  await rename(temp,final);
  await symlink(final,pointer,'dir');
  await rename(pointer,current);
  console.log('WindyHub',m.cutoff,m.revision.slice(0,12),seen.size,'files verified.');
}catch(error){
  await rm(temp,{recursive:true,force:true});
  await rm(pointer,{force:true});
  throw error;
}
