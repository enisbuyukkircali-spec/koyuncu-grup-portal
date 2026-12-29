import {acceptsPortalRequest} from '@/lib/koyuncu-entry';
import {cookies} from 'next/headers';
import {SESSION_COOKIE,sessionIdentity,login,logout,changePassword} from '@/lib/auth-core';
import {readJSON,AppError} from '@/lib/security';
import {json,fail,setSession} from '@/lib/http';
import {after} from 'next/server';
import {resetEnabled,requestPasswordReset,verifyResetCode,completePasswordReset} from '@/lib/password-reset';
import {smtpSettings,sendPasswordResetMail} from '@/lib/password-reset-mail';
export const runtime='nodejs';
export async function POST(request:Request,{params}:{params:Promise<{action:string}>}){
 try{
  if(!acceptsPortalRequest(request))throw new AppError(403,'Bu adres üzerinden giriş yapılamaz.');
  const {action}=await params;
  const data=await readJSON(request);
  const ip=process.env.KOYUNCUPORT_ENTRY_KEY?request.headers.get('x-kg-client-ip')!:'local';
  const token=(await cookies()).get(SESSION_COOKIE)?.value;
  if(action==='login'){
   const result=await login(data.identifier,data.password,data.remember===true,ip);
   if(token)await logout(token);
   return setSession(json({redirect:result.actor.must_change_password?'/change-password':'/'}),result.token,result.seconds,data.remember===true);
  }
  if(action==='logout'){
   if(token)await logout(token);
   const response=json({redirect:'/login'});
   response.cookies.set(SESSION_COOKIE,'',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:0});
   return response;
  }
  if(action==='change-password'){
   const actor=await sessionIdentity(token);
   if(!actor)throw new AppError(401,'Oturumunuz sona erdi.');
   if(typeof data.current!=='string'||data.current.length>128||data.next!==data.confirm)throw new AppError(400,'Şifreler eşleşmiyor.');
   const nextToken=await changePassword(actor.id,data.current,data.next);
   return setSession(json({redirect:'/'}),nextToken,8*3600,false);
  }
  if(['reset-request','reset-verify','reset-complete'].includes(action)){
   if(!resetEnabled())throw new AppError(503,'Şifre yenileme hizmeti henüz açık değil.');
   smtpSettings();
   if(action==='reset-request'){
    const {challenge,mail}=await requestPasswordReset(data.username,data.email,ip);
    // Deliver after the identical response for matching and unknown accounts.
    // Never log mail addresses, reset codes, credentials or provider payloads.
    if(mail)after(async()=>{try{await sendPasswordResetMail(mail);}catch{console.error('Password reset mail delivery failed');}});
    return json({challenge});
   }
   if(action==='reset-verify')return json({grant:await verifyResetCode(data.challenge,data.code,ip)});
   await completePasswordReset(data.grant,data.next,data.confirm,ip);
   // Password recovery never authenticates a session; sign in with the new password.
   const response=json({redirect:'/login?reset=1'});
   response.cookies.set(SESSION_COOKIE,'',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:0});
   return response;
  }
  throw new AppError(404,'İşlem bulunamadı.');
 }catch(e){return fail(e);}
}
