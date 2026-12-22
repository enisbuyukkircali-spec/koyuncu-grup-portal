import {createHmac,timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';

export function acceptsPortalRequest(req:Request, settings:NodeJS.ProcessEnv = process.env, now=Date.now()){
  const key=settings.KOYUNCUPORT_ENTRY_KEY;
  if(!key)return !settings.VERCEL && !settings.KOYUNCUPORT_GATEWAY_REQUIRED;
  if(!/^[A-Za-z0-9_-]{43}$/.test(key))return false;
  const ip=req.headers.get('x-kg-client-ip')??'';
  const ts=req.headers.get('x-kg-time')??'';
  const signature=req.headers.get('x-kg-entry')??'';
  if(!isIP(ip)||!/^\d{10}$/.test(ts)||Math.abs(now/1000-Number(ts))>90||!/^[a-f0-9]{64}$/.test(signature))return false;
  if(!['GET','HEAD','POST','PATCH'].includes(req.method))return false;
  if(!['GET','HEAD'].includes(req.method)&&req.headers.get('origin')!=='https://koyuncuport.com')return false;
  const path=new URL(req.url).pathname;
  const expected=createHmac('sha256',key).update([ts,req.method,path,ip].join('\n')).digest();
  return timingSafeEqual(expected,Buffer.from(signature,'hex'));
}
