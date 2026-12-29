import Link from 'next/link';
import ResetPasswordForm from '@/components/ResetPasswordForm';
import {resetEnabled} from '@/lib/password-reset';
import {passwordMinimum} from '@/lib/security';
export const dynamic='force-dynamic';
export default function Forgot(){
 if(resetEnabled())return <ResetPasswordForm min={passwordMinimum()}/>;
 return <main className="auth-info"><div className="auth-box"><span className="eyebrow">KOYUNCU GRUP</span><h1>Şifremi Unuttum</h1><p>Geçici şifre almak için kurumunuzun yetkili sistem yöneticisine başvurun. Geçici şifrenizle giriş yaptığınızda kendi şifrenizi belirleyebilirsiniz.</p><Link href="/login">Giriş ekranına dön</Link></div></main>;
}
