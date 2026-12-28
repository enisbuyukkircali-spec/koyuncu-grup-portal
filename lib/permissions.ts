import {isOfficeKey} from './windyhub-offices';
import {academyPermissions,academyOwn,academyTeam} from './academy-shared';
import {organizationPermissions} from './organization-shared';
import {reportPermissions} from './report-shared';
import {fleetPermissions} from './fleet-shared';
import {peoplePermissions} from './people-shared';
import {surveyPermissions} from './survey-shared';
import {brandPermissions,ownBrandPermissions} from './brand-shared';
import {directoryPermissions,ownDirectoryPermissions} from './directory-shared';
import {meetingPermissions,ownMeetingPermissions} from './meeting-shared';
import {engagementPermissions} from './engagement-shared';
import {workflowPermissions,ownWorkflowPermissions} from './workflow-shared';
import {contentPermissions} from './content-shared';
import {inventoryPermissions} from './inventory-shared';
export const portalPermissions=[['home','Ana Sayfa'],['announcements','Duyurular'],['requests','Talepler'],['directory','İletişim Rehberi'],['assets','Zimmetlerim'],['documents','Dokümanlar'],['events','Etkinlikler'],['hr','İK İşlemleri'],['company','Şirket Bilgileri'],['feedback','Öneri & Bildirim'],['it','BT Destek'],['sustainability','Sürdürülebilirlik'],['communications','Kurumsal İletişim'],['help','Yardım & Destek']].map(([id,name])=>({id:`portal.${id}.view`,name,group:'Çalışan Portalı'}));
export const adminResources=[['users','Kullanıcılar'],['companies','Şirketler'],['locations','Lokasyonlar'],['departments','Departmanlar'],['units','Birimler'],['jobtitles','Ünvanlar'],['roles','Roller']];
// WindyHub can only be granted to an individual account, never to a role.
export const WINDYHUB_VIEW='windyhub.view';
export const FINANCE_VIEW='finance.payment_request.view';
// Derived at request time from the existing individual WindyHub grant.
// Never add this to the editable role or user permission catalog.
export const OPERATIONS_TRACKING_VIEW='operations.vehicle_tracking.view';
// Personal, mutually exclusive with the full reader. Never a role checkbox.
export const WINDYHUB_OFFICE='windyhub.office';
// Deliberately absent from the editable permission catalog. Only the offline
// setup command can designate this manager, using a verified portal account.
export const WINDYHUB_MANAGER='windyhub.manage';
export const permissionCatalog=[
 {id:FINANCE_VIEW,name:'Finans · Ödeme Talebi',group:'Finans'},
 {id:WINDYHUB_VIEW,name:'WindyHub raporları',group:'Uygulama erişimi'},
 ...academyPermissions.map(id=>({id,name:id,group:'Koyuncu Akademi'})),...organizationPermissions.map(id=>({id,name:id,group:'Organizasyon ve Kişisel Özet'})),...reportPermissions.map(id=>({id,name:id,group:'Yönetim Raporları'})),...fleetPermissions.map(id=>({id,name:id,group:'Filo'})),...peoplePermissions.map(id=>({id,name:id,group:'Çalışan Süreçleri'})),...surveyPermissions.map(id=>({id,name:id,group:'Anket Merkezi'})),...brandPermissions.map(id=>({id,name:id,group:'Kurumsal İletişim'})),...directoryPermissions.map(id=>({id,name:id,group:'Rehber ve Görünürlük'})),...meetingPermissions.map(id=>({id,name:id,group:'Ajanda ve Toplantı'})),...engagementPermissions.map(id=>({id,name:id,group:'Öneri ve Bildirim'})),...workflowPermissions.map(id=>({id,name:id,group:'Talep ve İzin'})),...portalPermissions,...contentPermissions,...inventoryPermissions.map(id=>({id,name:({'inventory.view':'Envanter · Görüntüle','inventory.create':'Envanter · Oluştur','inventory.edit':'Envanter · Düzenle','inventory.manage':'Envanter · Durum Yönet','inventory_categories.view':'Kategoriler · Görüntüle','inventory_categories.manage':'Kategoriler · Yönet','assignments.view':'Zimmet · Görüntüle','assignments.create':'Zimmet · Oluştur','assignments.return':'Zimmet · İade Al','assignments.manage':'Zimmet · Not Düzenle'} as Record<string,string>)[id],group:'Yönetim'})),{id:'admin.view',name:'Admin Paneli',group:'Yönetim'}, {id:'organization.view',name:'Organizasyon Yönetimi',group:'Yönetim'}, ...adminResources.flatMap(([id,name])=>['view','create','edit','disable','manage'].map(action=>({id:`${id}.${action}`,name:`${name} · ${{view:'Görüntüle',create:'Oluştur',edit:'Düzenle',disable:'Pasife al',manage:'Yönet'}[action]}`,group:'Yönetim'}))),{id:'users.reset_password',name:'Kullanıcı şifresi sıfırlama',group:'Yönetim'},{id:'permissions.manage',name:'Özel yetkileri yönet',group:'Yönetim'},{id:'settings.view',name:'Sistem Ayarları',group:'Yönetim'}];
