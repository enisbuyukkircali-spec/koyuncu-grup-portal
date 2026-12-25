'use client';

import {useRef,useState} from 'react';
import {Copy,Download,X} from 'lucide-react';
import {windyCarOutlook} from '../lib/windycar-outlook';
import s from './WindyCarSignature.module.css';

type Props = {html:string; plain:string};

// Keep the approved mail markup independent of mobile-only portal styles.
async function copySignature({html,plain}:Props) {
  try {
    await navigator.clipboard.write([new ClipboardItem({
      'text/html':new Blob([html],{type:'text/html'}),
      'text/plain':new Blob([plain],{type:'text/plain'})
    })]);
    return true;
  } catch {
    // Some browsers disallow ClipboardItem but support a user-initiated copy.
    let written=false;
    const copy=(event:ClipboardEvent)=>{
      if(!event.clipboardData)return;
      event.preventDefault();
      event.clipboardData.setData('text/html',html);
      event.clipboardData.setData('text/plain',plain);
      written=true;
    };
    document.addEventListener('copy',copy);
    try {return document.execCommand('copy') && written;}
    catch {return false;}
    finally {document.removeEventListener('copy',copy);}
  }
}

export default function WindyCarSignature({html,plain}:Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [status,setStatus]=useState('');
  function download(){
    const blob=new Blob([windyCarOutlook(html)],{type:'message/rfc822'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='WindyCar-Outlook.eml';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  async function copy(){
    if(await copySignature({html,plain})){
      setStatus('Şablon kopyalandı. Outlook’ta yapıştırırken “Kaynak Biçimlendirmesini Koru” seçeneğini kullanın.');
      return;
    }
    setStatus('Biçimli imza kopyalanamadı. Outlook dosyasını indirip imzayı oradan kopyalayın.');
  }
  const signature=<div className={'signature-preview '+s.sample} dangerouslySetInnerHTML={{__html:html}}/>;
  return <>
    <section className={'a-card '+s.panel}>
      <h2>Kurumsal imza önizlemesi</h2>
      <p>WindyCar · Kişisel ve ortak e-posta hesapları için imza şablonu.</p>
      {signature}
      <div className={s.actions}>
        <button type="button" className="a-primary" onClick={copy}><Copy size={16} aria-hidden/>İmzayı Kopyala</button>
        <button type="button" className="a-button" onClick={()=>dialog.current?.showModal()}>E-postada Gör</button>
        <button type="button" className="a-button" onClick={download}><Download size={16} aria-hidden/>Outlook dosyasını indir</button>
      </div>
      <div role="status" className={s.feedback}>{status}</div>
    </section>
    <section className={'a-card '+s.guide}>
      <h2>E-posta uygulamanıza ekleme</h2>
      <p>İmzayı kopyalayıp e-posta uygulamanızın imza alanına yapıştırın. Outlook’ta “Kaynak Biçimlendirmesini Koru” seçeneğini kullanın. Görünüm değişirse .eml dosyasını Outlook’ta açıp imzayı oradan kopyalayın.</p>
      <p>Örnek alanları kendi bilgilerinizle doldurun. Ortak hesaplarda ünvan yerine departman adını yazın. E-posta bağlantısını da yeni adresle güncelleyin.</p>
    </section>
    <dialog className={s.dialog} ref={dialog} aria-labelledby="mail-title"
      onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}>
      <div className={s.dialoghead}>
        <h2 id="mail-title">E-posta önizlemesi</h2>
        <button aria-label="Kapat" type="button" onClick={()=>dialog.current?.close()}><X size={21}/></button>
      </div>
      <div className={s.letter}>
        <p>Merhaba,</p>
        <p>Görüşmemiz için teşekkür ederim. Teklifimizi ekte inceleyebilirsiniz.</p>
        <p>İyi çalışmalar,</p>
        {signature}
      </div>
    </dialog>
  </>;
}
