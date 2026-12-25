import Link from 'next/link';
import {requireIdentity} from '@/lib/auth';
import {can, type Identity} from '@/lib/permissions';
import {dashboardContent} from '@/lib/content';
import {assetList} from '@/lib/brand';
import {isWindyCarCompany} from '@/lib/brand-shared';
import ProfileMenu from '@/components/ProfileMenu';
import {EventBlock} from '@/components/DashboardContentBlocks';

const letterheadTitle = 'WindyCar Antetli Kağıt';

async function visibleLetterhead(actor:Identity) {
  if (!can(actor, 'brand_center.view')) return;
  // Use the employee view so company targeting, publication and archiving apply here too.
  const {rows} = await assetList(actor, new URLSearchParams({
    q: letterheadTitle,
    file_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  }));
  return rows.find(row => row.title === letterheadTitle && isWindyCarCompany(row.company_name));
}

export default async function Page() {
  const actor = await requireIdentity('corporate_communications.view');
  const [letterhead, content] = await Promise.all([
    visibleLetterhead(actor),
    can(actor, 'portal.events.view') ? dashboardContent(actor, true) : null,
  ]);

  return <>
    <header className="admin-header">
      <Link href="/">← Çalışan Portalı</Link>
      <ProfileMenu actor={actor}/>
    </header>
    <main className="brand-page">
      <span className="eyebrow">KOYUNCU GRUP</span>
      <h1>Kurumsal İletişim</h1>
      <div className="brand-access">
        {can(actor, 'brand_center.view') && <Link className="a-card" href="/brand-center">
          <h2>Marka Merkezi →</h2>
          <p>Logolar, sunumlar, şablonlar ve kurumsal fotoğraflar.</p>
        </Link>}
        {can(actor, 'email_signature.use') && <Link className="a-card" href="/brand-center/email-signature">
          <h2>E-posta İmzanız →</h2>
          <p>Kurumsal e-posta imzanızı hazırlayın ve kopyalayın.</p>
        </Link>}
        {letterhead && <Link className="a-card" href={'/brand-center/' + letterhead.id}>
          <h2>{letterhead.title} →</h2>
          <p>Kurumsal yazışmalar için filigranlı A4 Word şablonu.</p>
        </Link>}
      </div>
      {content && <div className="brand-content">
        <EventBlock rows={content.events} title="Yaklaşan Etkinlikler"/>
      </div>}
    </main>
  </>;
}
