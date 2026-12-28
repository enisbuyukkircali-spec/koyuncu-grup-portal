import {currentIdentity} from '@/lib/auth';
import {json,fail} from '@/lib/http';
import {AppError,readJSON,assertOrigin} from '@/lib/security';
import {permitFinance,financeConfig,searchParties,addParty,financeList,financeDetail,saveFinanceDraft,submitFinance,decideFinance,addFinanceFile,removeFinanceFile,financeFile} from '@/lib/finance';
export const dynamic='force-dynamic';
export const runtime='nodejs';
type Context={params:Promise<{path?:string[]}>};
async function handle(req:Request,context:Context){
 try{
  const a=await currentIdentity();if(!a)throw new AppError(401,'Yeniden giriş yapın.');permitFinance(a);
  const p=(await context.params).path??[],u=new URL(req.url),method=req.method;
  if(method==='GET'){
   if(p.length===1&&p[0]==='config')return json(await financeConfig(a));
   if(p.length===1&&p[0]==='parties')return json(await searchParties(a,u.searchParams.get('q')??''));
   if(p[0]==='requests'){
    if(p.length===1){const scope=u.searchParams.get('scope')??'mine';if(scope!=='mine'&&scope!=='approvals')throw new AppError(400,'Geçersiz filtre.');return json(await financeList(a,scope,Number(u.searchParams.get('page')??1)));}
    if(p.length===2)return json(await financeDetail(a,p[1]));
    if(p.length===4&&p[2]==='attachments'){
     const file=await financeFile(a,p[1],p[3]);return new Response(Uint8Array.from(file.data),{headers:{'Content-Type':file.mime,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name),'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','Vary':'Cookie'}});
    }
   }
  }
  if(method==='POST'){
   if(p.length===1&&p[0]==='parties')return json(await addParty(a,await readJSON(req)),201);
   if(p.length===1&&p[0]==='requests')return json(await saveFinanceDraft(a,await readJSON(req)));
   if(p[0]==='requests'&&p.length===3){
    if(p[2]==='submit'){await readJSON(req);return json(await submitFinance(a,p[1]));}
    if(p[2]==='decision')return json(await decideFinance(a,p[1],await readJSON(req)));
    if(p[2]==='attachments'){assertOrigin(req);if(Number(req.headers.get('content-length')??0)>2750000)throw new AppError(413,'Dosya çok büyük.');const raw=await req.text();if(raw.length>2750000)throw new AppError(413,'Dosya çok büyük.');let body;try{body=JSON.parse(raw);}catch{throw new AppError(400,'Dosya okunamadı.');}return json(await addFinanceFile(a,p[1],body),201);}
   }
   if(p[0]==='requests'&&p.length===5&&p[2]==='attachments'&&p[4]==='remove'){await readJSON(req);return json(await removeFinanceFile(a,p[1],p[3]));}
  }
  throw new AppError(404,'İşlem bulunamadı.');
 }catch(e){return fail(e);}
}
export const GET=handle;export const POST=handle;
