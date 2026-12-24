'use client';
import WorkflowNav from './WorkflowNav';
import {useEffect,useState,useRef} from 'react';
import {RotateCcw,Trash2} from 'lucide-react';
import UserDeletion,{type UserChange} from './UserDeletion';
import Link from 'next/link';
import Image from 'next/image';
import {Identity,can,canAction,initialRoles,WINDYHUB_OFFICE,WINDYHUB_VIEW} from '@/lib/permissions';
import {mappedOffice} from '@/lib/windyhub-offices';
import {editorLabel,managementChoices,otherContentChoices,portalChoicesFor,retainedOverrides,type PermissionChoice} from '@/lib/permission-editor';
import ProfileMenu from './ProfileMenu';
import InventoryNav from './InventoryNav';
import ContentNav from './ContentNav';
type Row=Record<string,any>;
const accessLabels={none:'Erişim yok',office:'Bağlı olduğu ofis yetkisi',full:'Tam yetki'};
function reportAccess(overrides:Record<string,boolean>):keyof typeof accessLabels{
 if(overrides[WINDYHUB_OFFICE]===true&&overrides[WINDYHUB_VIEW]===true)return 'none';
 if(overrides[WINDYHUB_OFFICE]===true)return 'office';
 return overrides[WINDYHUB_VIEW]===true?'full':'none';
}
function activeOffice(user:Row,options:Row):string|null{
 const company=options.companies?.find((c:Row)=>c.id===user.company_id&&c.active===true&&!c.archived_at);
 if(!company)return null;
 const location=options.locations?.find((l:Row)=>l.id===user.location_id&&l.company_id===company.id&&l.active===true&&!l.archived_at);
 return location&&mappedOffice(company.name,location.name)?location.name:null;
}
const sectionNames:Record<string,string>={overview:'Yönetim Özeti',users:'Kullanıcılar',companies:'Şirketler',locations:'Lokasyonlar',departments:'Departmanlar',units:'Birimler','job-titles':'Ünvanlar',roles:'Roller & Yetkiler',settings:'Sistem Ayarları'};
const permissionResource=(s:string)=>s==='job-titles'?'jobtitles':s;
const statusLabels:Record<string,string>={ACTIVE:'Aktif',INACTIVE:'Pasif',ON_LEAVE:'İzinli',LEFT:'Ayrıldı'};
async function api(path:string,method='GET',body?:unknown){const r=await fetch('/api/admin/'+path,{method,cache:'no-store',...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const result=await r.json();if(!r.ok){if(r.status===401)window.location.assign('/login');throw Error(result.error??'İşlem tamamlanamadı.');}return result;}
function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="a-field"><span>{label}</span>{children}</label>}
function format(value:unknown){if(!value)return '—';const s=String(value);return /^\d{4}-\d{2}-\d{2}T/.test(s)?new Date(s).toLocaleString('tr-TR'):s;}
const userEmpty:Row={expertise:'',show_in_directory:true,show_birthday:false,birth_date:null,personnel_no:'',first_name:'',last_name:'',email:'',username:'',phone:'',extension:'',photo:null,company_id:null,location_id:null,department_id:null,unit_id:null,job_title_id:null,manager_user_id:null,start_date:null,employee_type_id:'FULL_TIME',status:'ACTIVE',role_ids:['EMPLOYEE'],overrides:{}};
export default function AdminPanel({actor,section,path,initialData}:{actor:Identity;section:string;path:string[];initialData?:Row}){
 const[data,setData]=useState<Row>(initialData??{}),[options,setOptions]=useState<Row>({}),[form,setForm]=useState<Row>({...userEmpty}),[error,setError]=useState(''),[notice,setNotice]=useState(''),[secret,setSecret]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(initialData===undefined),[editor,setEditor]=useState<Row|null>(null),[filters,setFilters]=useState<Row>({q:'',page:1,sort:'name',dir:'asc'}),[managerQuery,setManagerQuery]=useState('');
 const initialConsumed=useRef(false);
 const loadSequence=useRef(0);const[optionsLoading,setOptionsLoading]=useState(true);
 const userId=section==='users'&&path[1]&&path[1]!=='new'?path[1]:undefined;const isNew=section==='users'&&path[1]==='new',isEdit=section==='users'&&path[2]==='edit';const userForm=isNew||isEdit;
 const [pendingUser,setPendingUser]=useState<UserChange|null>(null);
 const userList=section==='users'&&!userId&&!isNew;
 const superAdmin=actor.roles.includes('SUPER_ADMIN');
 const deleted=userList&&superAdmin&&filters.deleted==='1';
 const permit=(action:string,s=section)=>canAction(actor,permissionResource(s),action);
 const load=async()=>{const sequence=++loadSequence.current;const current=()=>sequence===loadSequence.current;const useInitial=initialData!==undefined&&!initialConsumed.current;initialConsumed.current=true;setError('');setLoading(!useInitial);try{
 if(section==='overview'){const result=await api('summary');if(current())setData(result);return;}if(section==='settings')return;
 setOptionsLoading(section!=='roles');setOptions({});
 const optionsTask=(section==='roles'?Promise.resolve({}):api('options')).then(opts=>{if(current())setOptions(opts);}).catch(e=>{if(current())setError((e as Error).message);}).finally(()=>{if(current())setOptionsLoading(false);});
 const query=new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''&&v!==null).map(([k,v])=>[k,String(v)]));
 if(deleted)query.delete('status');
 else query.delete('deleted');
 const result=useInitial?initialData:isNew?null:await api(section==='users'&&userId?'users/'+userId:section+'?'+query);
 if(userForm||userId)await optionsTask;
 if(!current())return;
 if(userList&&result){
   const lastPage=Math.max(1,Math.ceil(result.total/(result.size||20)));
   if(filters.page>lastPage){
     setFilters(previous=>({...previous,page:lastPage}));
     return;
   }
 }
 if(section==='users'&&userId&&result){setData(result);setForm({...userEmpty,...result.user,start_date:result.user.start_date?.slice(0,10)??null,birth_date:result.user.birth_date?.slice(0,10)??null,role_ids:result.roles,overrides:Object.fromEntries(result.overrides.map((p:Row)=>[p.permission_id,p.allowed]))});}else if(isNew){setForm({...userEmpty});}else if(result){setData(result);}
 }catch(e){if(current())setError((e as Error).message);}finally{if(current()){setLoading(false);}}};
 useEffect(()=>{const timeout=setTimeout(()=>void load(),filters.q?250:0);return()=>clearTimeout(timeout);},[section,path.join('/'),JSON.stringify(filters)]); // Each server request independently verifies permissions.
 async function action(fn:()=>Promise<Row>,after?:()=>void){setBusy(true);setError('');setNotice('');try{const result=await fn();if(result.temporaryPassword)setSecret(result.temporaryPassword);setNotice('İşlem başarıyla tamamlandı.');after?.();return result;}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 function toggleDeleted(){
   initialConsumed.current=true;
   loadSequence.current++;
   setData({});setLoading(true);setError('');setNotice('');
   setFilters(previous=>({...previous,page:1,deleted:deleted?'':'1'}));
 }
 function accountAction(user:Row){
   if(!superAdmin||!user?.id||user.id===actor.id)return null;
   if(deleted?user.can_restore!==true:user.can_delete!==true)return null;
   const Icon=deleted?RotateCcw:Trash2;
   const label=deleted?'Geri Yükle':'Kullanıcıyı Sil';
   const name=user.first_name+' '+user.last_name;
   return <button type="button" disabled={busy||loading} aria-haspopup="dialog"
     className={'a-button account-action '+(deleted?'account-restore':'account-delete')}
     aria-label={label+' · '+name+' ('+user.username+')'}
     onClick={()=>setPendingUser({id:user.id,username:user.username,name,operation:deleted?'restore':'delete'})}>
     <Icon size={15} aria-hidden="true"/>{label}
   </button>;
 }
 async function changeUser(){
   if(!pendingUser)return;
   const {id,operation,username,name}=pendingUser;
   await api('users/'+encodeURIComponent(id)+'/'+operation,'POST',{confirmUsername:username});
   if(userId){window.location.replace('/admin/users');return;}
   setPendingUser(null);
   setNotice(operation==='delete'?name+' silindi. Hesabı “Silinen Kullanıcılar” listesinden geri yükleyebilirsiniz.':
     name+' geri yüklendi. Hesap otomatik olarak etkinleştirilmedi.');
   setData({});
   void load();
 }
 const set=(key:string,value:unknown)=>setForm(prev=>({...prev,[key]:value,...(key==='company_id'?{location_id:null,department_id:null,unit_id:null,job_title_id:null}:{}),...(key==='department_id'?{unit_id:null,job_title_id:null}:{})}));
 const input=(key:string,label:string,type='text',required=false)=> <Field key={key} label={label}><input type={type} value={form[key]??''} required={required} maxLength={type==='password'?128:254} onChange={e=>set(key,e.target.value||null)}/></Field>;
 const select=(key:string,label:string,rows:Row[],required=false,disabled=false)=> <Field key={key} label={label}><select disabled={disabled} value={form[key]??''} required={required} onChange={e=>set(key,e.target.value||null)}><option value="">Seçin</option>{rows.map(r=><option disabled={r.active===false&&r.id!==form[key]} key={r.id} value={r.id}>{r.name}{r.active===false?' (Pasif)':''}</option>)}</select></Field>;
 const filtered=(key:string)=>((options[key]??[]) as Row[]).filter(r=>(!r.company_id||r.company_id===form.company_id)&&(!r.department_id||r.department_id===form.department_id));
 const upload=(key:string,label:string)=> <Field label={label}><input aria-label={label} type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>200000){setError('PNG/JPEG/WebP formatında en fazla 200 KB görsel seçin.');return;}const reader=new FileReader();reader.onload=()=>set(key,reader.result);reader.readAsDataURL(file);}}/>{form[key]&&<div className="a-photo-preview"><img src={form[key]} alt={label}/><button type="button" className="a-link" onClick={()=>set(key,null)}>Kaldır</button></div>}<small>PNG, JPEG veya WebP · En fazla 200 KB</small></Field>;
 const independentOverrides=retainedOverrides(form.overrides??{});
 const otherOverrides=(data.overrides??[]).filter((p:Row)=>p.permission_id!==WINDYHUB_VIEW&&p.permission_id!==WINDYHUB_OFFICE);
 const shownOverrides=otherOverrides.filter((p:Row)=>editorLabel(p.permission_id));
 const hiddenCount=otherOverrides.length-shownOverrides.length;
 const office=activeOffice(userForm?form:data.user??{},options);
 function reportDetail(){
   if(!portalChoicesFor(actor,true).some(p=>p.id===WINDYHUB_VIEW))return null;
   const mode=reportAccess(Object.fromEntries((data.overrides??[]).map((p:Row)=>[p.permission_id,p.allowed])));
   return <div><dt>WindyHub Erişimi</dt><dd>{accessLabels[mode]}
     {mode==='office'&&<><br/>{optionsLoading?'Ofis yükleniyor…':office?office+' · Gidişat Tablosu ve NPS Skoru':'Bağlı aktif ofis bulunamadığı için erişim kapalı.'}</>}
   </dd></div>;
 }
 function reportSelector(selected:Record<string,boolean>,disabled:boolean){
   const own=userId===actor.id;
   const locked=own||disabled||busy||optionsLoading;
   function changeMode(value:string){
     if(locked||(value==='office'&&!office))return;
     const overrides={...selected};
     delete overrides[WINDYHUB_VIEW];
     delete overrides[WINDYHUB_OFFICE];
     if(value==='full')overrides[WINDYHUB_VIEW]=true;
     if(value==='office')overrides[WINDYHUB_OFFICE]=true;
     set('overrides',overrides);
   }
   return <div key={WINDYHUB_VIEW} className="a-field" style={{marginBottom:16,lineHeight:1.5}}>
     <label htmlFor="windyhub-access"><strong>WindyHub Erişimi</strong></label>
     <select id="windyhub-access" disabled={locked} value={reportAccess(selected)} aria-describedby="windyhub-scope"
       onChange={e=>changeMode(e.target.value)}>
       <option value="none">{accessLabels.none}</option>
       <option value="office" disabled={!office}>{accessLabels.office}</option>
       <option value="full">{accessLabels.full}</option>
     </select>
     <div id="windyhub-scope" aria-live="polite">
       {reportAccess(selected)==='full'?'Tam yetki tüm ofisleri ve tüm raporları açar.':
         office?<><strong>{office}</strong><br/>Ofis yetkisi yalnızca bu ofisin Gidişat Tablosu ve NPS Skoru raporlarını açar.</>:
         'Ofis yetkisi için Organizasyon bölümünden aktif bir WindyCar ofisi seçin.'}
     </div>
     <small>{own?'Kendi erişiminiz değiştirilemez.':'Yetki değişikliği kullanıcının açık oturumlarını kapatır.'}</small>
   </div>;
 }
 const roleDefaults=(roles:string[])=>{const found=(options.rolePermissions??[]) as Row[];return new Set(found.length?found.filter(p=>roles.includes(p.role_id)).map(p=>p.permission_id):roles.flatMap(r=>initialRoles[r]?.permissions??[]));};
 function permissionGrid(selected:Record<string,boolean>,defaults:Set<string>,change:(key:string,value:boolean)=>void,disabled=false){
   function checkbox({id,name}:PermissionChoice){
     if(id===WINDYHUB_VIEW)return reportSelector(selected,disabled);
     const locked=disabled||!can(actor,id);
     return <label key={id} className="permission-check">
       <input type="checkbox" disabled={locked}
         checked={selected[id]??defaults.has(id)}
         onChange={e=>change(id,e.target.checked)}/>
       <span>{name}
         {id==='admin.view'&&<small>Yönetim paneline erişim</small>}
         {Object.hasOwn(selected,id)&&<small>Özel izin</small>}
       </span>
     </label>;
   }
   return <div className="permission-grid">
     <fieldset><legend>Çalışan Portalı</legend>{portalChoicesFor(actor,userForm).map(checkbox)}</fieldset>
     <fieldset><legend>Yönetim</legend>
       {managementChoices.map(checkbox)}
       <details className="other-content-rights">
         <summary>Diğer içerik yönetimi yetkileri</summary>
         <div>{otherContentChoices.map(checkbox)}</div>
       </details>
     </fieldset>
   </div>;
 }
 const selectFilter=(key:string,label:string,rows:Row[])=><select disabled={optionsLoading} aria-label={label} value={filters[key]??''} onChange={e=>setFilters({...filters,[key]:e.target.value,page:1})}><option value="">{label}</option>{rows.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select>;
 return <div className="admin-shell"><aside className="admin-nav"><Link className="admin-brand" href="/admin"><Image src="/brand/koyuncu-grup.png" alt="Koyuncu Grup" width={145} height={51}/></Link><small>YÖNETİM PANELİ</small>{Object.entries(sectionNames).filter(([key])=>key==='overview'||permit('view',key)).map(([key,name])=><Link className={key===section?'current':''} key={key} href={key==='overview'?'/admin':'/admin/'+key}>{name}</Link>)}<InventoryNav actor={actor}/><ContentNav actor={actor}/><WorkflowNav actor={actor}/><Link className="back-portal" href="/">← Çalışan Portalı</Link></aside><div className="admin-main"><header className="admin-header"><span><Link href="/" className="settings-home">Koyuncu Grup</Link> <b>/ Yönetim</b></span><ProfileMenu actor={actor}/></header><main className="admin-content"><div className="admin-heading"><div><span className="eyebrow">YÖNETİM</span><h1>{deleted?'Silinen Kullanıcılar':section==='users'&&isNew?'Yeni Kullanıcı':isEdit?'Kullanıcı Düzenle':userId?'Kullanıcı Detayı':sectionNames[section]}</h1></div>
 {userList&&(superAdmin||permit('create'))&&<div className="a-actions">
   {superAdmin&&<button className="a-button" type="button" onClick={toggleDeleted}>
     {deleted?'← Kullanıcılara Dön':'Silinen Kullanıcılar'}
   </button>}
   {!deleted&&permit('create')&&<Link className="a-primary" href="/admin/users/new">+ Yeni Kullanıcı</Link>}
 </div>}
 {isEdit&&data.user&&accountAction(data.user)}
 {!['users','overview','settings'].includes(section)&&permit('create')&&<button disabled={optionsLoading} className="a-primary" onClick={()=>{const value=section==='roles'?{id:'',name:'',active:true,permissions:[]}:{name:'',code:'',active:true,company_id:null,timezone:'Europe/Istanbul',country:'Türkiye'};setEditor(value);setForm(value);}}>+ Yeni {section==='roles'?'Rol':'Kayıt'}</button>}</div>
 {error&&<div role="alert" className="form-error">{error}</div>}{notice&&<div role="status" className="form-success">{notice}</div>}{secret&&<section className="a-secret"><strong>Geçici şifre — yalnızca şimdi gösterilir</strong><code>{secret}</code><p>Şifreyi kullanıcıya güvenli şekilde iletin. İlk girişte değiştirmesi zorunludur.</p><button className="a-button" onClick={()=>setSecret('')}>Kapat</button></section>}
 {loading?<p className="a-loading">Yükleniyor…</p>:<>
 {section==='overview'&&<><div className="admin-stat-grid">{[['total','Toplam Kullanıcı'],['active','Aktif Kullanıcı'],['inactive','Pasif / Ayrılan'],['companies','Şirket Sayısı'],['locations','Lokasyon Sayısı'],['departments','Departman Sayısı']].map(([k,t])=><section className="admin-stat" key={k}><span>{t}</span><strong>{data.stats?.[k]??'—'}</strong></section>)}</div><section className="a-card"><h2>Yönetim alanı</h2><p>Kullanıcı hesaplarını, organizasyon yapısını ve erişim yetkilerini yönetim menüsünden yönetin.</p></section></>}
 {section==='settings'&&<section className="a-card"><h2>Güvenlik Ayarları</h2><dl className="detail-grid"><dt>Şifre politikası</dt><dd>Minimum 6 karakter; PASSWORD_MIN_LENGTH ile artırılabilir.</dd><dt>Standart oturum</dt><dd>8 saat</dd><dt>Beni Hatırla</dt><dd>30 gün</dd><dt>İlk giriş</dt><dd>Zorunlu şifre değiştirme</dd><dt>Şifre sıfırlama</dt><dd>Yetkili yönetici tarafından geçici şifre</dd><dt>Oturum iptali</dt><dd>Durum, rol, özel yetki veya şifre değişikliğinde</dd></dl></section>}
 {userList&&<>
 <div className="a-filters"><input aria-label="Kullanıcılarda ara" placeholder="Ad, kullanıcı adı, e-posta veya personel no..." value={filters.q} onChange={e=>setFilters({...filters,q:e.target.value,page:1})}/>{selectFilter('company_id','Tüm Şirketler',options.companies??[])}{selectFilter('location_id','Tüm Lokasyonlar',options.locations??[])}{selectFilter('department_id','Tüm Departmanlar',options.departments??[])}{selectFilter('role','Tüm Roller',options.roles??[])}{!deleted&&selectFilter('status','Tüm Durumlar',Object.entries(statusLabels).map(([id,name])=>({id,name})))}{selectFilter('sort','Sıralama',[{id:'name',name:'Ad Soyad'},{id:'created',name:'Kayıt Tarihi'},{id:'personnel',name:'Personel No'},{id:'username',name:'Kullanıcı Adı'}])}<button className="a-button" onClick={()=>setFilters({...filters,dir:filters.dir==='asc'?'desc':'asc'})}>{filters.dir==='asc'?'Artan ↑':'Azalan ↓'}</button></div>
 <div className="a-table-wrap">
   <table className="a-table">
     <thead><tr>{['Ad Soyad','Personel No','Kullanıcı Adı','E-posta','Şirket','Lokasyon','Departman','Ünvan','Bağlı Yönetici','Rol','Durum'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
     <tbody>{data.rows?.map((u:Row)=><tr key={u.id}>
       <td><div className="user-name-actions">
         {deleted?<strong>{u.first_name} {u.last_name}</strong>:<Link href={'/admin/users/'+u.id}>{u.first_name} {u.last_name}</Link>}
         {accountAction(u)}
       </div></td>
       <td>{u.personnel_no}</td><td>{u.username}</td><td>{u.email}</td>
       <td>{u.company_name??'—'}</td><td>{u.location_name??'—'}</td><td>{u.department_name??'—'}</td>
       <td>{u.job_title_name??'—'}</td><td>{u.manager_name??'—'}</td><td>{u.roles}</td>
       <td>{deleted?<span className="a-status">Silindi</span>:<span className={'a-status '+u.status}>{statusLabels[u.status]}</span>}</td>
     </tr>)}</tbody>
   </table>
   {!data.rows?.length&&<p className="a-empty">{deleted?'Silinen kullanıcı bulunamadı.':'Kayıt bulunamadı.'}</p>}
 </div>
 <div className="a-pagination">
   <span>{data.total??0} kayıt · Sayfa {data.page??1}</span>
   <button className="a-button" disabled={filters.page<=1} onClick={()=>setFilters({...filters,page:filters.page-1})}>Önceki</button>
   <button className="a-button" disabled={filters.page*(data.size||20)>=(data.total??0)} onClick={()=>setFilters({...filters,page:filters.page+1})}>Sonraki</button>
 </div></>}
 {section==='users'&&userId&&!isEdit&&data.user&&<><section className="a-card"><div className="user-detail-heading">{data.user.photo?<img src={data.user.photo} alt="Profil"/>:<span className="avatar-initials">{data.user.first_name[0]}{data.user.last_name[0]}</span>}<div><h2>{data.user.first_name} {data.user.last_name}</h2><p>{data.user.email}</p><span className={'a-status '+data.user.status}>{statusLabels[data.user.status]}</span></div></div><div className="a-actions">{permit('edit')&&<Link className="a-primary" href={'/admin/users/'+userId+'/edit'}>Düzenle</Link>}{permit('disable')&&userId!==actor.id&&<button disabled={busy} className="a-button" onClick={()=>void action(()=>api('users/'+userId+'/status','POST',{status:data.user.status==='ACTIVE'?'INACTIVE':'ACTIVE'}),()=>void load())}>{data.user.status==='ACTIVE'?'Pasife Al':'Aktifleştir'}</button>}{permit('reset_password')&&<button className="a-button" disabled={busy} onClick={()=>{setEditor({reset:true,password:''});}}>Şifreyi Sıfırla</button>}{can(actor,'permissions.manage')&&permit('edit')&&<Link className="a-button" href={'/admin/users/'+userId+'/edit#yetkiler'}>Yetkileri Düzenle</Link>}{accountAction(data.user)}</div><dl className="detail-grid">{[['personnel_no','Personel No'],['username','Kullanıcı Adı'],['phone','Telefon'],['extension','Dahili'],['start_date','İşe Giriş Tarihi'],['last_login','Son Giriş'],['created_at','Hesap Oluşturma Tarihi']].map(([k,label])=><div key={k}><dt>{label}</dt><dd>{format(data.user[k])}</dd></div>)}{[['company_id','Şirket','companies'],['location_id','Lokasyon','locations'],['department_id','Departman','departments'],['unit_id','Birim','units'],['job_title_id','Ünvan','job-titles'],['manager_user_id','Bağlı Yönetici','managers'],['employee_type_id','Çalışan Tipi','employeeTypes']].map(([k,label,group])=><div key={k}><dt>{label}</dt><dd>{options[group]?.find((r:Row)=>r.id===data.user[k])?.name??'—'}</dd></div>)}<div><dt>Rol</dt><dd>{data.roles?.join(', ')}</dd></div>{reportDetail()}<div><dt>Şifre değişikliği</dt><dd>{data.user.must_change_password?'Zorunlu':'Tamamlandı'}</dd></div></dl><h3>Özel Yetkiler</h3>{shownOverrides.length>0&&<ul className="override-list">{shownOverrides.map((p:Row)=><li key={p.permission_id}>{editorLabel(p.permission_id)} · {p.allowed?'İzin verildi':'Engellendi'}</li>)}</ul>}
 {hiddenCount>0&&<p className="field-note">Bu liste dışında {hiddenCount} özel yetki kaydı korunuyor.</p>}
 {!data.overrides?.length&&<p>Rolün varsayılan yetkileri kullanılıyor.</p>}</section></>}
 {userId&&can(actor,'organization.history')&&<Link className="a-button" href={'/admin/organization-history/'+userId}>Organizasyon Geçmişi</Link>}{userForm&&<form className="a-form" onSubmit={async e=>{e.preventDefault();const payload=Object.fromEntries(Object.keys(userEmpty).concat('temporary_password').filter(k=>form[k]!==undefined).map(k=>[k,form[k]]));const result=await action(()=>api('users'+(userId?'/'+userId:''),userId?'PATCH':'POST',payload));if(result&&!result.temporaryPassword)window.location.assign('/admin/users/'+result.id);}}><section className="a-card"><h2>Kişisel Bilgiler</h2><div className="form-grid">{input('personnel_no','Personel No','text',true)}{input('first_name','Ad','text',true)}{input('last_name','Soyad','text',true)}{upload('photo','Profil Fotoğrafı')}{input('birth_date','Doğum Tarihi','date')}<label className="a-check"><input type="checkbox" checked={!!form.show_in_directory} onChange={e=>set('show_in_directory',e.target.checked)}/>İletişim Rehberinde Göster</label><label className="a-check"><input type="checkbox" checked={!!form.show_birthday} onChange={e=>set('show_birthday',e.target.checked)}/>Doğum gününü portalda göster</label></div></section><section className="a-card"><h2>İletişim</h2><div className="form-grid">{input('email','Kurumsal E-posta','email',true)}{input('phone','Telefon','tel')}{input('extension','Dahili')}{input('expertise','Sorumluluk Alanları / Uzmanlıklar')}</div></section><section className="a-card"><h2>Organizasyon</h2><div className="form-grid">{select('company_id','Şirket',options.companies??[])}{select('location_id','Lokasyon',filtered('locations'))}{select('department_id','Departman',filtered('departments'))}{select('unit_id','Birim',filtered('units'))}{select('job_title_id','Ünvan',filtered('job-titles'))}<Field label="Yönetici Ara"><input placeholder="Ad soyad ile ara..." value={managerQuery} onChange={e=>setManagerQuery(e.target.value)}/></Field>{select('manager_user_id','Bağlı Olduğu Yönetici',(options.managers??[]).filter((m:Row)=>m.id!==userId&&(m.id===form.manager_user_id||m.name.toLocaleLowerCase('tr').includes(managerQuery.toLocaleLowerCase('tr')))))}{input('start_date','İşe Giriş Tarihi','date')}{select('employee_type_id','Çalışan Tipi',options.employeeTypes??[])}</div></section><section className="a-card"><h2>Hesap</h2><div className="form-grid">{input('username','Kullanıcı Adı','text',true)}{isNew&&<>{input('temporary_password','Geçici Şifre (boş bırakırsanız oluşturulur)','password')}<p className="field-note">En az 6 karakter. İlk girişte değiştirilmesi zorunludur.</p></>}{select('status','Hesap Durumu',Object.entries(statusLabels).map(([id,name])=>({id,name})),true,!isNew&&!permit('disable'))}</div></section><section id="yetkiler" className="a-card"><h2>Rol & Yetkiler</h2><Field label="Rol"><select disabled={!canAction(actor,'roles','manage')} value={form.role_ids?.[0]??'EMPLOYEE'} onChange={e=>setForm({...form,role_ids:[e.target.value],overrides:independentOverrides})}>{options.roles?.filter((r:Row)=>r.id!=='SUPER_ADMIN'||actor.roles.includes('SUPER_ADMIN')).map((r:Row)=><option key={r.id} value={r.id}>{r.name}</option>)}</select></Field><h3>Bu kullanıcı hangi bölümleri görebilir?</h3><p>İşaretli alanlar rol varsayılanlarını ve kullanıcıya özel izinleri birlikte gösterir.</p>{permissionGrid(form.overrides??{},roleDefaults(form.role_ids??[]),(key,value)=>setForm({...form,overrides:{...form.overrides,[key]:value}}),!can(actor,'permissions.manage'))}{can(actor,'permissions.manage')&&<button type="button" className="a-link" onClick={()=>set('overrides',independentOverrides)}>Rol varsayılanlarına dön</button>}
 {hiddenCount>0&&<p className="field-note">Bu liste dışındaki {hiddenCount} özel izin veya engelleme korunur.</p>}
 </section><div className="a-actions"><button disabled={busy} className="a-primary" type="submit">{busy?'Kaydediliyor…':'Kaydet'}</button><Link className="a-button" href="/admin/users">Listeye Dön</Link></div></form>}
 {!['users','overview','settings'].includes(section)&&<div className="a-table-wrap"><table className="a-table"><thead><tr><th>{section==='roles'?'Rol Kodu':'Kod'}</th><th>Ad</th><th>Şirket</th><th>Durum</th><th>İşlem</th></tr></thead><tbody>{data.rows?.map((r:Row)=><tr key={r.id}><td>{r.code??r.id}</td><td>{r.name}</td><td>{options.companies?.find((c:Row)=>c.id===r.company_id)?.name??'—'}</td><td><span className={'a-status '+(r.active?'ACTIVE':'INACTIVE')}>{r.active?'Aktif':'Pasif'}</span></td><td>{permit('edit')&&r.id!=='SUPER_ADMIN'&&<button className="a-link" onClick={()=>{const value={...r,permissions:data.permissions?.filter((p:Row)=>p.role_id===r.id).map((p:Row)=>p.permission_id)??[]};setForm(value);setEditor(r);}}>Düzenle</button>}</td></tr>)}</tbody></table>{!data.rows?.length&&<p className="a-empty">Henüz kayıt bulunmuyor.</p>}</div>}
 </>}
 {pendingUser&&<UserDeletion target={pendingUser} editing={isEdit} onCancel={()=>setPendingUser(null)} onConfirm={changeUser}/>}
 {editor&&<div className="admin-modal-backdrop"><section role="dialog" aria-modal="true" aria-label={editor.reset?'Şifre Sıfırla':'Kayıt Düzenle'} className="admin-modal"><button className="a-close" onClick={()=>setEditor(null)} aria-label="Kapat">×</button><h2>{editor.reset?'Şifreyi Sıfırla':editor.id?'Kaydı Düzenle':'Yeni Kayıt'}</h2>{error&&<div className="form-error" role="alert">{error}</div>}<form onSubmit={async e=>{e.preventDefault();if(editor.reset){await action(()=>api('users/'+userId+'/reset-password','POST',{password:editor.password}),()=>{setEditor(null);void load();});return;}const fields=section==='roles'?['id','name','active','permissions']:['name','code','active','company_id','department_id','parent_id','manager_user_id','logo','address','city','district','country','latitude','longitude','timezone','phone','description','website','contact_user_id'];const payload=Object.fromEntries(fields.filter(k=>form[k]!==undefined).map(k=>[k,form[k]]));await action(()=>api(section+(editor.id?'/'+editor.id:''),editor.id?'PATCH':'POST',payload),()=>{setEditor(null);void load();});}}>{editor.reset?<><p>Yeni geçici şifre belirleyin veya otomatik oluşturmak için boş bırakın. Kullanıcının açık oturumları kapatılacaktır.</p><Field label="Yeni Geçici Şifre"><input type="password" minLength={6} maxLength={128} value={editor.password} onChange={e=>setEditor({...editor,password:e.target.value})}/></Field></>:section==='roles'?<>{input('id','Rol Kodu','text',true)}{input('name','Rol Adı','text',true)}<Field label="Durum"><select value={form.active?'1':'0'} onChange={e=>set('active',e.target.value==='1')}><option value="1">Aktif</option><option value="0">Pasif</option></select></Field>{permissionGrid({},new Set(form.permissions??[]),(key,value)=>set('permissions',value?[...(form.permissions??[]),key]:(form.permissions??[]).filter((p:string)=>p!==key)))}</>:<div className="form-grid">{input('name','Ad','text',true)}{input('code','Kod','text',true)}{section!=='companies'&&select('company_id','Şirket',options.companies??[],true,!!editor.id)}{['units','job-titles'].includes(section)&&select('department_id','Departman',filtered('departments'),section==='units',section==='units'&&!!editor.id)}{section==='departments'&&select('parent_id','Üst Departman',filtered('departments').filter(r=>r.id!==editor.id))}{['departments','units'].includes(section)&&select('manager_user_id',section==='departments'?'Departman Yöneticisi':'Birim Yöneticisi',options.managers??[])}{section==='companies'&&<>{upload('logo','Şirket Logosu')}{input('description','Kısa Açıklama')}{input('website','Web Sitesi','url')}{input('phone','Telefon / Santral','tel')}{input('address','Adres')}{select('contact_user_id','İletişim Kişisi',options.managers??[])}</>}{section==='locations'&&<>{input('address','Adres')}{input('city','İl')}{input('district','İlçe')}{input('country','Ülke')}{['latitude','longitude'].map(k=><Field key={k} label={k==='latitude'?'Latitude / Enlem':'Longitude / Boylam'}><input type="number" step="any" min={k==='latitude'?-90:-180} max={k==='latitude'?90:180} value={form[k]??''} onChange={e=>set(k,e.target.value===''?null:Number(e.target.value))}/></Field>)}{input('timezone','Saat Dilimi','text',true)}{input('phone','Telefon','tel')}</>}<Field label="Durum"><select disabled={!!editor.id&&!permit('disable')} value={form.active?'1':'0'} onChange={e=>set('active',e.target.value==='1')}><option value="1">Aktif</option><option value="0">Pasif</option></select></Field></div>}<div className="a-actions"><button className="a-primary" disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className="a-button" onClick={()=>setEditor(null)}>Vazgeç</button></div></form></section></div>}
 </main></div></div>
}
