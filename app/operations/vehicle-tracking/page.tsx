import {requireIdentity} from '@/lib/auth';
import {OPERATIONS_TRACKING_VIEW} from '@/lib/permissions';
import './tracking.css';

export const dynamic='force-dynamic';
const trackingUrl='https://dengemobilai.dengemobil.com.tr/main.html#/home/positionmonitoring';

export default async function VehicleTrackingPage(){
 await requireIdentity(OPERATIONS_TRACKING_VIEW);
 if(process.env.DENGEMOBIL_EMBED_ENABLED!=='true')return <main className="tracking-workspace">
  <div className="tracking-toolbar">
   <h1>Araç Takip</h1>
   <a href={trackingUrl} target="_blank" rel="noopener noreferrer">Yeni sekmede aç ↗</a>
  </div>
  <section className="tracking-unavailable">
   <div>
    <h2>Denge Mobil</h2>
    <p>Portal içi araç takip ekranı şu anda açılamıyor. Denge Mobil’i yeni sekmede kullanabilirsiniz.</p>
    <a className="a-primary" href={trackingUrl} target="_blank" rel="noopener noreferrer">Denge Mobil’i Aç ↗</a>
   </div>
  </section>
 </main>;
 return <main className="tracking-workspace">
  <div className="tracking-toolbar">
   <h1>Araç Takip</h1>
   <a href={trackingUrl} target="_blank" rel="noopener noreferrer">Yeni sekmede aç ↗</a>
  </div>
  <iframe className="tracking-frame" title="Denge Mobil araç takip ekranı"
    src={trackingUrl}
    sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
    referrerPolicy="no-referrer" />
 </main>;
}
