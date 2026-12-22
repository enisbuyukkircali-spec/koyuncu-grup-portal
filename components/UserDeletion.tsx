'use client';

import {useEffect, useId, useRef, useState} from 'react';
import {RotateCcw, Trash2} from 'lucide-react';

export type UserChange = {
  id: string;
  username: string;
  name: string;
  operation: 'delete' | 'restore';
};

type Props = {
  target: UserChange;
  editing: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
};

export default function UserDeletion({target, editing, onCancel, onConfirm}: Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  const locked=useRef(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const title=useId(), person=useId(), explanation=useId();
  const restoring=target.operation==='restore';
  const Icon=restoring?RotateCcw:Trash2;

  useEffect(()=>{
    const element=dialog.current!;
    element.showModal();
    return ()=>element.close();
  },[]);

  async function confirm(){
    if(locked.current)return;
    locked.current=true;
    setBusy(true);
    setError('');
    try{
      await onConfirm();
    }catch(e){
      locked.current=false;
      setBusy(false);
      setError(e instanceof Error?e.message:'İşlem tamamlanamadı. Lütfen tekrar deneyin.');
    }
  }

  return <dialog ref={dialog} className="account-change-dialog"
    aria-labelledby={title} aria-describedby={person+' '+explanation}
    onCancel={event=>{event.preventDefault();if(!locked.current)onCancel();}}>
    <Icon size={24} color={restoring?'var(--a-blue)':'var(--a-red)'} aria-hidden="true"/>
    <h2 id={title}>{restoring?'Kullanıcı geri yüklensin mi?':'Kullanıcı silinsin mi?'}</h2>
    <div id={person} className="account-change-person">
      <strong>{target.name}</strong><span>{target.username}</span>
    </div>
    <div id={explanation}>
      {restoring?<p>Geri yüklenen hesap otomatik olarak etkinleşmez. WindyHub erişimi için yeniden izin vermeniz gerekir.</p>:<>
        <p>Kullanıcının açık oturumları kapanır. Portal ve WindyHub erişimi kaldırılır.</p>
        <p>İşlem geçmişi korunur. Hesabı daha sonra “Silinen Kullanıcılar” listesinden geri yükleyebilirsiniz.</p>
        {editing&&<p>Bu ekranda yaptığınız değişiklikler kaydedilmez.</p>}
      </>}
    </div>
    {error&&<div className="form-error" role="alert">{error}</div>}
    <div className="a-actions">
      <button type="button" className="a-button" disabled={busy} onClick={onCancel}>Vazgeç</button>
      <button type="button" className={restoring?'a-primary':'a-primary account-confirm-delete'}
        disabled={busy} onClick={confirm}>
        {busy?'İşleniyor…':restoring?'Evet, geri yükle':'Evet, kullanıcıyı sil'}
      </button>
    </div>
  </dialog>;
}
