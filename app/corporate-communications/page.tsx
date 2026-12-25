import {requireIdentity} from '@/lib/auth';
import {can} from '@/lib/permissions';
import {corporateMaterials} from '@/lib/corporate-materials';
import MaterialDirectory from './MaterialDirectory';

export default async function Page() {
  const actor = await requireIdentity('corporate_communications.view');
  const sections = await corporateMaterials(actor);
  return <main className="brand-page">
    <h1>Kurumsal İletişim</h1>
    {sections.length
      ? <MaterialDirectory sections={sections}
          manageAssets={can(actor,'brand_center.manage')}
          manageSignatures={can(actor,'email_signature.manage')}/>
      : <p className="a-empty">Şu anda görüntüleyebileceğiniz bir kategori yok.</p>}
  </main>;
}
