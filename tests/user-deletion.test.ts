import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {pg_trgm} from '@electric-sql/pglite/contrib/pg_trgm';
import {adminRead, saveUser, userAction} from '../lib/admin';
import {identityFor, sessionIdentity} from '../lib/auth-core';
import {injectTestDB} from '../lib/db';
import {can, canManageWindyHub, canViewWindyHub, WINDYHUB_MANAGER, WINDYHUB_VIEW, type Identity} from '../lib/permissions';
import {digest, newToken} from '../lib/security';
import {seed} from '../lib/seed';

test('user deletion is reversible, restricted and distinct from employment status', async t => {
  Object.assign(process.env, {NODE_ENV:'test'});
  const pg = new PGlite({extensions:{pg_trgm}});
  t.after(() => pg.close());
  for (const file of ['001_phase2.sql','003_content.sql','005_workflows.sql','008_directory.sql']) {
    await pg.exec(await readFile('db/' + file,'utf8'));
  }
  const db = {query:(sql:string, args?:unknown[]) => pg.query<any>(sql,args)};
  injectTestDB(db);
  await seed(db);
  await db.query("INSERT INTO permissions VALUES ($1,'Manager','WindyHub') ON CONFLICT DO NOTHING",[WINDYHUB_MANAGER]);

  async function fixture(username:string, role:string, grants:string[] = []) {
    const id = randomUUID();
    const data = {username, email:username+'@example.test', personnel_no:username.toUpperCase(),
      first_name:'Test', last_name:'User', status:'ACTIVE', role_ids:[role], overrides:{}};
    await db.query(`INSERT INTO users(id,username,email,personnel_no,first_name,last_name,must_change_password)
      VALUES ($1,$2,$3,$4,$5,$6,false)`,[id,username,data.email,data.personnel_no,data.first_name,data.last_name]);
    await db.query('INSERT INTO user_roles VALUES ($1,$2)',[id,role]);
    await db.query("INSERT INTO credentials(user_id,password_hash) VALUES ($1,'fixture')",[id]);
    for (const grant of grants) {
      await db.query('INSERT INTO user_permission_overrides VALUES ($1,$2,true)',[id,grant]);
    }
    return {id, data, actor:(await identityFor(db,id))!, confirmation:{confirmUsername:username}};
  }
  async function session(id:string) {
    const raw = newToken();
    await db.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '1 hour')",[digest(raw),id]);
    return raw;
  }
  const owner = await fixture('owner','SUPER_ADMIN',[WINDYHUB_VIEW,WINDYHUB_MANAGER]);
  const peer = await fixture('peer','SUPER_ADMIN');
  const admin = await fixture('admin','ADMIN');
  const stale = await fixture('formeradmin','SUPER_ADMIN');
  const target = await fixture('reader','EMPLOYEE',[WINDYHUB_VIEW]);
  const inactive = await fixture('inactive','EMPLOYEE');
  const left = await fixture('former','EMPLOYEE');
  await userAction(owner.actor,inactive.id,'status',{status:'INACTIVE'});
  await userAction(owner.actor,left.id,'status',{status:'LEFT'});
  const firstSession = await session(target.id), secondSession = await session(target.id);
  const unaffected = await session(admin.id);
  const historyId = randomUUID();
  await db.query(`INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id)
    VALUES ($1,$2,'fixture.created','user',$3)`,[historyId,target.id,target.id]);
  const notificationId = randomUUID();
  await db.query("INSERT INTO workflow_notifications(id,recipient_id,event,entity_id) VALUES ($1,$2,'fixture',$3)",
    [notificationId,target.id,randomUUID()]);

  type Row = {id:string; status:string; can_delete?:boolean; can_restore?:boolean};
  const base = 'https://portal.example/api/admin/users';
  const list = async (actor:Identity, query='') =>
    await adminRead(actor,'users',new URL(base+query)) as {rows:Row[];total:number};
  const detail = async (actor:Identity, id:string) =>
    await adminRead(actor,'users',new URL(base+'/'+id),id) as {user:Row};
  const state = async () => (await db.query(`SELECT username,status,archived_at IS NOT NULL AS archived,
    (SELECT count(*)::int FROM sessions WHERE user_id=u.id) AS sessions,
    EXISTS(SELECT 1 FROM user_permission_overrides WHERE user_id=u.id AND permission_id=$2 AND allowed) AS reader
    FROM users u WHERE id=$1`,[target.id,WINDYHUB_VIEW])).rows[0];
  const verifyHistory = async () => {
    assert.equal((await db.query('SELECT actor_user_id FROM audit_logs WHERE id=$1',[historyId])).rows[0].actor_user_id,target.id);
    assert.equal((await db.query('SELECT recipient_id FROM workflow_notifications WHERE id=$1',[notificationId])).rows[0].recipient_id,target.id);
    assert.equal((await sessionIdentity(unaffected))?.id,admin.id);
    assert.equal((await db.query('SELECT count(*)::int n FROM users')).rows[0].n,7);
  };
  const active = {username:'reader',status:'ACTIVE',archived:false,sessions:2,reader:true};
  const deleted = {username:'reader',status:'INACTIVE',archived:true,sessions:0,reader:false};

  await t.test('permissions reflect protected accounts and are rechecked on writes',async () => {
    assert.ok(canManageWindyHub(owner.actor));
    assert.ok(can(admin.actor,'users.manage'));
    const users = await list(peer.actor);
    assert.equal(users.rows.find(u => u.id===admin.id)?.can_delete,true);
    assert.equal((await detail(peer.actor,admin.id)).user.can_delete,true);
    assert.equal(users.rows.find(u => u.id===target.id)?.can_delete,false);
    assert.equal((await detail(owner.actor,target.id)).user.can_delete,true);
    await assert.rejects(() => userAction(peer.actor,target.id,'delete',target.confirmation),{status:403});
    await assert.rejects(() => userAction(owner.actor,owner.id.toUpperCase(),'delete',owner.confirmation),{status:400});
    for (const protectedUser of [peer,owner]) {
      assert.ok(!users.rows.find(u => u.id===protectedUser.id)?.can_delete);
      await assert.rejects(() => userAction(peer.actor,protectedUser.id,'delete',protectedUser.confirmation));
    }
    assert.ok(!(await detail(admin.actor,target.id)).user.can_delete);
    await db.query("UPDATE user_roles SET role_id='ADMIN' WHERE user_id=$1",[stale.id]);
    for (const actor of [stale.actor,admin.actor]) {
      await assert.rejects(() => userAction(actor,target.id,'delete',target.confirmation),{status:403});
    }
    await assert.rejects(() => list(admin.actor,'?deleted=1'),{status:403});
    for (const bad of [{},{confirmUsername:'someoneelse'}]) {
      await assert.rejects(() => userAction(owner.actor,target.id,'delete',bad));
    }
    assert.deepEqual(await state(),active);
    assert.ok(canViewWindyHub((await sessionIdentity(firstSession))!));
  });

  await t.test('inactive and departed employees do not appear in deleted accounts',async () => {
    assert.equal((await list(owner.actor,'?deleted=1')).total,0);
    const ordinary = await list(owner.actor);
    assert.equal(ordinary.rows.find(u => u.id===inactive.id)?.status,'INACTIVE');
    assert.equal(ordinary.rows.find(u => u.id===left.id)?.status,'LEFT');
    for (const user of [left,inactive]) {
      await assert.rejects(() => userAction(owner.actor,user.id,'restore',user.confirmation));
    }
  });

  await t.test('restoring a departed employee preserves the original departure archive',async()=>{
    const current=async()=>(await db.query("SELECT status, archived_at::text FROM users WHERE id=$1",[left.id])).rows[0];
    const before=await current();
    assert.equal(before.status,'LEFT');
    await userAction(owner.actor,left.id,'delete',left.confirmation);
    assert.equal((await list(owner.actor,'?deleted=1')).rows[0].id,left.id);
    await userAction(owner.actor,left.id,'restore',left.confirmation);
    assert.deepEqual(await current(),before);
  });

  await t.test('a manager must first hand over their reports and unresolved approvals',async()=>{
    await db.query('UPDATE users SET manager_user_id=$1 WHERE id=$2',[target.id,admin.id]);
    await assert.rejects(()=>userAction(owner.actor,target.id,'delete',target.confirmation),{status:409});
    await db.query('UPDATE users SET manager_user_id=NULL WHERE id=$1',[admin.id]);
    const type=randomUUID(), leave=randomUUID();
    await db.query("INSERT INTO leave_types(id,name,code) VALUES ($1,'Leave','TEST')",[type]);
    await db.query(`INSERT INTO leave_requests(id,owner_id,type_id,manager_id,hr_approver_id,start_date,end_date,part,days,deducts_balance,status)
      VALUES ($1,$2,$3,$4,$5,current_date,current_date,'FULL',1,false,'PENDING_MANAGER')`,[leave,admin.id,type,peer.id,target.id]);
    await db.query("INSERT INTO approvals(id,leave_id,approver_id,stage) VALUES ($1,$2,$3,'MANAGER')",[randomUUID(),leave,peer.id]);
    await assert.rejects(()=>userAction(owner.actor,target.id,'delete',target.confirmation),{status:409});
    await assert.rejects(()=>userAction(owner.actor,peer.id,'delete',peer.confirmation),{status:409});
    await db.query("UPDATE approvals SET status='CANCELLED',completed_at=now() WHERE leave_id=$1",[leave]);
    await db.query("UPDATE leave_requests SET status='CANCELLED' WHERE id=$1",[leave]);
    assert.deepEqual(await state(),active);
  });

  await t.test('deletion hides the user, revokes all sessions and removes WindyHub access',async () => {
    await userAction(owner.actor,target.id,'delete',target.confirmation);
    assert.deepEqual(await state(),deleted);
    assert.equal(await sessionIdentity(firstSession),null);
    assert.equal(await sessionIdentity(secondSession),null);
    assert.equal(await identityFor(db,target.id),null);
    assert.equal((await list(owner.actor,'?q=reader')).total,0);
    assert.equal((await list(owner.actor)).total,6);
    const {stats}=await adminRead(owner.actor,'summary',new URL(base)) as {stats:Record<string,number>};
    assert.equal(stats.total,6);
    assert.equal(stats.inactive,2);
    await assert.rejects(()=>userAction(owner.actor,target.id,'delete',target.confirmation),{status:409});
    await assert.rejects(() => detail(owner.actor,target.id),{status:404});
    const trash = await list(owner.actor,'?deleted=1');
    assert.equal(trash.total,1);
    assert.equal(trash.rows[0].id,target.id);
    assert.equal(trash.rows[0].can_restore,true);
    await verifyHistory();
  });

  await t.test('normal editing, password resets and status changes cannot revive a deleted user',async () => {
    await assert.rejects(() => userAction(owner.actor,target.id,'status',{status:'ACTIVE'}));
    await assert.rejects(() => userAction(owner.actor,target.id,'reset-password',{}));
    await assert.rejects(() => saveUser(owner.actor,{...target.data,first_name:'Edited'},target.id));
    await assert.rejects(() => userAction(owner.actor,target.id,'restore',{confirmUsername:'notreader'}));
    for (const actor of [admin.actor,stale.actor]) {
      await assert.rejects(() => userAction(actor,target.id,'restore',target.confirmation),{status:403});
    }
    assert.deepEqual(await state(),deleted);
    assert.equal((await db.query('SELECT first_name FROM users WHERE id=$1',[target.id])).rows[0].first_name,'Test');
    assert.equal((await db.query('SELECT password_hash FROM credentials WHERE user_id=$1',[target.id])).rows[0].password_hash,'fixture');
  });

  await t.test('restoration keeps the same account inactive, without former report grants or sessions',async () => {
    await userAction(owner.actor,target.id,'restore',target.confirmation);
    assert.deepEqual(await state(),{...deleted,archived:false});
    assert.equal((await detail(owner.actor,target.id)).user.status,'INACTIVE');
    assert.equal((await list(owner.actor,'?deleted=1')).total,0);
    assert.equal((await list(owner.actor,'?q=reader')).rows[0].id,target.id);
    assert.equal(await identityFor(db,target.id),null);
    const logs = await db.query(`SELECT action FROM audit_logs WHERE actor_user_id=$1 AND entity_id=$2
      AND action IN ('user.deleted','user.restored') ORDER BY created_at`,[owner.id,target.id]);
    assert.deepEqual(logs.rows,[{action:'user.deleted'},{action:'user.restored'}]);
    await verifyHistory();
    await userAction(owner.actor,target.id,'status',{status:'ACTIVE'});
    assert.ok(!canViewWindyHub((await identityFor(db,target.id))!));
    assert.equal(await sessionIdentity(firstSession),null);
    assert.equal(await sessionIdentity(secondSession),null);
  });
});