export const allPermissionIds=permissionCatalog.map(p=>p.id);
export const rolePermissionIds=allPermissionIds.filter(id=>id!==WINDYHUB_VIEW);
const employee=[FINANCE_VIEW,...academyOwn,'organization.view_portal','deadlines.view','my_area.view','training.view_own','people_tasks.view_own','people_tasks.update_own','surveys.view_own',...ownBrandPermissions,...ownDirectoryPermissions,...ownMeetingPermissions,...engagementPermissions.filter(p=>p!=='suggestions.manage'),...portalPermissions.map(p=>p.id),...ownWorkflowPermissions];
export const initialRoles:Record<string,{name:string;permissions:string[]}>= {
 SUPER_ADMIN:{name:'Süper Yönetici',permissions:rolePermissionIds},
 ADMIN:{name:'Yönetici',permissions:rolePermissionIds},
 HR_ADMIN:{name:'İK Yöneticisi',permissions:[...academyPermissions,'organization.history','reports.view_management','reports.view_hr','reports.view_training','reports.view_surveys','reports.export',...peoplePermissions,'surveys.manage','surveys.results','absence.view_leave_type',...employee,...workflowPermissions.filter(p=>/^(leave|leave_types|leave_balances|approvals)\./.test(p)),'admin.view','organization.view',...allPermissionIds.filter(p=>/^(users|companies|locations|departments|units|jobtitles)\./.test(p))]},
 IT_ADMIN:{name:'BT Yöneticisi',permissions:['reports.view_management','reports.view_inventory','reports.view_service_desk','reports.export',...employee,...workflowPermissions.filter(p=>p.startsWith('requests.')||p.startsWith('request_types.')),...inventoryPermissions,'admin.view','users.view','users.create','users.edit','users.disable','users.reset_password']},
 CONTENT_ADMIN:{name:'İçerik Yöneticisi',permissions:['surveys.manage','surveys.results',...brandPermissions,'suggestions.manage',...employee,'admin.view',...contentPermissions.map(p=>p.id)]},MANAGER:{name:'Birim Yöneticisi',permissions:[...academyTeam,...employee,'approvals.view','approvals.approve']},EMPLOYEE:{name:'Çalışan',permissions:employee}
};
export type Identity={financeBlocked?:boolean;windyHubOffice?:string|null;id:string;first_name:string;last_name:string;username:string;email:string;photo:string|null;must_change_password:boolean;roles:string[];permissions:string[]};
export function canViewWindyHub(actor:Identity){
 if(actor.must_change_password||!actor.roles.length)return false;
 const full=actor.permissions.includes(WINDYHUB_VIEW);
 if(!officeOnly(actor))return full;
 return !full&&actor.permissions.includes(WINDYHUB_OFFICE)&&isOfficeKey(actor.windyHubOffice);
}
export function officeOnly(actor:Identity){
 return actor.permissions.includes(WINDYHUB_OFFICE)||actor.windyHubOffice!==undefined;
}
export function canManageWindyHub(actor:Identity){
 return canViewWindyHub(actor)&&!officeOnly(actor)&&actor.roles.includes('SUPER_ADMIN')&&actor.permissions.includes(WINDYHUB_MANAGER);
}
export function can(actor:Identity,permission:string){
 if(permission===OPERATIONS_TRACKING_VIEW)return canViewWindyHub(actor);
 if(permission===FINANCE_VIEW&& (actor.financeBlocked||!actor.roles.length))return false;
 if(permission===WINDYHUB_MANAGER)return canManageWindyHub(actor);
 if(permission.startsWith('windyhub.'))return permission===WINDYHUB_VIEW&&canViewWindyHub(actor);
 return actor.roles.includes('SUPER_ADMIN')||actor.permissions.includes(permission);
}
export function canAction(actor:Identity,resource:string,action:string){return can(actor,`${resource}.${action}`)||can(actor,`${resource}.manage`);}

