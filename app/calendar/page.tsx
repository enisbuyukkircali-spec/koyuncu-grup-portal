import Link from 'next/link';
import { requireIdentity } from '@/lib/auth';
import { agenda } from '@/lib/meetings';
import Agenda from '@/components/Agenda';
import ProfileMenu from '@/components/ProfileMenu';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; date?: string }>;
}) {
  const a = await requireIdentity('calendar.view_own'),
    p = new URLSearchParams(),
    q = await searchParams;
  if (q.month) p.set('month', q.month);
  else if (
    typeof q.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(q.date) &&
    Number.isFinite(Date.parse(q.date)) &&
    new Date(q.date).toISOString().slice(0, 10) === q.date
  )
    p.set('date', q.date);
  const data = await agenda(a, p, true);
  return (
    <>
      <header className="admin-header">
        <Link href="/">← Çalışan Portalı</Link>
        <ProfileMenu actor={a} />
      </header>
      <main className="admin-content" style={{ maxWidth: 1150, margin: 'auto' }}>
        <h1>Ajandam</h1>
        <Agenda initial={JSON.parse(JSON.stringify(data))} />
      </main>
    </>
  );
}
