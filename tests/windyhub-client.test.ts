import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const script=readFile('public/windyhub-session.js','utf8');

async function client(post:number|'lost'=200, session=200,subject='42',revision='release'){
 const calls:string[]=[], destinations:string[]=[], notices:string[]=[];
 type Element={disabled:boolean,hidden:boolean,textContent:string,dataset:Record<string,string>,click?:()=>Promise<void>,addEventListener:(name:string,action:()=>Promise<void>)=>void};
 const elements=new Map<string,Element>();
 function el(name:string){
   if(!elements.has(name))elements.set(name,{disabled:false,hidden:false,textContent:'',dataset:{},addEventListener(type,action){if(type==='click')this.click=action;}});
   return elements.get(name)!;
 }
 let visible=()=>{};
 const document={body:{hidden:false},hidden:false,getElementById:el,
  querySelector:(s:string)=>s.includes('revision')?{content:'release'}:s.includes('subject')?{content:'42'}:null,
  addEventListener:(name:string,fn:()=>void)=>{if(name==='visibilitychange')visible=fn;}};
 const window={addEventListener(){}};
 const fetch=async (path:string,init:RequestInit)=>{
  calls.push(path);
  if(path==='/api/auth/logout'){
   assert.equal(init.method,'POST');
   if(post==='lost')throw Error('network');
   return Response.json({redirect:'/login'},{status:post});
  }
  assert.equal(path,'/windyhub/session');
  return Response.json({subject,revision},{status:session});
 };
 runInNewContext(await script,{document,window,navigator:{onLine:true},location:{replace:(p:string)=>destinations.push(p),reload:()=>destinations.push('reload')},
  BroadcastChannel:class{addEventListener(){}postMessage(value:string){notices.push(value);}},fetch,AbortController,setTimeout,clearTimeout});
 return {calls,notices,destinations,el,document,visible,signOut:()=>el('accountLogout').click!(),update:()=>el('pwaUpdate').click!()};
}
test('report opens using the portal session and signs out through the same session once', async()=>{
 const ui=await client();
 assert.deepEqual(ui.calls,[]);
 await Promise.all([ui.signOut(),ui.signOut()]);
 assert.deepEqual(ui.calls,['/api/auth/logout']);
 assert.deepEqual(ui.destinations,['/login']);
 assert.deepEqual(ui.notices,['signed-out']);
 assert.equal(ui.document.body.hidden,true);
});
test('no second sign-in after a lost response unless the session really ended',async()=>{
 for(const status of [200,401,403,503]){
  const ui=await client('lost',status);
  await ui.signOut();
  assert.deepEqual(ui.calls,['/api/auth/logout','/windyhub/session']);
  if(status===401)assert.deepEqual(ui.destinations,['/login']);
  else{
   assert.deepEqual(ui.destinations,[]);
   assert.equal(ui.el('accountLogout').disabled,false);
   assert.equal(ui.el('pwaMessage').dataset.tone,'warning');
  }
 }
});
test('an update checks the permitted revision and does not present another account’s report',async()=>{
 for(const [status,id,revision,target] of [[200,'42','release',''],[200,'42','changed','reload'],[200,'43','release','/'],[401,'42','release','/login'],[403,'42','release','/']] as const){
  const ui=await client(200,status,id,revision);
  await ui.update();
  assert.deepEqual(ui.calls,['/windyhub/session']);
  assert.deepEqual(ui.destinations,target?[target]:[]);
 }
});
