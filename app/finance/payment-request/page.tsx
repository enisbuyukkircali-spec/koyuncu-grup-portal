import {requireIdentity} from '@/lib/auth';
import {FINANCE_VIEW} from '@/lib/permissions';

export default async function Page(){
  await requireIdentity(FINANCE_VIEW);
  return <main className="brand-page">
    <h1>Ödeme Talebi</h1>
    <p className="a-empty">Ödeme talebi formu henüz kullanıma açılmadı.</p>
  </main>;
}
