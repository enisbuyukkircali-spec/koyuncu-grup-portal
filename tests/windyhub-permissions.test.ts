import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {pg_trgm} from '@electric-sql/pglite/contrib/pg_trgm';
import {btree_gist} from '@electric-sql/pglite/contrib/btree_gist';
import {injectTestDB} from '../lib/db';
import {seed} from '../lib/seed';
import {newToken,digest} from '../lib/security';
import {identityFor,sessionIdentity} from '../lib/auth-core';
import {adminRead,saveUser,saveRole,userAction} from '../lib/admin';
import {can,canAction,canViewWindyHub,canManageWindyHub,WINDYHUB_VIEW,WINDYHUB_MANAGER} from '../lib/permissions';
import {grantInitialWindyHub,validateWindyHubOwner} from '../scripts/grant-windyhub';
import {buildPortal} from '../scripts/vercel-build';

test('WindyHub uses explicit personal access and protects all changes',async t=>{
 Object.assign(process.env,{NODE_ENV:'test'});
 const pg=new PGlite({extensions:{pg_trgm,btree_gist}});
 t.after(()=>pg.close());
 for(const file of (await readdir('db')).filter(f=>f.endsWith('.sql')).sort()){
  await pg.exec(await readFile('db/'+file,'utf8'));
 }
 const db={query:(text:string,values?:unknown[])=>pg.query<any>(text,values)};
 injectTestDB(db);
 await seed(db);
 const settings={KOYUNCUPORT_VALIDATE_OWNER:'1',KOYUNCUPORT_OWNER_USERNAME:'owner',KOYUNCUPORT_OWNER_EMAIL:'owner@example.test'};
 const initial={...settings,KOYUNCUPORT_INITIAL_GRANT:'1'};
 await t.test('a build without opt-in never bootstraps or migrates an empty portal',async()=>{
  await buildPortal({BOOTSTRAP_ADMIN_USERNAME:'ignored',DATABASE_URL:'ignored'},()=>true);
  assert.equal((await db.query('SELECT 1 FROM users')).rows.length,0);
  await assert.rejects(()=>buildPortal(initial,()=>true),{status:404});
  await assert.rejects(()=>buildPortal({KOYUNCUPORT_INITIAL_GRANT:'1'},()=>true),/validation required/);
 });
 async function fixture(username:string,role:string){
  const id=randomUUID();
  const data={personnel_no:username.toUpperCase(),first_name:'Test',last_name:'User',email:username+'@example.test',
   username,status:'ACTIVE',role_ids:[role],overrides:{}};
  await db.query("INSERT INTO users (id,personnel_no,first_name,last_name,email,username,status,must_change_password) VALUES ($1,$2,'Test','User',$3,$4,'ACTIVE',false)",[id,data.personnel_no,data.email,username]);
  await db.query('INSERT INTO user_roles VALUES ($1,$2)',[id,role]);
  await db.query("INSERT INTO credentials(user_id,password_hash) VALUES ($1,'fixture')",[id]);
  return {id,data,actor:(await identityFor(db,id))!};
 }
 async function session(id:string){
  const token=newToken();
  await db.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '1 hour')",[digest(token),id]);
  return token;
 }
 const owner=await fixture('owner','SUPER_ADMIN'),second=await fixture('second','SUPER_ADMIN');
 const admin=await fixture('admin','ADMIN'),staff=await fixture('staff','EMPLOYEE');
 const allow={overrides:{[WINDYHUB_VIEW]:true}},deny={overrides:{[WINDYHUB_VIEW]:false}};
 const detail=new URL('https://portal.test/api/admin/users/'+staff.id);

 await t.test('new and existing installations deny all roles by default',async()=>{
  await seed(db);
  assert.equal((await db.query('SELECT * FROM role_permissions WHERE permission_id=$1',[WINDYHUB_VIEW])).rows.length,0);
  for(const user of [owner,second,admin,staff]){
   assert.equal(canViewWindyHub(user.actor),false);
   assert.equal(canManageWindyHub(user.actor),false);
   assert.equal(can(user.actor,WINDYHUB_MANAGER),false);
   assert.equal(can(user.actor,WINDYHUB_VIEW),false);
   assert.equal(canAction(user.actor,'windyhub','view'),false);
  }
  await db.query("INSERT INTO role_permissions VALUES ('EMPLOYEE',$1)",[WINDYHUB_VIEW]);
  assert.equal(canViewWindyHub((await identityFor(db,staff.id))!),false);
  await db.query("DELETE FROM role_permissions WHERE role_id='EMPLOYEE' AND permission_id=$1",[WINDYHUB_VIEW]);
 });

 await t.test('preflight rejects mismatched, inactive and incomplete installations before compilation',async()=>{
  await assert.rejects(()=>buildPortal({...settings,KOYUNCUPORT_OWNER_EMAIL:admin.data.email},()=>true),{status:404});
  await db.query("UPDATE users SET status='INACTIVE' WHERE id=$1",[owner.id]);
  await assert.rejects(()=>buildPortal(settings,()=>true),{status:404});
  await db.query("UPDATE users SET status='ACTIVE' WHERE id=$1",[owner.id]);
  await db.query('ALTER TABLE employee_orientations RENAME TO previous_orientations');
  await assert.rejects(()=>buildPortal(settings,()=>true),{status:409});
  await db.query('ALTER TABLE previous_orientations RENAME TO employee_orientations');
  assert.equal(await validateWindyHubOwner('owner',owner.data.email),owner.id);
 });
 await t.test('first grant binds to one verified owner and revokes only their prior sessions',async()=>{
  const before=await session(owner.id),other=await session(second.id);
  await assert.rejects(()=>grantInitialWindyHub('owner',second.data.email),{status:404});
  await assert.rejects(()=>grantInitialWindyHub('admin',admin.data.email),{status:404});
  await assert.rejects(()=>saveUser(owner.actor,{...staff.data,...allow},staff.id),{status:403});
  await db.query('INSERT INTO user_permission_overrides VALUES ($1,$2,true)',[second.id,WINDYHUB_VIEW]);
  await assert.rejects(()=>grantInitialWindyHub('owner',owner.data.email),{status:409});
  await db.query('UPDATE user_permission_overrides SET allowed=false WHERE user_id=$1',[second.id]);
  await db.query('DELETE FROM user_permission_overrides WHERE permission_id=$1',[WINDYHUB_VIEW]);
  await db.query('DELETE FROM permissions WHERE id=$1',[WINDYHUB_VIEW]);
  await db.query("INSERT INTO user_permission_overrides VALUES ($1,'portal.documents.view',false)",[second.id]);
  await db.query("INSERT INTO companies (id,name,code) VALUES ($1,'Original company','KEEP')",[randomUUID()]);
  const records=async()=>Promise.all([
   'SELECT * FROM users ORDER BY id','SELECT * FROM credentials ORDER BY user_id','SELECT * FROM companies ORDER BY id',
   'SELECT * FROM user_roles ORDER BY user_id,role_id','SELECT * FROM role_permissions ORDER BY role_id,permission_id',
   "SELECT * FROM user_permission_overrides WHERE permission_id NOT LIKE 'windyhub.%' ORDER BY user_id,permission_id",
   "SELECT * FROM permissions WHERE id NOT LIKE 'windyhub.%' ORDER BY id",
  ].map(async sql=>(await db.query(sql)).rows));
  const untouched=await records();
  const permissions=async()=>(await db.query("SELECT id FROM permissions WHERE id LIKE 'windyhub.%' ORDER BY id")).rows;
  await buildPortal(settings,()=>true);
  await assert.rejects(()=>buildPortal(initial,()=>false),/build failed/);
  await assert.rejects(()=>grantInitialWindyHub('owner',owner.data.email,second.id),{status:409});
  assert.deepEqual(await permissions(),[]);
  await db.query("ALTER TABLE audit_logs ADD CONSTRAINT reject_test_grant CHECK (action <> 'windyhub.granted')");
  await assert.rejects(()=>buildPortal(initial,()=>true),{code:'23514'});
  await db.query("ALTER TABLE audit_logs DROP CONSTRAINT reject_test_grant");
  assert.deepEqual(await permissions(),[]);
  assert.equal((await sessionIdentity(before))?.id,owner.id);
  await buildPortal(initial,()=>true);
  assert.deepEqual(await permissions(),[{id:WINDYHUB_MANAGER},{id:WINDYHUB_VIEW}]);
  assert.deepEqual(await records(),untouched);
  owner.actor=(await identityFor(db,owner.id))!;
  assert.equal(canManageWindyHub(owner.actor),true);
  const once=await session(owner.id);
  assert.equal(await grantInitialWindyHub('owner',owner.data.email),false);
  assert.equal(canManageWindyHub((await sessionIdentity(once))!),true);
  await assert.rejects(()=>grantInitialWindyHub('second',second.data.email),{status:409});
  assert.equal(await sessionIdentity(before),null);
  assert.equal(canViewWindyHub((await sessionIdentity(other))!),false);
  assert.equal(canViewWindyHub((await identityFor(db,owner.id))!),true);
  const log=(await db.query("SELECT * FROM audit_logs WHERE action='windyhub.granted'")).rows[0];
  assert.equal(log.entity_id,owner.id);
  assert.equal(log.details.source,'operator-initial-grant');
 });

 await t.test('neither roles nor regular permission managers can grant access',async()=>{
  await assert.rejects(()=>saveRole(owner.actor,{id:'TEST_READER',name:'Reader',active:true,permissions:[WINDYHUB_VIEW]}),{name:'ZodError'});
  await assert.rejects(()=>saveUser(admin.actor,{...staff.data,...allow},staff.id),{status:403});
  await assert.rejects(()=>saveUser(second.actor,{...second.data,...allow},second.id),{status:403});
  await assert.rejects(()=>saveRole(owner.actor,{id:'TEST_OWNER',name:'Manager',active:true,permissions:[WINDYHUB_MANAGER]}),{name:'ZodError'});
  await assert.rejects(()=>saveUser(owner.actor,{...staff.data,overrides:{[WINDYHUB_MANAGER]:true}},staff.id),{status:403});
  await saveUser(owner.actor,{...admin.data,...allow},admin.id);
  assert.equal(canViewWindyHub((await identityFor(db,admin.id))!),true);
  await assert.rejects(()=>saveUser(admin.actor,{...staff.data,...allow},staff.id),{status:403});
 });

 await t.test('second super admin cannot lock out the manager or acquire delegation even as a reader',async()=>{
  await assert.rejects(()=>saveUser(second.actor,{...owner.data,role_ids:['EMPLOYEE']},owner.id),{status:403});
  await assert.rejects(()=>userAction(second.actor,owner.id,'status',{status:'INACTIVE'}),{status:403});
  await assert.rejects(()=>userAction(second.actor,owner.id,'reset-password',{}),{status:403});
  await assert.rejects(()=>saveUser(owner.actor,{...owner.data,...deny},owner.id),{status:400});
  const mine=await adminRead(owner.actor,'users',detail,owner.id) as any;
  assert.deepEqual(mine.overrides,[{permission_id:WINDYHUB_VIEW,allowed:true}]);
  await saveUser(owner.actor,{...owner.data,...allow,phone:'1234'},owner.id);
  assert.equal(canManageWindyHub((await identityFor(db,owner.id))!),true);
  await saveUser(owner.actor,{...second.data,...allow},second.id);
  await db.query("INSERT INTO role_permissions VALUES ('SUPER_ADMIN',$1)",[WINDYHUB_MANAGER]);
  const secondReader=(await identityFor(db,second.id))!;
  assert.equal(canViewWindyHub(secondReader),true);
  assert.equal(canManageWindyHub(secondReader),false);
  await assert.rejects(()=>saveUser(secondReader,{...staff.data,...allow},staff.id),{status:403});
  await assert.rejects(()=>saveUser(secondReader,{...admin.data,...deny},admin.id),{status:403});
  await assert.rejects(()=>userAction(secondReader,admin.id,'reset-password',{}),{status:403});
  await db.query("DELETE FROM role_permissions WHERE role_id='SUPER_ADMIN' AND permission_id=$1",[WINDYHUB_MANAGER]);
  await saveUser(owner.actor,{...second.data,...deny},second.id);
  assert.equal(canViewWindyHub((await identityFor(db,second.id))!),false);
 });

 await t.test('grant and revoke take effect on fresh identity and terminate existing sessions',async()=>{
  const before=await session(staff.id);
  await saveUser(owner.actor,{...staff.data,...allow},staff.id);
  assert.equal(await sessionIdentity(before),null);
  const after=await session(staff.id);
  assert.equal(canViewWindyHub((await sessionIdentity(after))!),true);
  assert.equal(canViewWindyHub({...staff.actor,permissions:[WINDYHUB_VIEW],must_change_password:true}),false);
  assert.deepEqual((await adminRead(admin.actor,'users',detail,staff.id) as any).overrides,[]);
  assert.deepEqual((await adminRead(owner.actor,'users',detail,staff.id) as any).overrides,[{permission_id:WINDYHUB_VIEW,allowed:true}]);
  await assert.rejects(()=>saveUser(admin.actor,{...staff.data,...deny},staff.id),{status:403});
  await assert.rejects(()=>userAction(admin.actor,staff.id,'reset-password',{}),{status:403});
  await saveUser(admin.actor,{...staff.data,phone:'555'},staff.id);
  assert.equal(canViewWindyHub((await sessionIdentity(after))!),true);
  await saveUser(owner.actor,{...staff.data,...deny},staff.id);
  assert.equal(await sessionIdentity(after),null);
  assert.equal(canViewWindyHub((await identityFor(db,staff.id))!),false);
  const actions=(await db.query("SELECT action FROM audit_logs WHERE actor_user_id=$1 AND entity_id=$2 AND action LIKE 'windyhub.%' ORDER BY action",[owner.id,staff.id])).rows;
  assert.deepEqual(actions,[{action:'windyhub.granted'},{action:'windyhub.revoked'}]);
 });
});
