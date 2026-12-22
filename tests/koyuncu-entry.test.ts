import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createHmac} from 'node:crypto';
import {acceptsPortalRequest} from '../lib/koyuncu-entry';

test('Vercel denies all direct browser logins and requests without the Koyuncuport gateway',()=>{
 const key=randomBytes(32).toString('base64url');
 const env={NODE_ENV:'test',VERCEL:'1',KOYUNCUPORT_ENTRY_KEY:key} as NodeJS.ProcessEnv;
 const origin='https://koyuncuport.com';
 const ip='192.0.2.5',ts=String(Math.floor(Date.now()/1000));
 for(const [path,method] of [['/','GET'],['/login','GET'],['/windyhub/data.json','GET'],['/api/auth/login','POST'],['/api/admin/users/1','PATCH']]){
   const url='https://portal.invalid'+path;
   const mac=createHmac('sha256',key).update([ts,method,path,ip].join('\n')).digest('hex');
   const headers={'x-kg-client-ip':ip,'x-kg-time':ts,'x-kg-entry':mac,origin};
   const req=new Request(url,{method,headers});
   assert(acceptsPortalRequest(req,env));
   assert(!acceptsPortalRequest(req,{...env,KOYUNCUPORT_ENTRY_KEY:undefined}));
   assert(!acceptsPortalRequest(new Request(url,{method,headers:{origin}}),env));
   assert(!acceptsPortalRequest(req,env,Date.now()+120000));
   assert(!acceptsPortalRequest(new Request(url+'x',{method,headers}),env));
   for(const modified of [{'x-kg-entry':'a'.repeat(64)},{'x-kg-client-ip':'192.0.2.6'},...method==='GET'?[]:[{origin:'https://portal.invalid'}]]){
     assert(!acceptsPortalRequest(new Request(url,{method,headers:{...headers,...modified}}),env));
   }
 }
});
