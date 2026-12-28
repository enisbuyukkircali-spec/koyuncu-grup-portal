import test from 'node:test';
import assert from 'node:assert/strict';
import {portalMenu,portalMenuPaths} from '../lib/portal-menu';
import {editorLabel,managementChoices,otherContentChoices,portalChoicesFor,retainedOverrides} from '../lib/permission-editor';
import {WINDYHUB_MANAGER,WINDYHUB_VIEW,FINANCE_VIEW,OPERATIONS_TRACKING_VIEW,WINDYHUB_OFFICE,initialRoles,rolePermissionIds,can,type Identity} from '../lib/permissions';

const manager:Identity={
  id:'owner',first_name:'Test',last_name:'Manager',username:'owner',email:'owner@example.test',photo:null,
  must_change_password:false,roles:['SUPER_ADMIN'],permissions:[WINDYHUB_MANAGER,WINDYHUB_VIEW]
};

test('employee permissions follow the portal menu with a separate home permission',()=>{
  const entries=portalChoicesFor(manager,true);
  assert.deepEqual(entries.map(p=>p.name),[
    'Ana Sayfa','Duyurular','Haberler','Zimmetlerim','Koyuncu Akademi','Anketler','WindyHub','Finans','Ajandam','Kurumsal İletişim','Ayarlar'
  ]);
  assert.deepEqual(entries.slice(1),portalMenu.filter(p=>p.id!==OPERATIONS_TRACKING_VIEW));
  const ids=[...entries,...managementChoices,...otherContentChoices].map(p=>p.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.equal(entries[0].id,'portal.home.view');
  assert.equal(editorLabel('admin.view'),'Ayarlar');
  assert.equal(editorLabel('portal.communications.view'),'Haberler');
  assert.equal(editorLabel('corporate_communications.view'),'Kurumsal İletişim');
  for(const key of ['requests','directory','documents','events','hr','company','feedback','it','sustainability','help']){
    assert.ok(!ids.includes('portal.'+key+'.view'));
  }
  assert.ok(managementChoices.some(p=>p.id==='users.manage'));
  assert.ok(otherContentChoices.some(p=>p.id==='documents.view'));
  assert.ok(otherContentChoices.some(p=>p.id==='events.publish'));
  assert.ok(!managementChoices.some(p=>/^(documents|events)\./.test(p.id)));
});

test('WindyHub can only be assigned individually by an authorized manager',()=>{
  assert.ok(portalChoicesFor(manager,true).some(p=>p.id===WINDYHUB_VIEW));
  for(const actor of [manager,{...manager,permissions:[]},{...manager,permissions:[WINDYHUB_VIEW]},{...manager,must_change_password:true}]){
    assert.ok(!portalChoicesFor(actor,false).some(p=>p.id===WINDYHUB_VIEW));
    if(actor!==manager)assert.ok(!portalChoicesFor(actor,true).some(p=>p.id===WINDYHUB_VIEW));
  }
  assert.ok(!rolePermissionIds.includes(WINDYHUB_VIEW));
  for(const p of portalChoicesFor(manager,false))assert.ok(rolePermissionIds.includes(p.id));
  const newsOnly={...manager,roles:['EMPLOYEE'],permissions:['portal.communications.view']};
  assert.deepEqual(portalMenu.filter(p=>can(newsOnly,p.id)).map(p=>p.name),['Haberler']);
});

test('role changes preserve undisplayed grants, explicit denials and individual report access',()=>{
  const keep={'portal.directory.view':true,'portal.documents.view':false,'my_area.view':false,[WINDYHUB_VIEW]:true};
  assert.deepEqual(retainedOverrides({...keep,'portal.announcements.view':true,'calendar.view_own':false,'admin.view':true}),keep);
  assert.deepEqual(retainedOverrides({[WINDYHUB_VIEW]:false}),{[WINDYHUB_VIEW]:false});
  assert.deepEqual(retainedOverrides({}),{});
});


test('finance payment request is a dedicated, assignable and restricted portal permission',()=>{
  assert.equal(portalMenuPaths.Finans,'/finance/payment-request');
  assert.equal(editorLabel(FINANCE_VIEW),'Finans');
  assert.ok(initialRoles.ADMIN.permissions.includes(FINANCE_VIEW));
  assert.ok(initialRoles.EMPLOYEE.permissions.includes(FINANCE_VIEW));
  const employee={...manager,roles:['EMPLOYEE'],permissions:[]};
  assert.equal(can(employee,FINANCE_VIEW),false);
  assert.equal(can({...employee,permissions:[FINANCE_VIEW],financeBlocked:true},FINANCE_VIEW),false);
  assert.equal(can({...employee,permissions:[FINANCE_VIEW]},FINANCE_VIEW),true);
  assert.equal(can(manager,FINANCE_VIEW),true);
});


test('vehicle tracking access is derived from the active individual WindyHub grant only',()=>{
 const base={...manager,roles:['EMPLOYEE'],permissions:[]};
 assert.equal(portalMenuPaths.Operasyon,'/operations/vehicle-tracking');
 assert.equal(can(base,OPERATIONS_TRACKING_VIEW),false);
 assert.equal(can({...base,roles:['SUPER_ADMIN']},OPERATIONS_TRACKING_VIEW),false);
 assert.equal(can({...base,permissions:[OPERATIONS_TRACKING_VIEW]},OPERATIONS_TRACKING_VIEW),false);
 assert.equal(can({...base,permissions:[WINDYHUB_VIEW]},OPERATIONS_TRACKING_VIEW),true);
 assert.equal(can({...base,permissions:[WINDYHUB_OFFICE],windyHubOffice:'SAW'},OPERATIONS_TRACKING_VIEW),true);
 assert.equal(can({...base,permissions:[WINDYHUB_OFFICE],windyHubOffice:'invalid'},OPERATIONS_TRACKING_VIEW),false);
 assert.equal(can({...base,permissions:[WINDYHUB_VIEW],must_change_password:true},OPERATIONS_TRACKING_VIEW),false);
 assert.equal(can({...base,permissions:[WINDYHUB_OFFICE,WINDYHUB_VIEW],windyHubOffice:'SAW'},OPERATIONS_TRACKING_VIEW),false);
 assert.equal(editorLabel(OPERATIONS_TRACKING_VIEW),undefined);
 assert.ok(!rolePermissionIds.includes(OPERATIONS_TRACKING_VIEW));
 assert.ok(!portalChoicesFor(manager,true).some(p=>p.id===OPERATIONS_TRACKING_VIEW));
});
