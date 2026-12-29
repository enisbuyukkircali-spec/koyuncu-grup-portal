import Image from 'next/image';
export default function AuthVisual(){
 return <aside className="auth-visual">
  <Image src="/images/hero/lounge.webp" alt="" fill priority sizes="55vw"/>
  <div className="auth-brand">
   <Image className="auth-approved-logo" src="/brand/koyuncu-grup-login.png" alt="Koyuncu Grup" width={156} height={65}/>
   <h1>Birlikte<br/>Daha Güçlüyüz.</h1><p>Koyuncu Grup Çalışan Portalı</p>
  </div>
 </aside>;
}
