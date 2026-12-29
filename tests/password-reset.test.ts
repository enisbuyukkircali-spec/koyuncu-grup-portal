import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import nodemailer from 'nodemailer';
import {injectTestDB} from '../lib/db';
import {digest,hashPassword,verifyPassword,readJSON} from '../lib/security';
import {requestPasswordReset,verifyResetCode,completePasswordReset} from '../lib/password-reset';
import {resetMessage,smtpSettings} from '../lib/password-reset-mail';

test('password reset: matched credentials, generic response, limited attempts, expiry, one-time grant, password and session lifecycle',async()=>{
 Object.assign(process.env,{NODE_ENV:'test'});
 process.env.PASSWORD_RESET_SECRET=randomBytes(32).toString('base64url');
 const pg=new PGlite();
 const db={query:async(sql:string,args?:unknown[])=>pg.query<any>(sql,args)};
 injectTestDB(db);
 try{
  await pg.exec(await readFile('db/001_phase2.sql','utf8'));
  const migration=await readFile('db/020_password_reset.sql','utf8');
  await pg.exec(migration);await pg.exec(migration);
  const original=await hashPassword('OriginalPassword123');
  async function user(username:string,status='ACTIVE'){
   const id=randomUUID();
   await db.query('INSERT INTO users(id,personnel_no,first_name,last_name,email,username,status) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,id,'Test','Person',username+'@example.test',username,status]);
   await db.query('INSERT INTO credentials(user_id,password_hash) VALUES($1,$2)',[id,original]);
   return id;
  }
  const id=await user('demo');
  const other=await user('other');
  await user('disabled','INACTIVE');
  const request=await requestPasswordReset('DEMO','DEMO@example.test','ip-a');
  assert.match(request.challenge,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(request.mail?.to,'demo@example.test');
  assert.match(request.mail!.code,/^[0-9]{6}$/);
  assert.equal(request.mail?.name,'Test Person');
  const stored=(await db.query('SELECT * FROM password_reset_challenges WHERE id_hash=$1',[digest(request.challenge)])).rows[0];
  assert.notEqual(stored.code_hash,request.mail!.code);
  assert.notEqual(stored.id_hash,request.challenge);
  assert.equal(stored.user_id,id);
  for(const [name,email] of [['demo','other@example.test'],['missing','demo@example.test'],['disabled','disabled@example.test']]){
   const unavailable=await requestPasswordReset(name,email,'ip-a');
   assert.equal(unavailable.mail,null);
   assert.match(unavailable.challenge,/^[A-Za-z0-9_-]{43}$/);
   await assert.rejects(()=>verifyResetCode(unavailable.challenge,request.mail!.code,'ip-a'),{status:400});
  }
  const wrong=request.mail!.code==='111111'?'222222':'111111';
  await assert.rejects(()=>verifyResetCode(request.challenge,wrong,'ip-a'),{status:400});
  assert.equal((await db.query('SELECT attempts FROM password_reset_challenges WHERE id_hash=$1',[digest(request.challenge)])).rows[0].attempts,1);
  const grant=await verifyResetCode(request.challenge,request.mail!.code,'ip-a');
  assert.match(grant,/^[A-Za-z0-9_-]{43}$/);
  await assert.rejects(()=>verifyResetCode(request.challenge,request.mail!.code,'ip-a'),{status:400});
  await assert.rejects(()=>completePasswordReset(request.challenge,'NewPassword123','NewPassword123','ip-a'),{status:400});
  await assert.rejects(()=>completePasswordReset(grant,'NewPassword123','DifferentPassword','ip-a'),{status:400});
  await db.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES('old-token',$1,now()+interval '1 hour'),('unrelated-token',$2,now()+interval '1 hour')",[id,other]);
  await completePasswordReset(grant,'NewPassword123','NewPassword123','ip-a');
  const current=(await db.query('SELECT password_hash FROM credentials WHERE user_id=$1',[id])).rows[0].password_hash;
  assert.equal(await verifyPassword('NewPassword123',current),true);
  assert.equal(await verifyPassword('OriginalPassword123',current),false);
  assert.equal((await db.query('SELECT must_change_password FROM users WHERE id=$1',[id])).rows[0].must_change_password,false);
  assert.equal((await db.query('SELECT token_hash FROM sessions ORDER BY token_hash')).rows[0].token_hash,'unrelated-token');
  assert.equal((await db.query('SELECT action FROM audit_logs WHERE entity_id=$1',[id])).rows[0].action,'PASSWORD_RESET_SELF');
  await assert.rejects(()=>completePasswordReset(grant,'AgainPassword123','AgainPassword123','ip-a'),{status:400});
  const a=await requestPasswordReset('other','other@example.test','ip-b');
  const b=await requestPasswordReset('other','other@example.test','ip-b');
  await assert.rejects(()=>verifyResetCode(a.challenge,a.mail!.code,'ip-b'),{status:400});
  const bad=b.mail!.code==='111111'?'222222':'111111';
  for(let i=0;i<5;i++)await assert.rejects(()=>verifyResetCode(b.challenge,bad,'ip-b'),{status:400});
  await assert.rejects(()=>verifyResetCode(b.challenge,b.mail!.code,'ip-b'),{status:400});
  const c=await requestPasswordReset('other','other@example.test','ip-b');
  await db.query("UPDATE password_reset_challenges SET code_expires_at=now()-interval '1 minute' WHERE id_hash=$1",[digest(c.challenge)]);
  await assert.rejects(()=>verifyResetCode(c.challenge,c.mail!.code,'ip-b'),{status:400});
  await assert.rejects(()=>requestPasswordReset('other','other@example.test','ip-b'),{status:429});
  const staleId=await user('stale');
  const stale=await requestPasswordReset('stale','stale@example.test','ip-c');
  const staleGrant=await verifyResetCode(stale.challenge,stale.mail!.code,'ip-c');
  await db.query("UPDATE users SET status='INACTIVE' WHERE id=$1",[staleId]);
  await assert.rejects(()=>completePasswordReset(staleGrant,'AnotherPassword123','AnotherPassword123','ip-c'),{status:400});
  await user('expired');
  const exp=await requestPasswordReset('expired','expired@example.test','ip-d');
  const expGrant=await verifyResetCode(exp.challenge,exp.mail!.code,'ip-d');
  await db.query("UPDATE password_reset_challenges SET grant_expires_at=now()-interval '1 minute' WHERE grant_hash=$1",[digest(expGrant)]);
  await assert.rejects(()=>completePasswordReset(expGrant,'AnotherPassword123','AnotherPassword123','ip-d'),{status:400});
  const changedId=await user('changed');
  const changed=await requestPasswordReset('changed','changed@example.test','ip-e');
  const changedGrant=await verifyResetCode(changed.challenge,changed.mail!.code,'ip-e');
  await db.query("UPDATE users SET email='new@example.test' WHERE id=$1",[changedId]);
  await assert.rejects(()=>completePasswordReset(changedGrant,'AnotherPassword123','AnotherPassword123','ip-e'),{status:400});
 }finally{await pg.close();}
});
test('email: approved design, escaped HTML, embedded logo, plain text and secure SMTP',async()=>{
 const message=resetMessage({to:'test@example.test',name:'İsim <script>',code:'123456'});
 assert.match(message.html,/İsim &lt;script&gt;/);assert.ok(!message.html.includes('<script>'));
 assert.match(message.html,/34px/);assert.match(message.html,/Birlikte Daha Güçlüyüz/);
 assert.match(message.text,/123456/);assert.ok(!message.subject.includes('123456'));
 assert.equal(message.attachments[0].content.subarray(1,4).toString(),'PNG');
 const stream=nodemailer.createTransport({streamTransport:true,buffer:true});
 const result=await stream.sendMail({...message,from:'noreply@example.test'});
 assert.match(String(result.message),/multipart\/mixed|multipart\/alternative|multipart\/related/);
 assert.match(String(result.message),/Content-ID: <koyuncu-grup-password-reset>/);
 assert.throws(()=>smtpSettings({}),{status:503});
 const env={PASSWORD_RESET_SMTP_HOST:'smtp.example.test',PASSWORD_RESET_SMTP_PORT:'587',PASSWORD_RESET_SMTP_USER:'noreply@example.test',PASSWORD_RESET_SMTP_PASSWORD:'test-only',PASSWORD_RESET_FROM:'noreply@example.test'};
 assert.equal(smtpSettings(env).requireTLS,true);
 assert.equal(smtpSettings({...env,PASSWORD_RESET_SMTP_PORT:'465'}).secure,true);
 assert.throws(()=>smtpSettings({...env,PASSWORD_RESET_SMTP_PORT:'25'}),{status:503});
});
test('auth request origin is enforced for password recovery API',async()=>{
 await assert.rejects(()=>readJSON(new Request('https://koyuncuport.com/api/auth/reset-request',{method:'POST',headers:{origin:'https://evil.example.test','content-type':'application/json'},body:'{}'})),{status:403});
});
