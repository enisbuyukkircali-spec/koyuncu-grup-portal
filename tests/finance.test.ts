import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {pg_trgm} from '@electric-sql/pglite/contrib/pg_trgm';
import {injectTestDB} from '../lib/db';
import {seed} from '../lib/seed';
import {identityFor} from '../lib/auth-core';
import {can,FINANCE_VIEW} from '../lib/permissions';
import {emptyForm,excludedFinanceTitle} from '../lib/finance-shared';
import * as f from '../lib/finance';
test('finance: scoped requests, two-step approval, notifications, files and excluded roles',async()=>{
 Object.assign(process.env,{NODE_ENV:'test'});
 const pg=new PGlite({extensions:{pg_trgm}});
 const db={query:async(sql:string,args?:unknown[])=>pg.query<any>(sql,args)};
 injectTestDB(db);
 try{
 for(const name of ['001_phase2.sql','003_content.sql','005_workflows.sql','006_engagement.sql','008_directory.sql','009_brand_center.sql','010_notification_v2.sql','011_ticket_v2.sql'])await pg.exec(await readFile('db/'+name,'utf8'));
 await seed(db);
 async function user(username:string,first:string,last:string,role='EMPLOYEE'){const id=randomUUID();await db.query('INSERT INTO users(id,personnel_no,first_name,last_name,email,username,must_change_password) VALUES($1,$2,$3,$4,$5,$6,false)',[id,id,first,last,username+'@example.test',username]);await db.query('INSERT INTO user_roles(user_id,role_id) VALUES($1,$2)',[id,role]);return id;}
 const ids=await Promise.all([user('lozgovenc','Levent','Özgövenç','SUPER_ADMIN'),user('ekayabas','Eyüp','Kayabaş'),user('ebuyukkircali','Enis','Büyükkırcalı','SUPER_ADMIN'),user('sbayram','Şahin','Bayram','SUPER_ADMIN'),user('requester','Test','Requester'),user('outsider','Test','Outsider','SUPER_ADMIN')]);
 const migration=await readFile('db/018_finance.sql','utf8');await pg.exec(migration);await pg.exec(migration);const single=await readFile('db/019_finance_direct.sql','utf8');await pg.exec(single);await pg.exec(single);
 const [levent,eyup,enis,sahin,owner,outsider]=await Promise.all(ids.map(async id=>(await identityFor(db,id))!));
 assert.equal((await f.financeConfig(owner)).firstApprovers.length,3);
 assert.equal((await f.financeConfig(owner)).finalApprover?.id,sahin.id);
 assert.equal((await f.financeConfig(enis)).firstApprovers.length,2);
 for(const actor of [eyup,levent]){const c=await f.financeConfig(actor);assert.equal(c.directFinal,true);assert.equal(c.canCreate,true);assert.equal(c.firstApprovers.length,0);}
 assert.equal((await f.financeConfig(sahin)).canCreate,false);
 await assert.rejects(()=>f.financeList(sahin,'mine'),{status:403});
 await assert.rejects(()=>f.addParty(sahin,{name:'Test'}),{status:403});
 assert.equal(can({...owner,financeBlocked:true},FINANCE_VIEW),false);
 assert.equal(can({...outsider,financeBlocked:true},FINANCE_VIEW),false);
 assert.ok(excludedFinanceTitle('Araç Teslimat Görevlisi',null));assert.ok(excludedFinanceTitle('Satış Danışmanı',null));assert.ok(!excludedFinanceTitle('Satış Müdürü',null));
 const company=randomUUID(),title=randomUUID();await db.query('INSERT INTO companies(id,name,code) VALUES($1,$2,$3)',[company,'Test Company','TEST']);await db.query('INSERT INTO job_titles(id,name,code,company_id) VALUES($1,$2,$3,$4)',[title,'Satış Danışmanı','KP-5682B50B0DD1',company]);await db.query('UPDATE users SET job_title_id=$2 WHERE id=$1',[outsider.id,title]);const blocked=(await identityFor(db,outsider.id))!;assert.equal(blocked.financeBlocked,true);assert.equal(can(blocked,FINANCE_VIEW),false);await assert.rejects(()=>f.financeConfig(blocked),{status:403});await db.query('UPDATE users SET job_title_id=NULL WHERE id=$1',[outsider.id]);
 const party=await f.addParty(owner,{name:'Örnek Şirket'});assert.equal((await f.addParty(eyup,{name:'ORNEK SIRKET'})).id,party.id);assert.equal((await f.searchParties(owner,'ör')).length,1);
 const id=randomUUID(),form={...emptyForm,paymentDate:'2027-01-15',category:'Hizmet Alımı',subject:'Test',requestAmount:'1234.50',method:'Banka Havalesi / EFT',paymentType:'Fatura Ödemesi',budget:'Evet',contract:'Hayır',received:'Evet',recurring:'Hayır'};
 await f.saveFinanceDraft(owner,{id,partyId:party.id,firstId:levent.id,form});
 assert.equal((await f.financeList(owner,'mine')).total,1);
 await assert.rejects(()=>f.financeDetail(levent,id),{status:404});await assert.rejects(()=>f.financeDetail(outsider,id),{status:404});await assert.rejects(()=>f.financeList({...owner,financeBlocked:true},'mine'),{status:403});
 const file=await f.addFinanceFile(owner,id,{name:'test.pdf',mime:'application/pdf',data:Buffer.from('%PDF-1.4 test').toString('base64')});await assert.rejects(()=>f.financeFile(outsider,id,file.id),{status:404});
 await f.submitFinance(owner,id);await f.submitFinance(owner,id);assert.equal((await f.financeDetail(levent,id)).canDecide,true);assert.equal((await f.financeList(levent,'approvals')).total,1);await assert.rejects(()=>f.financeDetail(sahin,id),{status:404});await assert.rejects(()=>f.financeDetail(eyup,id),{status:404});await assert.rejects(()=>f.decideFinance(sahin,id,{decision:'APPROVED',reason:''}),{status:404});
 assert.equal((await db.query('SELECT recipient_id FROM workflow_notifications WHERE entity_id=$1',[id])).rows.length,1);
 await f.decideFinance(levent,id,{decision:'APPROVED',reason:''});assert.equal((await f.financeDetail(sahin,id)).canDecide,true);assert.equal((await f.financeList(sahin,'approvals')).total,1);assert.equal((await f.financeFile(sahin,id,file.id)).name,'test.pdf');
 await f.decideFinance(sahin,id,{decision:'APPROVED',reason:''});assert.equal((await f.financeDetail(owner,id)).status,'APPROVED');assert.equal((await f.financeList(levent,'approvals')).total,1);assert.equal((await f.financeList(outsider,'approvals')).total,0);
 await assert.rejects(()=>f.saveFinanceDraft(owner,{id,partyId:party.id,firstId:levent.id,form}),{status:409});
 const second=randomUUID();await f.saveFinanceDraft(owner,{id:second,partyId:party.id,firstId:eyup.id,form});await f.submitFinance(owner,second);await f.decideFinance(eyup,second,{decision:'REJECTED',reason:'Test'});assert.equal((await f.financeDetail(owner,second)).status,'REJECTED');await assert.rejects(()=>f.financeDetail(sahin,second),{status:404});
 await assert.rejects(()=>f.saveFinanceDraft(sahin,{id:randomUUID(),partyId:party.id,firstId:null,form}),{status:403});
 await assert.rejects(()=>f.submitFinance(sahin,randomUUID()),{status:403});
 for(const actor of [eyup,levent]){
  const own=randomUUID();await f.saveFinanceDraft(actor,{id:own,partyId:party.id,firstId:null,form});
  await assert.rejects(()=>f.financeDetail(sahin,own),{status:404});
  assert.equal((await f.submitFinance(actor,own)).status,'PENDING_FINAL');
  await f.submitFinance(actor,own);
  const d=await f.financeDetail(sahin,own);assert.equal(d.canDecide,true);assert.equal(d.firstId,null);assert.equal(d.firstDecision,null);
  await assert.rejects(()=>f.financeDetail(enis,own),{status:404});
  await assert.rejects(()=>f.decideFinance(actor,own,{decision:'APPROVED',reason:''}),{status:404});
  const notices=(await db.query('SELECT recipient_id,event FROM workflow_notifications WHERE entity_id=$1',[own])).rows;assert.deepEqual(notices,[{recipient_id:sahin.id,event:'finance.final_pending'}]);
  await f.decideFinance(sahin,own,{decision:actor.id===eyup.id?'APPROVED':'REJECTED',reason:'Test'});
  const result=await f.financeDetail(actor,own);assert.equal(result.status,actor.id===eyup.id?'APPROVED':'REJECTED');assert.equal(result.firstDecision,null);
  await assert.rejects(()=>f.decideFinance(sahin,own,{decision:'APPROVED',reason:''}),{status:409});
 }
 await assert.rejects(()=>f.saveFinanceDraft(eyup,{id:randomUUID(),partyId:party.id,firstId:eyup.id,form}),{status:400});
 }finally{await pg.close();}
});

