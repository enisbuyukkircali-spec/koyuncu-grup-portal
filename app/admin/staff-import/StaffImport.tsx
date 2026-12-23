'use client';

import {useRef,useState} from 'react';

type Result={summary:string[]; canApply:boolean; applied:boolean; pendingAdmins:number};

export default function StaffImport(){
  const input=useRef<HTMLInputElement>(null);
  const preview=useRef<{file:File; source:string}|null>(null);
  const locked=useRef(false);
  const [ready,setReady]=useState(false);
  const [renew,setRenew]=useState(false);
  const [busy,setBusy]=useState<'preview'|'apply'|null>(null);
  const [result,setResult]=useState<Result|null>(null);
  const [error,setError]=useState('');

  function selectFile(){
    preview.current=null;
    setRenew(false);
    setError('');
    setResult(null);
    const file=input.current?.files?.[0];
    const valid=!!file && /\.json$/i.test(file.name) && file.size>0;
    setReady(valid);
    if(file&&!valid)setError('Geçerli bir JSON dosyası seçin.');
  }

  async function submit(apply:boolean){
    const file=input.current?.files?.[0];
    if(locked.current || !ready || !file)return;
    const approved=preview.current;
    if(apply && (!approved || approved.file!==file || !result?.canApply))return;
    const requestedRenew=apply && renew && !!result?.canApply && result.pendingAdmins>0;
    locked.current=true;
    preview.current=null;
    setRenew(false);
    setBusy(apply?'apply':'preview');
    setError('');
    setResult(null);
    try{
      const source=apply ? approved!.source : await file.text();
      if(input.current?.files?.[0]!==file)return;
      const response=await fetch('/api/admin/staff-import',{
        method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({source,apply,renew:requestedRenew}),
      });
      const data=await response.json();
      if(input.current?.files?.[0]!==file)return;
      if(typeof data?.error==='string' && data.error){
        setError(data.error);
        return;
      }
      if(!response.ok || !Array.isArray(data?.summary) || !data.summary.every((line:unknown)=>typeof line==='string')){
        throw new Error();
      }
      const canApply=!apply && data.canApply===true;
      const pendingAdmins=canApply && (data.pendingAdmins===1 || data.pendingAdmins===2) ? data.pendingAdmins : 0;
      if(canApply)preview.current={file,source};
      setResult({summary:data.summary,canApply,applied:apply,pendingAdmins});
    }catch{
      if(input.current?.files?.[0]===file)setError(apply
        ? 'İşlem sonucu alınamadı. Hesap oluşturmadan önce dosyayı yeniden kontrol edin.'
        : 'Dosya kontrol edilemedi. Dosyayı ve oturumunuzu kontrol edin.');
    }finally{
      locked.current=false;
      setBusy(null);
    }
  }

  return <section className="a-card" aria-busy={!!busy}>
    <label className="a-field" htmlFor="staff-file">
      Onaylı WindyCar dosyası
      <input id="staff-file" ref={input} type="file" accept=".json" aria-describedby="staff-help"
        disabled={!!busy} onChange={selectFile}/>
    </label>
    <p id="staff-help">Önizleme sırasında hesap açılmaz. Özeti kontrol ettikten sonra hesapları oluşturabilirsiniz.</p>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div role="status" aria-live="polite">
      {busy&&<p>{busy==='apply'?'Hesaplar oluşturuluyor…':'Dosya kontrol ediliyor…'}</p>}
      {result&&<>
        <h3>{result.applied?'Aktarım sonucu':'Önizleme'}</h3>
        <ul style={{fontSize:14,lineHeight:1.7,overflowWrap:'anywhere',paddingLeft:22}}>
          {result.summary.map((line,i)=><li key={i}>{line}</li>)}
        </ul>
      </>}
    </div>
    {result?.canApply && result.pendingAdmins>0 && <label className="permission-check">
      <input type="checkbox" checked={renew} disabled={!!busy} onChange={event=>setRenew(event.target.checked)}/>
      <span>İlk şifresini henüz değiştirmemiş {result.pendingAdmins} mevcut yöneticiye de yeni geçici şifre ver</span>
    </label>}
    <div className="a-actions">
      <button type="button" className={result?.canApply?'a-button':'a-primary'} onClick={()=>submit(false)}
        disabled={!ready || !!busy}>{result||error?'Yeniden kontrol et':'Önizle'}</button>
      {result?.canApply&&<button type="button" className="a-primary" disabled={!!busy}
        onClick={()=>submit(true)}>Hesapları oluştur</button>}
    </div>
  </section>;
}
