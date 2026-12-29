import {createHmac,randomInt,randomUUID,timingSafeEqual} from 'node:crypto';
import {database,transaction,lock,DB} from './db';
import {AppError,digest,newToken,hashPassword,validatePassword} from './security';

const CODE_MINUTES=10;
const GRANT_MINUTES=10;
const MAX_ATTEMPTS=5;
const INVALID_CODE='Doğrulama kodu geçersiz veya süresi dolmuş. Yeni kod isteyin.';
const INVALID_GRANT='Şifre yenileme oturumunuzun süresi dolmuş. Yeniden başlayın.';
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ResetMail={to:string;name:string;code:string};
type Account={id:string;email:string;username:string;first_name:string;last_name:string;password_hash:string};
type Challenge={user_id:string;account_snapshot:string;code_hash:string|null;attempts:number;code_live:boolean;grant_live:boolean};
type RequestResult={challenge:string;mail:ResetMail|null};

function secret(){const value=process.env.PASSWORD_RESET_SECRET??'';if(!tokenPattern.test(value))throw new AppError(503,'Şifre yenileme hizmeti henüz hazır değil.');return value;}
function codeDigest(challenge:string,code:string){return createHmac('sha256',secret()).update('password-reset:v1:'+challenge+':'+code).digest('hex');}
function snapshot(a:Account){return digest(a.id+'\0'+a.username+'\0'+a.email+'\0'+a.password_hash);}
function equal(a:string,b:string){return a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));}
async function rate(key:string,maximum:number){
 const row=(await database().query<{count:number}>(`INSERT INTO login_limits(key_hash,count,window_end) VALUES($1,1,now()+interval '15 minutes')
 ON CONFLICT(key_hash) DO UPDATE SET count=CASE WHEN login_limits.window_end<now() THEN 1 ELSE login_limits.count+1 END,window_end=CASE WHEN login_limits.window_end<now() THEN now()+interval '15 minutes' ELSE login_limits.window_end END RETURNING count`,[digest('password-reset:'+key)])).rows[0];
 if(row.count>maximum)throw new AppError(429,'Çok fazla deneme yapıldı. 15 dakika sonra tekrar deneyin.');
}
async function account(db:DB,userId:string){
 return (await db.query<Account>(`SELECT u.id,u.email,u.username,u.first_name,u.last_name,c.password_hash FROM users u JOIN credentials c ON c.user_id=u.id
 WHERE u.id=$1 AND u.status IN('ACTIVE','ON_LEAVE') AND u.archived_at IS NULL`,[userId])).rows[0];
}
export function resetEnabled(){return process.env.PASSWORD_RESET_ENABLED==='1';}
export async function requestPasswordReset(username:unknown,email:unknown,ip:string):Promise<RequestResult>{
 secret();
 if(typeof username!=='string'||typeof email!=='string'||username.length>254||email.length>254||!username.trim()||!emailPattern.test(email.trim()))throw new AppError(400,'Kullanıcı adı ve e-posta adresini kontrol edin.');
 const normalized=username.trim().toLowerCase(),address=email.trim().toLowerCase();
 await rate('request:ip:'+ip,20);await rate('request:username:'+normalized,3);
 const challenge=newToken(),code=String(randomInt(100000,1000000)),idHash=digest(challenge),hashed=codeDigest(challenge,code);
 return transaction(async db=>{
  await lock(db);
  await db.query(`DELETE FROM password_reset_challenges WHERE coalesce(grant_expires_at,code_expires_at)<now()-interval '1 day'`);
  const row=(await db.query<Account>(`SELECT u.id,u.email,u.username,u.first_name,u.last_name,c.password_hash FROM users u JOIN credentials c ON c.user_id=u.id
  WHERE u.username=$1 AND u.email=$2 AND u.status IN('ACTIVE','ON_LEAVE') AND u.archived_at IS NULL`,[normalized,address])).rows[0];
  if(!row)return {challenge,mail:null};
  await db.query('DELETE FROM password_reset_challenges WHERE user_id=$1 AND grant_hash IS NULL',[row.id]);
  await db.query(`INSERT INTO password_reset_challenges(id_hash,user_id,account_snapshot,code_hash,code_expires_at) VALUES($1,$2,$3,$4,now()+($5::int*interval '1 minute'))`,[idHash,row.id,snapshot(row),hashed,CODE_MINUTES]);
  return {challenge,mail:{to:row.email,name:(row.first_name+' '+row.last_name).trim(),code}};
 });
}
export async function verifyResetCode(challenge:unknown,code:unknown,ip:string){
 secret();await rate('verify:ip:'+ip,60);
 if(typeof challenge!=='string'||!tokenPattern.test(challenge)||typeof code!=='string'||!/^\d{6}$/.test(code))throw new AppError(400,INVALID_CODE);
 const id=digest(challenge);
 const grant=await transaction(async db=>{
  await lock(db);
  const row=(await db.query<Challenge>(`SELECT user_id,account_snapshot,code_hash,attempts,code_expires_at>now() AS code_live,grant_expires_at>now() AS grant_live FROM password_reset_challenges WHERE id_hash=$1 FOR UPDATE`,[id])).rows[0];
  if(!row||!row.code_live||!row.code_hash||row.attempts>=MAX_ATTEMPTS)return null;
  const user=await account(db,row.user_id);
  if(!user||snapshot(user)!==row.account_snapshot){await db.query('DELETE FROM password_reset_challenges WHERE id_hash=$1',[id]);return null;}
  if(!equal(row.code_hash,codeDigest(challenge,code))){
   await db.query('UPDATE password_reset_challenges SET attempts=attempts+1 WHERE id_hash=$1',[id]);return null;
  }
  const token=newToken();
  await db.query(`UPDATE password_reset_challenges SET code_hash=NULL,grant_hash=$1,grant_expires_at=now()+($2::int*interval '1 minute') WHERE id_hash=$3`,[digest(token),GRANT_MINUTES,id]);
  return token;
 });
 if(!grant)throw new AppError(400,INVALID_CODE);
 return grant;
}
export async function completePasswordReset(grant:unknown,next:unknown,confirm:unknown,ip:string){
 secret();await rate('complete:ip:'+ip,20);
 if(typeof grant!=='string'||!tokenPattern.test(grant))throw new AppError(400,INVALID_GRANT);
 if(next!==confirm)throw new AppError(400,'Şifreler eşleşmiyor.');
 validatePassword(next);
 const hash=digest(grant);
 // Fail before the expensive password hash if no valid grant exists.
 const pre=(await database().query<{user_id:string}>(`SELECT user_id FROM password_reset_challenges WHERE grant_hash=$1 AND grant_expires_at>now() AND code_hash IS NULL`,[hash])).rows[0];
 if(!pre)throw new AppError(400,INVALID_GRANT);
 const hashed=await hashPassword(next);
 const done=await transaction(async db=>{
  await lock(db);
  const row=(await db.query<Challenge>(`SELECT user_id,account_snapshot,code_hash,attempts,code_expires_at>now() AS code_live,grant_expires_at>now() AS grant_live FROM password_reset_challenges WHERE grant_hash=$1 FOR UPDATE`,[hash])).rows[0];
  if(!row||!row.grant_live||row.code_hash!==null)return false;
  const user=await account(db,row.user_id);
  if(!user||snapshot(user)!==row.account_snapshot){await db.query('DELETE FROM password_reset_challenges WHERE grant_hash=$1',[hash]);return false;}
  await db.query('UPDATE credentials SET password_hash=$1,changed_at=now() WHERE user_id=$2',[hashed,user.id]);
  await db.query('UPDATE users SET must_change_password=false,updated_at=now() WHERE id=$1',[user.id]);
  await db.query('DELETE FROM sessions WHERE user_id=$1',[user.id]);
  await db.query('DELETE FROM password_reset_challenges WHERE user_id=$1',[user.id]);
  await db.query('INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id) VALUES($1,$2,$3,$4,$5)',[randomUUID(),user.id,'PASSWORD_RESET_SELF','users',user.id]);
  return true;
 });
 if(!done)throw new AppError(400,INVALID_GRANT);
}
