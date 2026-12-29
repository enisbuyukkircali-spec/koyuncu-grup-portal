'use client';
import {useEffect,useState,type FormEvent} from 'react';
import Link from 'next/link';
import Image from 'next/image';
import AuthVisual from './AuthVisual';

type Step='request'|'verify'|'password';
type Action='reset-request'|'reset-verify'|'reset-complete';
async function submit(action:Action,data:object){
 const r=await fetch('/api/auth/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store'});
 const result=await r.json();
 if(!r.ok)throw Error(typeof result.error==='string'?result.error:'İşlem tamamlanamadı.');
 return result as {challenge?:string;grant?:string;redirect?:string};
}
export default function ResetPasswordForm({min}:{min:number}){
 const [step,setStep]=useState<Step>('request');
 const [username,setUsername]=useState(''),[email,setEmail]=useState('');
 const [challenge,setChallenge]=useState(''),[grant,setGrant]=useState(''),[code,setCode]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[cooldown,setCooldown]=useState(0);
 const [showNew,setShowNew]=useState(false),[showConfirm,setShowConfirm]=useState(false);
 useEffect(()=>{if(cooldown<=0)return;const t=window.setTimeout(()=>setCooldown(cooldown-1),1000);return ()=>window.clearTimeout(t);},[cooldown]);
 async function requestCode(){
  const result=await submit('reset-request',{username,email});
  if(!result.challenge)throw Error('İşlem tamamlanamadı. Lütfen tekrar deneyin.');
  setChallenge(result.challenge);setGrant('');setCode('');setCooldown(30);setStep('verify');
 }
 async function onSubmit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;
  const form=new FormData(e.currentTarget);setBusy(true);setError('');
  try{
   if(step==='request')await requestCode();
   else if(step==='verify'){
    const result=await submit('reset-verify',{challenge,code});
    if(!result.grant)throw Error('Doğrulama tamamlanamadı.');
    setGrant(result.grant);setChallenge('');setCode('');setStep('password');
   }else{
    const result=await submit('reset-complete',{grant,next:form.get('next'),confirm:form.get('confirm')});
    setGrant('');window.location.assign(result.redirect||'/login?reset=1');
   }
  }catch(err){setError(err instanceof Error?err.message:'Bağlantı kurulamadı.');}
  finally{setBusy(false);}
 }
 async function resend(){
  if(busy||cooldown>0)return;setBusy(true);setError('');
  try{await requestCode();}catch(err){setError(err instanceof Error?err.message:'Bağlantı kurulamadı.');}finally{setBusy(false);}
 }
 function editDetails(){setError('');setCode('');setChallenge('');setGrant('');setStep('request');}
 return <main className="auth-page">
  <AuthVisual/>
  <section className="auth-content">
   <div className="auth-box password-reset-box">
    <Image className="reset-mobile-logo" src="/brand/koyuncu-grup-klasik.png" alt="Koyuncu Grup" width={148} height={74} priority/>
    <h2>{step==='request'?'Şifremi Unuttum':step==='verify'?'Doğrulama Kodu':'Yeni Şifre Belirleyin'}</h2>
    <p>{step==='request'?'Doğrulama kodunu alabilmek için kullanıcı adınızı ve sistemde kayıtlı e-posta adresinizi girin.':step==='verify'?'Bilgileriniz eşleşiyorsa e-posta adresinize 6 haneli doğrulama kodu gönderildi.':'Doğrulama tamamlandı. Hesabınıza giriş yapmak için yeni şifrenizi belirleyin.'}</p>
    <form key={step} onSubmit={onSubmit}>
     {step==='request'?<>
      <label>Kullanıcı Adı<input name="username" value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username" required maxLength={254} placeholder="Kullanıcı adınız"/></label>
      <label>E-posta Adresi<input name="email" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required maxLength={254} placeholder="ornek@sirket.com.tr"/></label>
     </>:step==='verify'?<>
      <p>Kodunuz 10 dakika süreyle geçerlidir.</p>
      <label>Doğrulama Kodu<input name="code" className="password-reset-code" value={code} onChange={e=>setCode(e.target.value.replace(/[^0-9]/g,'').slice(0,6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="••••••"/></label>
      <div className="auth-options"><span>Kod gelmedi mi?</span><button type="button" className="a-link" disabled={busy||cooldown>0} onClick={resend}>Yeniden gönder{cooldown>0?' ('+cooldown+' sn)':''}</button></div>
     </>:<>
      <label>Yeni Şifre<span className="password-reset-field"><input name="next" type={showNew?'text':'password'} autoComplete="new-password" minLength={min} maxLength={128} required/><button type="button" className="a-link" onClick={()=>setShowNew(!showNew)} aria-label={showNew?'Yeni şifreyi gizle':'Yeni şifreyi göster'}>{showNew?'Gizle':'Göster'}</button></span></label>
      <label>Yeni Şifre Tekrar<span className="password-reset-field"><input name="confirm" type={showConfirm?'text':'password'} autoComplete="new-password" minLength={min} maxLength={128} required/><button type="button" className="a-link" onClick={()=>setShowConfirm(!showConfirm)} aria-label={showConfirm?'Tekrar şifreyi gizle':'Tekrar şifreyi göster'}>{showConfirm?'Gizle':'Göster'}</button></span></label>
      <small>En az {min} karakter kullanın.</small>
     </>}
     {error&&<p className="form-error" role="alert">{error}</p>}
     <button type="submit" disabled={busy} className="a-primary">{busy?'Lütfen bekleyin…':step==='request'?'Doğrulama Kodu Gönder':step==='verify'?'Kodu Doğrula':'Şifreyi Güncelle'}</button>
    </form>
    {step==='verify'?<button type="button" disabled={busy} className="a-link reset-back" onClick={editDetails}>← Bilgilerimi düzenle</button>:<Link className="reset-back" href="/login">← Giriş ekranına dön</Link>}
    <footer>Yalnızca yetkilendirilmiş çalışanların erişimine açıktır.</footer>
   </div>
  </section>
 </main>;
}
