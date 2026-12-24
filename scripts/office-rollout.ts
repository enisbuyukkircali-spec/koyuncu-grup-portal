import {identityFor} from '../lib/auth-core';
import {canViewWindyHub,canManageWindyHub,officeOnly,type Identity} from '../lib/permissions';
import {serveWindyHub} from '../lib/windyhub';
import {lock} from '../lib/db';
import {createHash,randomUUID} from 'node:crypto';
import {transaction,type DB} from '../lib/db';
import {mappedOffice} from '../lib/windyhub-offices';

// One reviewed personnel snapshot. Never ship employee details in the app.
// Status, active roles, company, title and the exact branch are checked again.
const roster:string[][]=[["08d5d85e8f9d6606ed09a38f4c19a262f7ac0747deb903257e5c6468707f5d85","ESB","windycar"],
["a210d26e1b63662032c6a7f422369a9d6435ff0bf69d22f60aa8a758f01c6ee1","AYT","windycar"],
["4c00f177a6db4fd35dbc396f4d0b3edb9a94d75210cda7e01a71d10f0ff8fa1d","IST-BOS","windycar"],
["5f1e261577484208e22f8b96d3d0837213a91dfa33eb0e677b8cfb5067595b01","COV","windycar"],
["8bedd33331586291537a775d5989cf90ce2c9e13e4569ebe3c0bd88df8487582","full","windycar"],
["90dbf2ab45dcc83b81604898f85a22590c219db75ae9604365fb5e8ae3f29961","full","windycar"],
["63391198e276eff7a4fd95d24ca498be1c54b7d5864116be4cb937cfc817fa4a","IST-HAR","windycar"],
["e7d1b8f1f6882da08d3fced4ff14a965028b759db70d533a4b140349a7edfcc2","IST","windycar"],
["8d8aa3895879eb602d2b948419367b1eb5e5a41416c61daa17e3173251aa0b6d","excluded","windycar"],
["769b9173f23449dcbe1025b24f924a614bf86f34ea47ac93027ffec343cdd3b0","SAW","windycar"],
["320d458ee2754d1b7f47a4ac09a733a6eec4df7cc95a72c1503681f5ffa12398","IST-YEN","windycar"],
["7f84b5e24bdd65bfc5f4bb867b0a0ae16127df2e21b62b5ae712a85c8a531a13","ADB","windycar"],
["9a1c585b088f84e7278008dc8891c95b4b3193d04d429d37fae8b01f9fa65735","excluded","windycar"],
["dd365733b12df89e32cf911d91e16c022e13d7326a1c6d469225f3e6a1d578d7","ASR","windycar"],
["f1ea176a996af7fbb637634d44afa0122bd022932c7c94771a6bf01e7950969a","BJV","windycar"],
["a5651c3a34cb9faa33e5904175ec779e3a63543a69bab213c0b54da0a7c3ed95","DLM","windycar"],
["73ac1d48f51d3fd235fef16551150b70e74c00b1bffdcd3eb4bfd0568deccaa9","TZX","windycar"],
["d6b7e048777b54284b7f9f3ae7b907280343d468f514dccda6b011a0b6763e6e","IST-VAD","windycar"],
["aa6e2bb85907e17d8204f39c991f9be4784cece44e23afc2be1289dbd98c0aa7","full","hunko otomotiv"],
["432e456d4957576987802cb52718a59ecaee73a113e99f9a3489939c7f056b52","full","hunko otomotiv"]];
const normalize=(s:string|null)=>s?.normalize('NFC').trim().toLocaleLowerCase('tr').replaceAll('ı','i').replace(/\s+/g,' ')??'';
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const full='windyhub.view',office='windyhub.office',manager='windyhub.manage';
type Row={id:string;person:string;company:string|null;location:string|null;title:string|null;roles:string[];active:boolean;grants:string[];pending:boolean};
async function review(db:DB){
 const rows=(await db.query<Row>(`
 SELECT u.id,concat_ws(' ',u.first_name,u.last_name) person,
 c.name company,l.name location,j.name title,
 (u.status IN ('ACTIVE','ON_LEAVE') AND u.archived_at IS NULL) AS active,
 u.must_change_password pending,
 ARRAY(SELECT r.id FROM roles r JOIN user_roles ur ON ur.role_id=r.id WHERE ur.user_id=u.id AND r.active ORDER BY r.id) roles,
 ARRAY(SELECT permission_id FROM user_permission_overrides WHERE user_id=u.id AND allowed AND permission_id IN ($1,$2,$3) ORDER BY permission_id) grants
 FROM users u
 LEFT JOIN companies c ON c.id=u.company_id AND c.active AND (to_jsonb(c)->>'archived_at') IS NULL
 LEFT JOIN locations l ON l.id=u.location_id AND l.company_id=u.company_id AND l.active AND (to_jsonb(l)->>'archived_at') IS NULL
 LEFT JOIN job_titles j ON j.id=u.job_title_id AND j.company_id=u.company_id AND j.active AND (to_jsonb(j)->>'archived_at') IS NULL
 ORDER BY u.id`,[full,office,manager])).rows;
 const owners=rows.filter(r=>r.grants.includes(manager));
 const approved=new Map<string,string>();
 let blocked=0;
 const problems:string[]=[];
 for(const [index,[name,mode,company]] of roster.entries()){
  const matches=rows.filter(r=>r.active&&digest(normalize(r.person))===name);
  const r=matches[0],tag=index+1;
  if(matches.length!==1){problems.push(tag+'-matches-'+matches.length);continue;}
  if(mode==='excluded'){blocked++;continue;}
  if(normalize(r.company)!==company){problems.push(tag+'-company');continue;}
  if(mode==='full'){
   if(!r.roles.includes('SUPER_ADMIN')){problems.push(tag+'-role');continue;}
  }else{
   if(!r.roles.length||normalize(r.title)!=='ofis müdürü'){problems.push(tag+'-title');continue;}
   if(mappedOffice(r.company,r.location)!==mode){problems.push(tag+'-location');continue;}
  }
  approved.set(r.id,mode);
 }
 const owner=owners[0];
 const ownerOk=owners.length===1&&owner.active&&owner.roles.includes('SUPER_ADMIN')&&owner.grants.includes(full)&&!approved.has(owner.id)&&!owner.pending;
 if(!ownerOk)problems.push('owner');
 const subjects=rows.filter(r=>approved.has(r.id)||r.grants.length>0);
 const target=(r:Row)=>r===owner?'owner':approved.get(r.id)??'none';
 const expected=(r:Row)=>target(r)==='owner'?[manager,full]:target(r)==='none'?[]:[target(r)==='full'?full:office];
 const changes=subjects.filter(r=>r!==owner&&JSON.stringify(expected(r))!==JSON.stringify(r.grants));
 const fingerprint=digest(JSON.stringify(subjects.map(r=>[r.id,r.grants,target(r)])));
 console.log('Office review owner='+Number(ownerOk)+' full='+[...approved.values()].filter(s=>s==='full').length+' office='+[...approved.values()].filter(s=>s!=='full').length+' excluded='+blocked+' remove='+changes.filter(r=>target(r)==='none').length+' changed='+changes.length+' pending='+subjects.filter(r=>r.pending&&approved.has(r.id)).length+' errors='+problems.join(','));
 if(!problems.length&&approved.size===18&&blocked===2)console.log('Office plan '+fingerprint);
 return {subjects,approved,owner,changes,expected,target,fingerprint,problems,blocked};
}
// Read using synthetic identities, not user sessions. Check the private
// HTTP path and its integrity checks before changing any permissions.
export async function checkReports(){
 const scopes=roster.map(r=>r[1]).filter(mode=>!['excluded','full'].includes(mode));
 const reader:Identity={id:'scope-test',first_name:'QA',last_name:'Reader',username:'qa',email:'qa@example.test',photo:null,
  must_change_password:false,roles:['EMPLOYEE'],permissions:[office],windyHubOffice:'ADB'};
 if((await serveWindyHub({...reader,permissions:[]},[])).status!==403||
    (await serveWindyHub(reader,['data.json'])).status!==403)throw Error('Invalid scope');
 const shell=await serveWindyHub(reader,[]);
 if(shell.status!==200||(String(await shell.text()).match(/data-page=/g)||[]).length!==2)throw Error('Missing office UI');
 let scores=0;
 for(let i=0;i<scopes.length;i+=4){
  await Promise.all(scopes.slice(i,i+4).map(async code=>{
   const response=await serveWindyHub({...reader,windyHubOffice:code},['office.json']);
   if(response.status!==200)throw Error('Unavailable branch');
   const data=await response.json();
   if(data.code!==code||!data.gidisat?.office)throw Error('Mismatched branch');
   if(data.nps?.scores?.length)scores++;
  }));
 }
 console.log('Office report checks passed branches='+scopes.length+' withRatings='+scores);
}
const plan='be345dc8f229c4038fb0500345c71091f72ba11631fbddb9de6b36bfd6755039';
export async function applyVerifiedPlan(){
 const result=await transaction(async db=>{
  await lock(db);
  const prior=await db.query("SELECT 1 FROM audit_logs WHERE action='windyhub.granted' AND details->>'rollout'=$1 LIMIT 1",[plan]);
  if(prior.rows.length)return 'previously applied';
  const before=await review(db);
  if(before.fingerprint!==plan||before.problems.length||before.approved.size!==18||before.blocked!==2||
     before.changes.length!==16||before.changes.some(r=>r.grants.length||!before.approved.has(r.id)))throw Error('Roster changed');
  await db.query("INSERT INTO permissions(id,name,group_name) VALUES ($1,'WindyHub · Bağlı olduğu ofis','Uygulama erişimi') ON CONFLICT (id) DO NOTHING",[office]);
  for(const r of before.changes){
   const [key]=before.expected(r);
   if(![full,office].includes(key))throw Error('Unexpected scope');
   await db.query('INSERT INTO user_permission_overrides(user_id,permission_id,allowed) VALUES($1,$2,true) ON CONFLICT(user_id,permission_id) DO UPDATE SET allowed=true',[r.id,key]);
   await db.query('DELETE FROM sessions WHERE user_id=$1',[r.id]);
   await db.query("INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id,details) VALUES ($1,NULL,'windyhub.granted','user',$2,$3)",
    [randomUUID(),r.id,JSON.stringify({source:'approved-windyhub-rollout',rollout:plan,access:key===full?'full':'office'})]);
  }
  const after=await review(db);
  if(after.problems.length||after.changes.length||after.approved.size!==18||after.subjects.length!==19||after.blocked!==2)throw Error('Invalid grant count');
  for(const r of after.subjects){
   const actor=await identityFor(db,r.id);
   const target=after.target(r);
   const limited=target!=='owner'&&target!=='full';
   if(!actor||canManageWindyHub(actor)!==(target==='owner')||
      officeOnly(actor)!==limited||(limited&&actor.windyHubOffice!==target)||
      !actor.permissions.includes(limited?office:full)||canViewWindyHub(actor)===r.pending)throw Error('Invalid effective scope');
  }
  return 'grants=16 owner=1 full=4 office=14 otherReaders=0';
 });
 console.log('Office transaction committed '+result);
}
