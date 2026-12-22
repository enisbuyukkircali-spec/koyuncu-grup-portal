// Operator-only setup. A deployment can opt in after validation and successful compilation.
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {type DB,transaction} from '../lib/db';
import {WINDYHUB_VIEW,WINDYHUB_MANAGER} from '../lib/permissions';
import {AppError} from '../lib/security';

async function verifiedOwner(db:DB,username:string,email:string,write=false){
 if(!/^[a-z0-9._-]{3,64}$/.test(username)||!email||email.length>254){
  throw new AppError(400,'Kullanıcı adı ve kurumsal e-posta adresi gereklidir.');
 }
 const mutex=await db.query('SELECT id FROM app_lock WHERE id=1'+(write?' FOR UPDATE':''));
 if(mutex.rows.length!==1)throw new AppError(409,'Portal kurulumu eksik.');
 const result=await db.query<{id:string}>(`
  SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id
  JOIN roles r ON ur.role_id=r.id AND r.active
  WHERE r.id='SUPER_ADMIN' AND u.username=$1 AND u.email=$2
    AND u.status='ACTIVE' AND u.archived_at IS NULL
  LIMIT 2 ${write?'FOR UPDATE OF u':''}`,[username,email.toLowerCase()]);
 if(result.rows.length!==1)throw new AppError(404,'Kullanıcı adı ve e-posta aktif bir süper yöneticiyle eşleşmiyor.');
 return result.rows[0];
}

export async function validateWindyHubOwner(username:string,email:string){
 return transaction(async db=>{
  await db.query('SET TRANSACTION READ ONLY');
  // Resolve required columns without retrieving personnel or credential data.
  await db.query(`SELECT u.username,u.email,u.must_change_password,u.first_name,u.last_name,u.photo,u.show_in_directory,
   c.user_id,c.password_hash,s.token_hash,s.expires_at,s.user_id,p.id,p.name,p.group_name,rp.role_id,rp.permission_id,
   o.user_id,o.permission_id,o.allowed,a.id,a.actor_user_id,a.action,a.entity_type,a.entity_id,a.details,
   l.key_hash,l.count,l.window_end FROM users u,credentials c,sessions s,permissions p,role_permissions rp,
   user_permission_overrides o,audit_logs a,login_limits l LIMIT 0`);
  const missing=await db.query(`SELECT 1 FROM unnest(ARRAY[
   'companies','locations','departments','units','job_titles','employee_types','inventory_items','asset_assignments',
   'announcements','documents','news','events','homepage_content','dashboard_data_cache','requests',
   'leave_requests','approvals','workflow_notifications','suggestions','meeting_rooms','meeting_reservations',
   'brand_assets','content_acknowledgements','ticket_tasks','surveys','employee_checklists','fleet_vehicles',
   'training_assignments','training_categories','employee_orientations'
  ]) AS required(relation) WHERE to_regclass(relation) IS NULL LIMIT 1`);
  if(missing.rows.length)throw new AppError(409,'Portal kurulumu eksik.');
  // An exact active account match also rules out an empty database.
  const owner=await verifiedOwner(db,username,email);
  const credential=await db.query("SELECT 1 FROM credentials WHERE user_id=$1 AND password_hash<>''",[owner.id]);
  if(credential.rows.length!==1)throw new AppError(409,'Hesap kurulumu eksik.');
  return owner.id;
 });
}

export async function grantInitialWindyHub(username:string,email:string,expectedId?:string){
 return transaction(async db=>{
  const target=await verifiedOwner(db,username,email,true);
  if(expectedId!==undefined&&target.id!==expectedId)throw new AppError(409,'Hesap değişti.');
  const managers=await db.query<{user_id:string}>('SELECT user_id FROM user_permission_overrides WHERE permission_id=$1 AND allowed',[WINDYHUB_MANAGER]);
  if(managers.rows.length===1&&managers.rows[0].user_id===target.id)return false;
  if(managers.rows.length)throw new AppError(409,'WindyHub erişimini başka bir hesap yönetiyor.');
  const others=await db.query('SELECT 1 FROM user_permission_overrides WHERE permission_id=$1 AND allowed AND user_id<>$2 LIMIT 1',[WINDYHUB_VIEW,target.id]);
  if(others.rows.length)throw new AppError(409,'Başka bir kullanıcıda erişim izni var. İlk kurulum öncesinde mevcut izinleri doğrulayın.');
  await db.query(`INSERT INTO permissions(id,name,group_name) VALUES
   ($1,'WindyHub raporları','Uygulama erişimi'),($2,'WindyHub erişim yöneticisi','Uygulama erişimi')
   ON CONFLICT (id) DO NOTHING`,[WINDYHUB_VIEW,WINDYHUB_MANAGER]);
  await db.query(`INSERT INTO user_permission_overrides (user_id,permission_id,allowed)
   VALUES ($1,$2,true),($1,$3,true) ON CONFLICT (user_id,permission_id) DO UPDATE SET allowed=true`,
   [target.id,WINDYHUB_VIEW,WINDYHUB_MANAGER]);
  await db.query('DELETE FROM sessions WHERE user_id=$1',[target.id]);
  await db.query("INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id,details) VALUES ($1,NULL,'windyhub.granted','user',$2,$3)",
   [randomUUID(),target.id,JSON.stringify({source:'operator-initial-grant',manager:true})]);
  return true;
 });
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const args=process.argv.slice(2);
 if(args.length!==2){
  console.error('node --import tsx scripts/grant-windyhub.ts <kullanıcı_adı> <kurumsal_e-posta>');
  process.exit(1);
 }
 grantInitialWindyHub(args[0],args[1]).then(changed=>{
  console.log(changed?'WindyHub erişimi verildi. Yeni bir oturum açın.':'WindyHub erişim yöneticisi zaten bu hesaptır.');
  process.exit(0);
 }).catch(error=>{
  console.error(error instanceof AppError?error.message:'İzin verilemedi. Bağlantıyı ve veritabanı kurulumunu kontrol edin.');
  process.exit(1);
 });
}
