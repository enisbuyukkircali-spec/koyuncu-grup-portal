import {requireIdentity} from '@/lib/auth';
import {OPERATIONS_TRACKING_VIEW} from '@/lib/permissions';

export const dynamic='force-dynamic';
const trackingUrl='https://dengemobilai.dengemobil.com.tr/main.html#/home/positionmonitoring';

export default async function VehicleTrackingPage(){
 await requireIdentity(OPERATIONS_TRACKING_VIEW);
 return <main className="brand-page">
  <h1>Araç Takip</h1>
  <section className="panel" style={{maxWidth:660,padding:'24px'}}>
   <h2>Denge Mobil</h2>
   <p style={{margin:'12px 0',lineHeight:1.6}}>Araçların güncel konumlarını ve durumlarını Denge Mobil üzerinden takip edin.</p>
   <a className="a-primary" style={{display:'inline-block',textDecoration:'none',padding:'10px 18px'}} href={trackingUrl} target="_blank" rel="noopener noreferrer">Denge Mobil’i Aç ↗</a>
   <p style={{marginTop:16,lineHeight:1.6,color:'#526578'}}>Denge Mobil oturumunuz açıksa takip ekranı doğrudan açılır. Tek oturum açma entegrasyonu henüz etkin değildir.</p>
  </section>
 </main>;
}
