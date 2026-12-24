import {uploadedImageValid} from './upload';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {DB,database,transaction,lock} from './db';
import {Identity,can,canAction,allPermissionIds,rolePermissionIds,WINDYHUB_VIEW,WINDYHUB_MANAGER,WINDYHUB_OFFICE,canManageWindyHub} from './permissions';
import {mappedOffice} from './windyhub-offices';
import {AppError,hashPassword,temporaryPassword} from './security';
import {identityFor} from './auth-core';
const optionalText=z.string().max(250).nullish();
const optionalId=z.string().uuid().nullable().optional();
const photo=z.string().max(280000).nullable().optional().refine(value=>!value||uploadedImageValid(value),'En fazla 200 KB geçerli PNG, JPEG veya WebP görseli seçin.');
const status=z.enum(['ACTIVE','INACTIVE','ON_LEAVE','LEFT']);
const userSchema=z.object({expertise:z.string().trim().max(1000).optional(),show_in_directory:z.boolean().optional(),show_birthday:z.boolean().optional(),birth_date:z.string().date().refine(v=>v<=new Date().toISOString().slice(0,10),'Doğum tarihi gelecekte olamaz.').nullable().optional(),personnel_no:z.string().trim().min(1).max(50).transform(s=>s.toUpperCase()),first_name:z.string().trim().min(1).max(80),last_name:z.string().trim().min(1).max(80),email:z.string().trim().email().max(254).transform(s=>s.toLowerCase()),username:z.string().trim().regex(/^[a-zA-Z0-9._-]{3,64}$/).transform(s=>s.toLowerCase()),photo,phone:optionalText,extension:optionalText,company_id:optionalId,location_id:optionalId,department_id:optionalId,unit_id:optionalId,job_title_id:optionalId,manager_user_id:optionalId,start_date:z.string().date().nullable().optional(),employee_type_id:z.string().max(50).nullable().optional(),status,role_ids:z.array(z.string().max(64)).min(1).max(15),overrides:z.record(z.string(),z.boolean()).default({}),temporary_password:z.string().min(6).max(128).optional()}).strict();
const orgSchema=z.object({description:z.string().max(2000).optional(),website:z.string().max(250).refine(v=>!v||/^https?:\/\//i.test(v),'HTTP/HTTPS adresi girin.').optional(),contact_user_id:optionalId,name:z.string().trim().min(1).max(120),code:z.string().trim().min(1).max(40).transform(s=>s.toUpperCase()),active:z.boolean().default(true),company_id:optionalId,department_id:optionalId,parent_id:optionalId,manager_user_id:optionalId,logo:photo,address:z.string().max(500).nullish(),city:optionalText,district:optionalText,country:optionalText,latitude:z.number().min(-90).max(90).nullable().optional(),longitude:z.number().min(-180).max(180).nullable().optional(),timezone:z.string().max(100).refine(s=>{try{new Intl.DateTimeFormat('tr',{timeZone:s});return true;}catch{return false;}},'Geçerli saat dilimi girin.').optional(),phone:optionalText}).strict();
export const orgResources:Record<string,{table:string;permission:string;fields:string[]}>= {companies:{table:'companies',permission:'companies',fields:['name','code','logo','active','description','website','phone','address','contact_user_id']},locations:{table:'locations',permission:'locations',fields:['name','code','company_id','address','city','district','country','latitude','longitude','timezone','phone','active']},departments:{table:'departments',permission:'departments',fields:['name','code','company_id','parent_id','manager_user_id','active']},units:{table:'units',permission:'units',fields:['name','code','company_id','department_id','manager_user_id','active']},'job-titles':{table:'job_titles',permission:'jobtitles',fields:['name','code','company_id','department_id','active']}};
export function required(actor:Identity,resource:string,action:string){if(!can(actor,'admin.view')||!canAction(actor,resource,action))throw new AppError(403,'Bu işlem için yetkiniz bulunmuyor.');}
export function requirePermission(actor:Identity,permission:string){if(!can(actor,'admin.view')||!can(actor,permission))throw new AppError(403,'Bu işlem için yetkiniz bulunmuyor.');}
async function acting(db:DB,actor:Identity){const live=await identityFor(db,actor.id);if(!live||live.must_change_password)throw new AppError(401,'Yeniden giriş yapın.');return live;}
export async function audit(db:DB,actor:string,action:string,type:string,id:string,details?:Record<string,unknown>){if(details){await db.query('INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),actor,action,type,id,JSON.stringify(details)]);return;}await db.query('INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id) VALUES($1,$2,$3,$4,$5)',[randomUUID(),actor,action,type,id]);}
async function record(db:DB,table:string,id:string){const row=(await db.query<Record<string,unknown>>(`SELECT *${table==='users'?',birth_date::text':''} FROM ${table} WHERE id=$1`,[id])).rows[0];if(!row)throw new AppError(404,'Kayıt bulunamadı.');return row;}
async function validateManager(db:DB,id:string,manager:string|null|undefined){if(!manager)return;const m=await record(db,'users',manager);if(m.status!=='ACTIVE'||m.archived_at)throw new AppError(400,'Aktif bir yönetici seçin.');const chain=(await db.query<{id:string}>('WITH RECURSIVE chain AS (SELECT id,manager_user_id FROM users WHERE id=$1 UNION SELECT u.id,u.manager_user_id FROM users u JOIN chain c ON u.id=c.manager_user_id) SELECT id FROM chain',[manager])).rows;if(chain.some(r=>r.id===id))throw new AppError(400,'Yönetici ilişkisi döngü oluşturamaz.');}
async function checkCompany(db:DB,table:string,id:unknown,company:unknown){if(!id)return;const row=await record(db,table,String(id));if(!row.active||row.archived_at)throw new AppError(400,'Pasif organizasyon kaydı seçilemez.');if(table!=='companies'&&row.company_id!==company)throw new AppError(400,'Seçilen kayıtlar aynı şirkete bağlı olmalıdır.');return row;}
async function validateUserOrg(db:DB,data:z.infer<typeof userSchema>,id:string){await checkCompany(db,'companies',data.company_id,data.company_id);for(const [field,table]of [['location_id','locations'],['department_id','departments'],['unit_id','units'],['job_title_id','job_titles']] as const){const row=await checkCompany(db,table,data[field],data.company_id);if(row&&row.department_id&&row.department_id!==data.department_id)throw new AppError(400,'Birim ve ünvan seçilen departmana bağlı olmalıdır.');}await validateManager(db,id,data.manager_user_id);if(data.employee_type_id&&!(await db.query('SELECT id FROM employee_types WHERE id=$1 AND active=true',[data.employee_type_id])).rows.length)throw new AppError(400,'Geçerli çalışan tipi seçin.');}
async function rolesFor(db:DB,id:string){return (await db.query<{role_id:string}>('SELECT role_id FROM user_roles WHERE user_id=$1',[id])).rows.map(r=>r.role_id);}
// LEFT may already have an archive date. An archived INACTIVE account is in
// the recycle bin. Ordinary INACTIVE users remain editable and reactivatable.
const deletedUserSQL="(u.status='INACTIVE' AND u.archived_at IS NOT NULL)";
function isDeletedUser(row:Record<string,unknown>){
 return row.status==='INACTIVE'&&row.archived_at!=null;
}
function requireCurrentUser(row:Record<string,unknown>){
 if(isDeletedUser(row))throw new AppError(404,'Kullanıcı silinmiş. Önce Silinen Kullanıcılar listesinden geri yükleyin.');
 return row;
}
function requireSuperAdmin(actor:Identity){
 if(!actor.roles.includes('SUPER_ADMIN')||actor.must_change_password)
  throw new AppError(403,'Bu işlem için süper yönetici yetkisi gerekiyor.');
}

// Use the same per-account protection for the list, the detail view and writes.
// Do not expose WindyHub's manager marker or individual grants in the user list.
async function protectedAccounts(db:DB,actor:Identity,ids:string[]){
 const grants=await db.query<{user_id:string}>(`
  SELECT DISTINCT user_id FROM user_permission_overrides
  WHERE user_id=ANY($1::uuid[]) AND allowed
  AND (permission_id=$2 OR (permission_id IN ($3,$5) AND NOT $4::boolean))
 `,[ids,WINDYHUB_MANAGER,WINDYHUB_VIEW,canManageWindyHub(actor),WINDYHUB_OFFICE]);
 return new Set([actor.id,...grants.rows.map(r=>r.user_id)]);
}
async function userActionsFor(db:DB,actor:Identity,rows:Record<string,unknown>[],deleted=false){
 if(!actor.roles.includes('SUPER_ADMIN')||actor.must_change_password||!rows.length)return;
 const protectedIds=await protectedAccounts(db,actor,rows.map(row=>String(row.id)));
 for(const row of rows){
  const eligible=!protectedIds.has(String(row.id));
  row.can_delete=eligible&&!deleted;
  row.can_restore=eligible&&deleted;
 }
}

async function changeUserDeletion(actor:Identity,id:string,action:'delete'|'restore',payload:Record<string,unknown>){
 return transaction(async db=>{
  await lock(db);
  const live=await acting(db,actor);
  requireSuperAdmin(live);
  const target=(await db.query<{id:string;username:string;status:string;archived_at:string|null}>(
   'SELECT id,username,status,archived_at::text FROM users WHERE id=$1 FOR UPDATE',[z.string().uuid().parse(id)]
  )).rows[0];
  if(!target)throw new AppError(404,'Kullanıcı bulunamadı.');
  const uid=target.id;
  if(uid===live.id)throw new AppError(400,'Kendi hesabınızı silemezsiniz.');
  if((await protectedAccounts(db,live,[uid])).has(uid))
   throw new AppError(403,'Bu hesabın erişimini değiştirme yetkiniz yok.');
  if(payload.confirmUsername!==target.username)
   throw new AppError(409,'Kullanıcı adı doğrulanamadı. Listeyi yenileyip işlemi tekrar onaylayın.');
  if(action==='delete'){
   if(isDeletedUser(target))throw new AppError(409,'Kullanıcı zaten silinmiş.');
   // live is an active super admin distinct from the target, under the shared
   // account lock, so this operation cannot remove the last super admin.
   const blockers=(await db.query<{pending:boolean;reports:boolean}>(`
    SELECT (EXISTS(SELECT 1 FROM approvals WHERE approver_id=$1 AND status='PENDING')
         OR EXISTS(SELECT 1 FROM leave_requests WHERE hr_approver_id=$1 AND status='PENDING_MANAGER')) AS pending,
     EXISTS(SELECT 1 FROM users WHERE manager_user_id=$1 AND status IN('ACTIVE','ON_LEAVE') AND archived_at IS NULL) AS reports
   `,[uid])).rows[0];
   if(blockers.pending)throw new AppError(409,'Bu kişinin onayını bekleyen işlemler var. Önce bekleyen onayları sonuçlandırın veya talepleri iptal edin.');
   if(blockers.reports)throw new AppError(409,'Bu kişiye bağlı çalışanlar var. Önce çalışanlara yeni bir yönetici atayın.');
   await db.query("UPDATE users SET status='INACTIVE',archived_at=now(),updated_at=now() WHERE id=$1",[uid]);
   const revoked=await db.query('DELETE FROM user_permission_overrides WHERE user_id=$1 AND permission_id IN ($2,$3) AND allowed RETURNING user_id',[uid,WINDYHUB_VIEW,WINDYHUB_OFFICE]);
   if(revoked.rows.length)await audit(db,live.id,'windyhub.revoked','user',uid);
   await audit(db,live.id,'user.deleted','user',uid,{previousStatus:target.status,previousArchive:target.archived_at});
  }else{
   if(!isDeletedUser(target))throw new AppError(409,'Kullanıcı silinenler listesinde bulunmuyor.');
   const previous=(await db.query<{status:string;archived:string|null}>(`
    SELECT details->>'previousStatus' AS status,details->>'previousArchive' AS archived
    FROM audit_logs WHERE entity_type='user' AND entity_id=$1 AND action='user.deleted'
    ORDER BY created_at DESC LIMIT 1
   `,[uid])).rows[0];
   if(!previous)throw new AppError(409,'Hesabın silme kaydı doğrulanamadı.');
   const departed=previous.status==='LEFT';
   // Restoring a record never reopens a session or reinstates report access.
   await db.query('UPDATE users SET status=$1,archived_at=$2::timestamptz,updated_at=now() WHERE id=$3',
    [departed?'LEFT':'INACTIVE',departed?previous.archived:null,uid]);
   await audit(db,live.id,'user.restored','user',uid);
  }
  await db.query('DELETE FROM sessions WHERE user_id=$1',[uid]);
  return {id:uid,deleted:action==='delete'};
 });
}

async function protectUser(db:DB,actor:Identity,id:string){
 const roles=await rolesFor(db,id);
 if(roles.includes('SUPER_ADMIN')&&!actor.roles.includes('SUPER_ADMIN'))throw new AppError(403,'Süper yönetici hesabını yalnızca süper yönetici değiştirebilir.');
 if(id!==actor.id&&(await db.query('SELECT 1 FROM user_permission_overrides WHERE user_id=$1 AND permission_id=$2 AND allowed',[id,WINDYHUB_MANAGER])).rows.length){
  throw new AppError(403,'Bu hesabı başka bir yönetici değiştiremez.');
 }
 return roles;
}
async function validateGrants(db:DB,actor:Identity,roles:string[],overrides:Record<string,boolean>){
 if(roles.includes('SUPER_ADMIN')&&!actor.roles.includes('SUPER_ADMIN'))throw new AppError(403,'Süper yönetici rolü veremezsiniz.');
 for(const role of roles){const r=await record(db,'roles',role);if(!r.active)throw new AppError(400,'Pasif rol atanamaz.');const ps=(await db.query<{permission_id:string}>('SELECT permission_id FROM role_permissions WHERE role_id=$1',[role])).rows;if(ps.some(p=>!can(actor,p.permission_id)))throw new AppError(403,'Kendi yetkilerinizden daha geniş bir rol atayamazsınız.');}
 for(const [p,value]of Object.entries(overrides)){if(p===WINDYHUB_VIEW||p===WINDYHUB_OFFICE)continue;if(!allPermissionIds.includes(p))throw new AppError(400,'Bilinmeyen yetki.');if(value&&!can(actor,p))throw new AppError(403,'Sahip olmadığınız yetkiyi veremezsiniz.');}
}
async function writeGrants(db:DB,id:string,roles:string[],overrides:Record<string,boolean>){await db.query('DELETE FROM user_roles WHERE user_id=$1',[id]);for(const r of new Set(roles))await db.query('INSERT INTO user_roles VALUES($1,$2)',[id,r]);await db.query('DELETE FROM user_permission_overrides WHERE user_id=$1 AND permission_id<>$2',[id,WINDYHUB_MANAGER]);for(const [p,v]of Object.entries(overrides))await db.query('INSERT INTO user_permission_overrides VALUES($1,$2,$3)',[id,p,v]);}
export async function saveUser(actor:Identity,payload:unknown,id?:string){const data=userSchema.parse(payload);const password=id?null:data.temporary_password??temporaryPassword();const passwordHash=password?await hashPassword(password):null;return transaction(async db=>{await lock(db);actor=await acting(db,actor);required(actor,'users',id?'edit':'create');const target=id??randomUUID();let old:Record<string,unknown>|null=null,oldRoles:string[]=[];let oldOverrides:Record<string,boolean>={};if(id){old=requireCurrentUser(await record(db,'users',id));oldRoles=await protectUser(db,actor,id);for(const r of (await db.query<{permission_id:string;allowed:boolean}>('SELECT * FROM user_permission_overrides WHERE user_id=$1 AND permission_id<>$2',[id,WINDYHUB_MANAGER])).rows)oldOverrides[r.permission_id]=r.allowed;}
 // This override is not editable by ordinary permission managers. Their forms
 // omit it, so preserve the stored value when editing unrelated fields.
 if(Object.hasOwn(data.overrides,WINDYHUB_MANAGER))throw new AppError(403,'Bu yetki panelden değiştirilemez.');
 const reportKeys=[WINDYHUB_VIEW,WINDYHUB_OFFICE];
 const moved=!!old&&((old.company_id??null)!==(data.company_id??null)||(old.location_id??null)!==(data.location_id??null));
 if(!canManageWindyHub(actor)){
  if(reportKeys.some(key=>Object.hasOwn(data.overrides,key))||(moved&&oldOverrides[WINDYHUB_OFFICE]))
   throw new AppError(403,'WindyHub erişimini veya bağlı ofisi düzenleme yetkiniz yok.');
  for(const key of reportKeys)if(Object.hasOwn(oldOverrides,key))data.overrides[key]=oldOverrides[key];
 }
 if(data.overrides[WINDYHUB_OFFICE]&&data.overrides[WINDYHUB_VIEW])
  throw new AppError(400,'Tek bir WindyHub erişim düzeyi seçin.');
 const scopeChanged=reportKeys.some(key=>oldOverrides[key]!==data.overrides[key])||(moved&&oldOverrides[WINDYHUB_OFFICE]);
 const roleChanged=JSON.stringify([...oldRoles].sort())!==JSON.stringify([...data.role_ids].sort());const overrideChanged=Object.keys({...oldOverrides,...data.overrides}).some(k=>oldOverrides[k]!==data.overrides[k]);
 if((id&&roleChanged)||(!id&&(data.role_ids.length!==1||data.role_ids[0]!=='EMPLOYEE')))required(actor,'roles','manage');
 if(overrideChanged)requirePermission(actor,'permissions.manage');
 if(id&&old?.status!==data.status)required(actor,'users','disable');
 if(id===actor.id&&(data.status!=='ACTIVE'||roleChanged||overrideChanged))throw new AppError(400,'Kendi hesabınızın durumunu veya yetkilerini bu ekrandan değiştiremezsiniz.');
 if(oldRoles.includes('SUPER_ADMIN')&&(!data.role_ids.includes('SUPER_ADMIN')||!['ACTIVE','ON_LEAVE'].includes(data.status))){const count=(await db.query<{n:string}>("SELECT count(*) n FROM users u JOIN user_roles ur ON ur.user_id=u.id WHERE ur.role_id='SUPER_ADMIN' AND u.status IN('ACTIVE','ON_LEAVE') AND u.archived_at IS NULL AND u.id<>$1",[id])).rows[0];if(Number(count.n)<1)throw new AppError(400,'Son aktif süper yönetici kaldırılamaz.');}
 if(roleChanged||overrideChanged)await validateGrants(db,actor,data.role_ids,data.overrides);await validateUserOrg(db,data,target);
 if(data.overrides[WINDYHUB_OFFICE]){
  const branch=(await db.query<{company:string;location:string}>(`
   SELECT c.name company,l.name location FROM companies c JOIN locations l ON l.company_id=c.id
   WHERE c.id=$1 AND l.id=$2 AND c.active AND l.active AND (to_jsonb(c)->>'archived_at') IS NULL AND (to_jsonb(l)->>'archived_at') IS NULL
  `,[data.company_id,data.location_id])).rows[0];
  if(!branch||!mappedOffice(branch.company,branch.location))
   throw new AppError(400,'Ofis yetkisi için geçerli bir WindyCar ofisi seçin.');
 }
 if(Object.hasOwn(data.overrides,WINDYHUB_OFFICE)&&!Object.hasOwn(oldOverrides,WINDYHUB_OFFICE))
  await db.query("INSERT INTO permissions(id,name,group_name) VALUES ($1,'WindyHub · Bağlı olduğu ofis','Uygulama erişimi') ON CONFLICT (id) DO NOTHING",[WINDYHUB_OFFICE]);
 const cols=['personnel_no','first_name','last_name','photo','email','phone','extension','company_id','location_id','department_id','unit_id','job_title_id','manager_user_id','start_date','employee_type_id','username','status','show_in_directory','birth_date','show_birthday'] as const;const vals=cols.map(k=>k==='show_in_directory'?data[k]??old?.[k]??true:k==='show_birthday'?data[k]??old?.[k]??false:k==='birth_date'?data[k]===undefined?old?.[k]??null:data[k]:data[k]??null);
 if(id)await db.query(`UPDATE users SET ${cols.map((c,i)=>c+'=$'+(i+1)).join(',')},updated_at=now(),archived_at=CASE WHEN $17='LEFT' THEN now() ELSE NULL END WHERE id=$21`,[...vals,id]);else{await db.query(`INSERT INTO users(${cols.join(',')},id) VALUES(${[...vals,target].map((_,i)=>'$'+(i+1)).join(',')})`,[...vals,target]);await db.query('INSERT INTO credentials(user_id,password_hash) VALUES($1,$2)',[target,passwordHash]);}
 if(data.expertise!==undefined)await db.query('UPDATE users SET expertise=$2 WHERE id=$1',[target,data.expertise]);
 if(!id||roleChanged||overrideChanged)await writeGrants(db,target,data.role_ids,data.overrides);if(id&&(roleChanged||overrideChanged||scopeChanged||old?.status!==data.status))await db.query('DELETE FROM sessions WHERE user_id=$1',[id]);const organization=Object.fromEntries(['company_id','location_id','department_id','unit_id','job_title_id','manager_user_id'].filter(k=>old&&old[k]!==vals[cols.indexOf(k as typeof cols[number])]).map(k=>[k,{old:old?.[k]??null,new:vals[cols.indexOf(k as typeof cols[number])]??null}]));await audit(db,actor.id,id?'user.updated':'user.created','user',target,Object.keys(organization).length?{organization}:undefined);if(roleChanged)await audit(db,actor.id,'role.changed','user',target);if(overrideChanged)await audit(db,actor.id,'permission.changed','user',target);
 if(scopeChanged){
  const access=data.overrides[WINDYHUB_OFFICE]?'office':data.overrides[WINDYHUB_VIEW]?'full':'none';
  await audit(db,actor.id,access==='none'?'windyhub.revoked':'windyhub.granted','user',target,{access});
 }
 if(id&&old?.status!==data.status)await audit(db,actor.id,data.status==='ACTIVE'?'user.activated':'user.disabled','user',target);return {id:target,...(password?{temporaryPassword:password}:{})};});}
export async function userAction(actor:Identity,id:string,action:string,payload:Record<string,unknown>){
 if(action==='delete'||action==='restore')return changeUserDeletion(actor,id,action,payload);
 if(action==='status'){const next=status.parse(payload.status);return transaction(async db=>{await lock(db);actor=await acting(db,actor);required(actor,'users','disable');if(id===actor.id)throw new AppError(400,'Kendi hesabınızı pasife alamazsınız.');requireCurrentUser(await record(db,'users',id));const roles=await protectUser(db,actor,id);if(roles.includes('SUPER_ADMIN')&&!['ACTIVE','ON_LEAVE'].includes(next)){const remaining=await db.query("SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id WHERE ur.role_id='SUPER_ADMIN' AND u.status IN('ACTIVE','ON_LEAVE') AND u.archived_at IS NULL AND u.id<>$1",[id]);if(!remaining.rows.length)throw new AppError(400,'Son aktif süper yönetici pasife alınamaz.');}await db.query("UPDATE users SET status=$1,updated_at=now(),archived_at=CASE WHEN $1='LEFT' THEN now() ELSE NULL END WHERE id=$2",[next,id]);await db.query('DELETE FROM sessions WHERE user_id=$1',[id]);await audit(db,actor.id,next==='ACTIVE'?'user.activated':'user.disabled','user',id);return {id};});}if(action==='reset-password'){const password=typeof payload.password==='string'&&payload.password?payload.password:temporaryPassword();const hashed=await hashPassword(password);return transaction(async db=>{await lock(db);actor=await acting(db,actor);required(actor,'users','reset_password');requireCurrentUser(await record(db,'users',id));await protectUser(db,actor,id);
 // Resetting a report reader's password would also give access to the reports.
 if(!canManageWindyHub(actor)&&(await db.query('SELECT 1 FROM user_permission_overrides WHERE user_id=$1 AND permission_id IN ($2,$3) AND allowed',[id,WINDYHUB_VIEW,WINDYHUB_OFFICE])).rows.length){
  throw new AppError(403,'Bu hesabın şifresini sıfırlama yetkiniz yok.');
 }
 await db.query('UPDATE credentials SET password_hash=$1,changed_at=now() WHERE user_id=$2',[hashed,id]);await db.query('UPDATE users SET must_change_password=true,updated_at=now() WHERE id=$1',[id]);await db.query('DELETE FROM sessions WHERE user_id=$1',[id]);await audit(db,actor.id,'password.reset','user',id);return {temporaryPassword:password};});}throw new AppError(404,'İşlem bulunamadı.');}
export async function saveOrg(actor:Identity,resource:string,payload:unknown,id?:string){const config=orgResources[resource];if(!config)throw new AppError(404,'Bölüm bulunamadı.');const data=orgSchema.parse(payload);return transaction(async db=>{await lock(db);actor=await acting(db,actor);required(actor,config.permission,id?'edit':'create');if(id){const old=await record(db,config.table,id);if(old.active!==data.active)required(actor,config.permission,'disable');
 if((resource==='locations'||resource==='companies')&&old.name!==data.name&&!canManageWindyHub(actor)){
  const field=resource==='locations'?'location_id':'company_id';
  if((await db.query('SELECT 1 FROM users u JOIN user_permission_overrides o ON o.user_id=u.id WHERE u.'+field+'=$1 AND o.permission_id=$2 AND o.allowed LIMIT 1',[id,WINDYHUB_OFFICE])).rows.length)
   throw new AppError(403,'WindyHub yetkisine bağlı organizasyonu yalnızca erişim yöneticisi değiştirebilir.');
 }
 if(resource!=='companies'&&old.company_id!==data.company_id)throw new AppError(400,'Mevcut kaydın şirketi değiştirilemez. Yeni kayıt oluşturun.');if(resource==='units'&&old.department_id!==data.department_id)throw new AppError(400,'Mevcut birimin departmanı değiştirilemez.');}
 const target=id??randomUUID();if(resource!=='companies'){if(!data.company_id)throw new AppError(400,'Şirket seçin.');await checkCompany(db,'companies',data.company_id,data.company_id);}if(resource==='units'&&!data.department_id)throw new AppError(400,'Departman seçin.');await checkCompany(db,'departments',data.department_id,data.company_id);
 if(resource==='departments'&&data.parent_id){await checkCompany(db,'departments',data.parent_id,data.company_id);const chain=(await db.query<{id:string}>('WITH RECURSIVE chain AS (SELECT id,parent_id FROM departments WHERE id=$1 UNION SELECT d.id,d.parent_id FROM departments d JOIN chain c ON d.id=c.parent_id) SELECT id FROM chain',[data.parent_id])).rows;if(chain.some(r=>r.id===target))throw new AppError(400,'Departman hiyerarşisi döngü oluşturamaz.');}if(data.manager_user_id){const manager=await record(db,'users',data.manager_user_id);if(manager.status!=='ACTIVE'||manager.archived_at)throw new AppError(400,'Aktif yönetici seçin.');}
 if(data.contact_user_id){const contact=await record(db,'users',data.contact_user_id);if(!['ACTIVE','ON_LEAVE'].includes(String(contact.status))||contact.archived_at)throw new AppError(400,'Aktif iletişim kişisi seçin.');}const cols=config.fields.filter(c=>resource!=='companies'||!['description','website','phone','address','contact_user_id'].includes(c)||data[c as keyof typeof data]!==undefined),values=cols.map(c=>{const value=data[c as keyof typeof data];return value??(c==='timezone'?'Europe/Istanbul':null);});if(id)await db.query(`UPDATE ${config.table} SET ${cols.map((c,i)=>c+'=$'+(i+1)).join(',')} WHERE id=$${cols.length+1}`,[...values,id]);else await db.query(`INSERT INTO ${config.table}(${cols.join(',')},id) VALUES(${[...values,target].map((_,i)=>'$'+(i+1)).join(',')})`,[...values,target]);await audit(db,actor.id,resource+(id?'.updated':'.created'),resource,target);return {id:target};});}
export async function saveRole(actor:Identity,payload:unknown,id?:string){const data=z.object({id:z.string().regex(/^[A-Z][A-Z0-9_]{2,63}$/),name:z.string().trim().min(1).max(80),active:z.boolean(),permissions:z.array(z.enum(rolePermissionIds as [string,...string[]])).max(rolePermissionIds.length)}).strict().parse(payload);return transaction(async db=>{await lock(db);actor=await acting(db,actor);required(actor,'roles','manage');if(data.id==='SUPER_ADMIN'||id==='SUPER_ADMIN')throw new AppError(403,'Süper yönetici rolü değiştirilemez.');if(id&&id!==data.id)throw new AppError(400,'Rol kodu değiştirilemez.');if(data.permissions.some(p=>!can(actor,p)))throw new AppError(403,'Sahip olmadığınız yetkiyi veremezsiniz.');if(id){await record(db,'roles',id);const old=(await db.query<{permission_id:string}>('SELECT permission_id FROM role_permissions WHERE role_id=$1',[id])).rows;if(old.some(p=>!can(actor,p.permission_id)))throw new AppError(403,'Bu rolü yönetemezsiniz.');await db.query('UPDATE roles SET name=$1,active=$2 WHERE id=$3',[data.name,data.active,id]);}else await db.query('INSERT INTO roles(id,name,active) VALUES($1,$2,$3)',[data.id,data.name,data.active]);await db.query('DELETE FROM role_permissions WHERE role_id=$1',[data.id]);for(const p of new Set(data.permissions))await db.query('INSERT INTO role_permissions VALUES($1,$2)',[data.id,p]);await db.query('DELETE FROM sessions WHERE user_id IN(SELECT user_id FROM user_roles WHERE role_id=$1)',[data.id]);await audit(db,actor.id,'role.changed','role',data.id);return {id:data.id};});}
export async function adminRead(actor:Identity,resource:string,url:URL,id?:string){const db=database();if(resource==='summary'){requirePermission(actor,'admin.view');const stats:Record<string,number>={};for(const [key,sql]of Object.entries({total:`SELECT count(*) n FROM users u WHERE NOT ${deletedUserSQL}`,active:"SELECT count(*) n FROM users WHERE status='ACTIVE'",inactive:`SELECT count(*) n FROM users u WHERE status IN('INACTIVE','LEFT') AND NOT ${deletedUserSQL}`,companies:'SELECT count(*) n FROM companies',locations:'SELECT count(*) n FROM locations',departments:'SELECT count(*) n FROM departments'}))stats[key]=Number((await db.query<{n:string}>(sql)).rows[0].n);return {stats};}
 if(resource==='options'){if(!can(actor,'admin.view')||!['users.view','users.create','users.edit','users.manage','organization.view',...Object.values(orgResources).flatMap(r=>[r.permission+'.view',r.permission+'.manage',r.permission+'.create',r.permission+'.edit'])].some(p=>can(actor,p)))throw new AppError(403,'Yetkiniz bulunmuyor.');// These fixed, independent lookup queries share one database round trip.
const lookups=Object.entries(orgResources).map(([key,cfg])=>[key,`SELECT id,name,active${key!=='companies'?',company_id':''}${['units','job-titles'].includes(key)?',department_id':''} FROM ${cfg.table} ORDER BY name`]);
lookups.push(['managers',"SELECT id,first_name || ' ' || last_name name FROM users WHERE status='ACTIVE' AND archived_at IS NULL ORDER BY first_name LIMIT 2000"],['employeeTypes','SELECT id,name FROM employee_types WHERE active=true ORDER BY name'],['roles','SELECT id,name,active FROM roles ORDER BY name'],['rolePermissions','SELECT * FROM role_permissions']);
const sql=lookups.map(([key,query])=>`COALESCE((SELECT json_agg(rows) FROM (${query}) rows),'[]'::json) AS "${key}"`).join(',');
return (await db.query(`SELECT ${sql}`)).rows[0];}
 if(resource==='users'){
  required(actor,'users','view');
  const deleted=url.searchParams.get('deleted')==='1';
  if(deleted)requireSuperAdmin(actor);
  if(id){
   const u=requireCurrentUser(await record(db,'users',id));
   await userActionsFor(db,actor,[u]);
   return {user:u,roles:await rolesFor(db,id),overrides:(await db.query('SELECT permission_id,allowed FROM user_permission_overrides WHERE user_id=$1 AND ($2::boolean OR permission_id NOT IN ($3,$5)) AND permission_id<>$4',[id,canManageWindyHub(actor),WINDYHUB_VIEW,WINDYHUB_MANAGER,WINDYHUB_OFFICE])).rows};}const values:unknown[]=[],where:string[]=[deleted?deletedUserSQL:'NOT '+deletedUserSQL];const q=url.searchParams.get('q')?.trim().slice(0,100);if(q){values.push('%'+q+'%');where.push(`(u.first_name ILIKE $${values.length} OR u.last_name ILIKE $${values.length} OR u.username ILIKE $${values.length} OR u.email ILIKE $${values.length} OR u.personnel_no ILIKE $${values.length})`);}for(const key of ['company_id','location_id','department_id','status']){const v=url.searchParams.get(key);if(v){values.push(v);where.push(`u.${key}=$${values.length}`);}}const role=url.searchParams.get('role');if(role){values.push(role);where.push(`EXISTS(SELECT 1 FROM user_roles ur WHERE ur.user_id=u.id AND ur.role_id=$${values.length})`);}const condition=where.length?' WHERE '+where.join(' AND '):'';const total=Number((await db.query<{n:string}>('SELECT count(*) n FROM users u'+condition,values)).rows[0].n);const page=Math.max(1,Math.min(100000,Number(url.searchParams.get('page'))||1)),size=20;const sort={name:'u.first_name',created:'u.created_at',personnel:'u.personnel_no',username:'u.username'}[url.searchParams.get('sort')??'name']??'u.first_name';values.push(size,(page-1)*size);const rows=(await db.query(`SELECT u.*,c.name company_name,l.name location_name,d.name department_name,j.name job_title_name,m.first_name || ' ' || m.last_name manager_name,(SELECT string_agg(role_id,', ' ORDER BY role_id) FROM user_roles WHERE user_id=u.id) roles FROM users u LEFT JOIN companies c ON c.id=u.company_id LEFT JOIN locations l ON l.id=u.location_id LEFT JOIN departments d ON d.id=u.department_id LEFT JOIN job_titles j ON j.id=u.job_title_id LEFT JOIN users m ON m.id=u.manager_user_id ${condition} ORDER BY ${sort} ${url.searchParams.get('dir')==='desc'?'DESC':'ASC'},u.id LIMIT $${values.length-1} OFFSET $${values.length}`,values)).rows;await userActionsFor(db,actor,rows,deleted);
  return {rows,total,page,size};
 }
 if(resource==='roles'){required(actor,'roles','view');return {rows:(await db.query('SELECT * FROM roles ORDER BY name')).rows,permissions:(await db.query('SELECT * FROM role_permissions')).rows};}
 const cfg=orgResources[resource];if(cfg){required(actor,cfg.permission,'view');return {rows:(await db.query(`SELECT * FROM ${cfg.table} ORDER BY name`)).rows};}throw new AppError(404,'Bölüm bulunamadı.');}
