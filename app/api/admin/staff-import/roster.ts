import type {DB} from '@/lib/db';
import {randomUUID} from 'node:crypto';
import {foldText} from '@/lib/directory-shared';
import {AppError,digest} from '@/lib/security';

type Staff={
  username:string;first:string;last:string;manager:string|null;existing:boolean;
  role:'SUPER_ADMIN'|'EMPLOYEE'|'HR_ADMIN';hash?:string;renewal?:string;
  company:string;department:string;location:string;title:string;
};
type Table='companies'|'locations'|'departments'|'job_titles';
type Org={kind:Table;id:string;name:string;active:boolean;company_id:string|null;department_id:string|null;code:string};
type Account={
  id:string;username:string;name:string;email:string;personnel_no:string;active:boolean;
  roles:string[];pending:boolean;hub:boolean;owner:boolean;unit_id:string|null;directory:boolean
};
const fold=(s:string)=>foldText(s.trim().replace(/\s+/g,' ')).normalize('NFKD').replace(/\p{M}/gu,'');
function ensure(valid:unknown,message:string):asserts valid{
  if(!valid)throw new AppError(409,message);
}
const tables:Table[]=['companies','departments','locations','job_titles'];
const dbOrg=tables.map(t=>"SELECT '"+t+"' AS kind,id,name,code,(active AND archived_at IS NULL) AS active,"+
  (t==='companies'?'NULL::uuid':'company_id')+" AS company_id,"+
  (t==='job_titles'?'department_id':'NULL::uuid')+" AS department_id FROM "+t).join(' UNION ALL ');
const accounts=`SELECT id,username,first_name||' '||last_name AS name,email,personnel_no,
  (status='ACTIVE' AND archived_at IS NULL) AS active,show_in_directory AS directory,unit_id,
  must_change_password AS pending, ARRAY(SELECT role_id FROM user_roles ur WHERE ur.user_id=u.id) AS roles,
  EXISTS(SELECT FROM user_permission_overrides o WHERE o.user_id=u.id AND o.allowed
   AND o.permission_id='windyhub.view') AS hub,
  EXISTS(SELECT FROM user_permission_overrides o WHERE o.user_id=u.id AND o.allowed
   AND o.permission_id='windyhub.manage') AS owner FROM users u`;
const incoming=`WITH src AS (SELECT * FROM jsonb_to_recordset($1::jsonb) AS s(
  id uuid, username text, first_name text, last_name text, email text, personnel_no text,
  company_id uuid, department_id uuid, location_id uuid, job_title_id uuid, manager_user_id uuid,
  role_id text, existing boolean, promote boolean, renew boolean, password_hash text)) `;
