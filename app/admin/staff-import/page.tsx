import Link from 'next/link';
import {redirect} from 'next/navigation';
import {requireIdentity} from '@/lib/auth';
import StaffImport from './StaffImport';

export const dynamic='force-dynamic';

export default async function StaffImportPage(){
  const actor=await requireIdentity('admin.view');
  if(!actor.roles.includes('SUPER_ADMIN') || actor.username!=='ebuyukkircali')redirect('/forbidden');
  return <>
    <header className="admin-header">
      <Link className="a-link" href="/admin/users">← Kullanıcılara dön</Link>
      <span>Koyuncu Grup</span>
    </header>
    <main className="admin-content" style={{maxWidth:780}}>
      <div className="admin-heading"><h1>WindyCar personel aktarımı</h1></div>
      <StaffImport/>
    </main>
  </>;
}