export async function importRoster(db:DB,actor:string,staff:Staff[],apply:boolean,renew:boolean,batch:string){
  const completed=(await db.query("SELECT 1 FROM audit_logs WHERE entity_type='staff_import' AND entity_id=$1 AND action='staff.imported'",[batch])).rows.length;
  const legacy=staff.filter(s=>s.existing),fresh=staff.filter(s=>!s.existing);
  const admins=staff.filter(s=>s.role==='SUPER_ADMIN');
  ensure(staff.length===147&&legacy.length===3&&admins.length===4&&
    new Set(staff.map(s=>s.username)).size===147&&
    new Set(fresh.map(s=>s.hash)).size===144&&
    fresh.every(s=>s.hash && /^(?:scrypt\$131072\$8\$1\$)[a-f0-9]{32}\$[a-f0-9]{128}$/.test(s.hash)),
    'Dosya kapsamı hatalı.');
  const users=(await db.query<Account>(accounts)).rows;
  const byLogin=new Map(users.map(u=>[u.username,u]));
  if(completed){
    const matches=staff.map(s=>byLogin.get(s.username));
    return {canApply:false,pendingAdmins:0,summary:['Bu aktarım daha önce tamamlandı.',
      matches.filter(u=>u?.active&&u.directory).length+' aktif kişi rehberde.',
      matches.filter(u=>u?.roles.includes('SUPER_ADMIN')).length+' süper yönetici.',
      matches.filter(u=>u?.hub).length+' WindyHub erişimi.']};
  }
  const rolePermissions=(await db.query<{id:string;perms:string[]}>(`SELECT id,
    ARRAY(SELECT permission_id FROM role_permissions WHERE role_id=r.id) AS perms
    FROM roles r WHERE active AND id IN ('EMPLOYEE','SUPER_ADMIN','HR_ADMIN')`)).rows;
  const employee=rolePermissions.find(r=>r.id==='EMPLOYEE')?.perms??[];
  ensure(rolePermissions.length===3&&employee.includes('directory.view')&&employee.includes('portal.directory.view')
    &&employee.includes('portal.home.view')&&!employee.includes('admin.view')&&
    !employee.some(p=>/^(users|roles|permissions|settings|windyhub)\./.test(p)),
    'Çalışan rolü veya rehber erişimi kontrol edilmeli.');
  for(const s of legacy){
    const u=byLogin.get(s.username);
    ensure(u&&u.active&&!u.owner&&u.hub===(s.role==='SUPER_ADMIN')&&u.id!==actor&&fold(u.name)===fold(s.first+' '+s.last)&&
      u.roles.length===1&&u.roles[0]===(s.role==='SUPER_ADMIN'?'EMPLOYEE':'HR_ADMIN'),
      'Mevcut bir hesabın kimliği, durumu veya rolü değişti.');
  }
  const org=(await db.query<Org>(dbOrg)).rows,add:Org[]=[];
  function resolve(kind:Table,name:string,company_id:string|null=null,dept:string|null=null){
    const group=org.filter(o=>o.kind===kind&&o.company_id===company_id);
    let matches=group.filter(o=>fold(o.name)===fold(name)&&(!o.department_id||o.department_id===dept));
    if(!matches.length&&kind==='locations'&&fold(name)==='windycar genel merkez')
      matches=group.filter(o=>fold(o.name)==='windycar genel merkez maltepe');
    if(matches.length){
      ensure(matches.length===1&&matches[0].active,'Pasif veya mükerrer organizasyon kaydı var. '+name);
      return matches[0].id;
    }
    const code='KP-'+digest(kind+company_id+fold(name)).slice(0,12).toUpperCase();
    ensure(!group.some(o=>o.code===code),'Organizasyon kodu çakışıyor.');
    const item:Org={kind,id:randomUUID(),company_id,name,code,department_id:null,active:true};
    org.push(item);add.push(item);
    return item.id;
  }
  const ids=new Map<string,string>();
  for(const s of staff){
    if(!s.existing)ensure(!byLogin.has(s.username)&&!users.some(u=>
      fold(u.name)===fold(s.first+' '+s.last)||u.personnel_no==='PORT-'+s.username.toUpperCase()||
      u.email===s.username+'@personel.invalid'),'Yeni kayıt için kullanıcı adı, kişi veya sicil çakışması var. '+s.username);
    ids.set(s.username,s.existing?byLogin.get(s.username)!.id:randomUUID());
  }
  ids.set('ebuyukkircali',actor);
  const records=staff.map(s=>{
    const current=byLogin.get(s.username);
    const company_id=resolve('companies',s.company);
    const department_id=resolve('departments',s.department,company_id);
    const location_id=resolve('locations',s.location,company_id);
    const job_title_id=resolve('job_titles',s.title,company_id,department_id);
    const manager_user_id=s.manager?ids.get(s.manager):null;
    ensure(!s.manager||manager_user_id&&manager_user_id!==ids.get(s.username),'Yönetici eşleşmedi.');
    const promote=s.existing&&s.role==='SUPER_ADMIN';
    const reset=!!(renew&&promote&&current?.pending);
    if(reset)ensure(s.renewal,'Geçici şifre hazırlanmamış.');
    return {id:ids.get(s.username)!,username:s.username,first_name:s.first,last_name:s.last,
      email:current?.email??s.username+'@personel.invalid',personnel_no:current?.personnel_no??'PORT-'+s.username.toUpperCase(),
      company_id,department_id,location_id,job_title_id,manager_user_id,existing:s.existing,
      role_id:s.role,promote,renew:reset,password_hash:reset?s.renewal:s.hash};
  });
  const pending=records.filter(r=>r.promote&&byLogin.get(r.username)?.pending);
  const existingIds=legacy.map(s=>ids.get(s.username));
  ensure(!(await db.query(incoming+`SELECT 1 FROM src s JOIN users u ON u.id=s.id JOIN units t ON t.id=u.unit_id
    WHERE t.company_id<>s.company_id OR t.department_id<>s.department_id`,[JSON.stringify(records)])).rows.length,
    'Mevcut bir birim yeni şirket veya departmanla uyuşmuyor.');
  const summary=['147 kişi · 141 WindyCar ve 6 Hunko Otomotiv',
    '144 yeni hesap · Kişiye özel geçici şifre ve ilk girişte zorunlu değişiklik',
    '3 mevcut hesap · Şirket, departman, lokasyon, ünvan, yönetici ve rehber görünürlüğü eşleştirilecek.',
    'Süper Yönetici olacak hesaplar — '+admins.map(s=>s.first+' '+s.last+(s.existing?' (mevcut)':' (yeni)')).join(', '),
    'Mevcut İK yöneticisinin yetkileri ve şifresi korunacak. Mevcut iki WindyHub izni korunacak. Yeni erişim verilmeyecek.',
    ...tables.map((t,i)=>add.filter(o=>o.kind===t).length+' yeni '+['şirket','departman','lokasyon','ünvan'][i]),
    ...pending.map(r=>r.first_name+' '+r.last_name+' hâlâ geçici şifre aşamasında.')];
  if(!apply)return {summary,pendingAdmins:pending.length,canApply:true};

  for(const table of tables){
    const additions=add.filter(o=>o.kind===table);
    if(!additions.length)continue;
    const cols='id,name,code'+(table==='companies'?'':',company_id');
    await db.query(`INSERT INTO ${table}(${cols}) SELECT ${cols} FROM
      jsonb_to_recordset($1::jsonb) AS added(id uuid,name text,code text,company_id uuid)`,[JSON.stringify(additions)]);
  }
  const payload=[JSON.stringify(records)];
  await db.query(incoming+`INSERT INTO users(id,username,personnel_no,first_name,last_name,email,
      company_id,department_id,location_id,job_title_id,manager_user_id,must_change_password,show_in_directory,status)
    SELECT id,username,personnel_no,first_name,last_name,email,company_id,department_id,location_id,job_title_id,
      manager_user_id,true,true,'ACTIVE' FROM src WHERE NOT existing`,payload);
  await db.query(incoming+`INSERT INTO credentials(user_id,password_hash)
    SELECT id,password_hash FROM src WHERE NOT existing`,payload);
  await db.query(incoming+`INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id,details)
    SELECT gen_random_uuid(),$2::uuid,CASE WHEN s.existing THEN 'user.updated' ELSE 'user.created' END,'user',s.id::text,
      jsonb_build_object('source','staff_import','previous',CASE WHEN s.existing THEN
        jsonb_build_object('company_id',u.company_id,'department_id',u.department_id,'location_id',u.location_id,
          'job_title_id',u.job_title_id,'manager_user_id',u.manager_user_id,'show_in_directory',u.show_in_directory) END)
      FROM src s JOIN users u ON u.id=s.id`,[...payload,actor]);
  await db.query(incoming+`UPDATE users u SET company_id=s.company_id,department_id=s.department_id,
    location_id=s.location_id,job_title_id=s.job_title_id,manager_user_id=s.manager_user_id,show_in_directory=true,
    updated_at=now() FROM src s WHERE u.id=s.id AND s.existing`,payload);
  if(renew&&pending.length){
    await db.query(incoming+`UPDATE credentials c SET password_hash=s.password_hash,changed_at=now()
      FROM src s WHERE s.renew AND c.user_id=s.id`,payload);
    await db.query(incoming+`INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id)
        SELECT gen_random_uuid(),$2::uuid,'password.reset','user',id::text FROM src WHERE renew`,[...payload,actor]);
  }
  await db.query(incoming+`DELETE FROM user_roles ur USING src s
    WHERE s.promote AND ur.user_id=s.id AND ur.role_id='EMPLOYEE'`,payload);
  await db.query(incoming+`INSERT INTO user_roles(user_id,role_id) SELECT id,role_id FROM src
    WHERE NOT existing OR promote`,payload);
  await db.query(incoming+`INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id,details)
     SELECT gen_random_uuid(),$2::uuid,'role.assigned','user',id::text,jsonb_build_object('role',role_id)
       FROM src WHERE NOT existing OR promote`,[...payload,actor]);
  await db.query('DELETE FROM sessions WHERE user_id=ANY($1::uuid[])',[records.filter(r=>r.promote).map(r=>r.id)]);
  const check=(await db.query(incoming+`SELECT s.id FROM src s JOIN users u ON u.id=s.id
      JOIN credentials c ON c.user_id=s.id JOIN user_roles ur ON ur.user_id=s.id AND ur.role_id=s.role_id
      WHERE u.username=s.username AND u.archived_at IS NULL AND u.status='ACTIVE' AND u.show_in_directory
      AND u.company_id=s.company_id AND u.department_id=s.department_id AND u.location_id=s.location_id
      AND u.job_title_id=s.job_title_id AND u.manager_user_id IS NOT DISTINCT FROM s.manager_user_id
      AND ((s.existing AND NOT s.renew) OR (u.must_change_password AND c.password_hash=s.password_hash))
      AND NOT EXISTS(SELECT 1 FROM user_permission_overrides o WHERE o.user_id=u.id AND o.allowed
        AND o.permission_id='windyhub.manage')
      AND EXISTS(SELECT 1 FROM user_permission_overrides o WHERE o.user_id=u.id AND o.allowed
        AND o.permission_id='windyhub.view') = s.promote`,payload)).rows;
  ensure(check.length===staff.length,'Aktarım doğrulanamadı. Değişiklikler geri alındı.');
  await db.query(`INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id)
    VALUES(gen_random_uuid(),$1,'staff.imported','staff_import',$2)`,[actor,batch]);
  return {canApply:false,pendingAdmins:0,summary:[
    '147 kişi rehberde doğrulandı. 144 yeni kullanıcı ve '+existingIds.length+' mevcut hesap.',
    '4 Süper Yönetici, 1 mevcut İK yöneticisi ve 142 çalışan. Mevcut iki WindyHub izni korundu. Yeni erişim verilmedi.',
    'İlk şifre değişikliği zorunlu olan yeni hesap sayısı 144.',
    ...records.filter(r=>r.renew).map(r=>r.username+' geçici şifresi yenilendi.')]};
}
