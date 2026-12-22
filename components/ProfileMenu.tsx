'use client';
import {useState,useEffect,useRef} from 'react';
import Link from 'next/link';
import {UserRound,ChevronDown} from 'lucide-react';
import {Identity,can} from '@/lib/permissions';
export default function ProfileMenu({actor,portalStyle=false}:{actor:Identity;portalStyle?:boolean}){const[open,setOpen]=useState(false),ref=useRef<HTMLDivElement>(null);useEffect(()=>{
  if(typeof BroadcastChannel!=='function')return;
  const channel=new BroadcastChannel('kg-portal-logout');
  channel.onmessage=event=>{if(event.data==='signed-out')window.location.replace('/login');};
  return()=>channel.close();
},[]);
useEffect(()=>{if(!open)return;const close=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false);};const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape);};},[open]);return <div className="account-menu" ref={ref}><button className={portalStyle?"profile":"account-trigger"} onClick={()=>setOpen(!open)} aria-label={actor.first_name+' '+actor.last_name+' · Hesabım'} aria-expanded={open}>{portalStyle?<><UserRound size={30}/><span><strong>{actor.first_name} {actor.last_name}</strong><small>{actor.username}</small></span><ChevronDown size={14}/></>:<>{actor.first_name} {actor.last_name} ▾</>}</button>{open&&<div className="account-dropdown">{can(actor,'portal.home.view')&&<Link href="/">Çalışan Portalı</Link>}{can(actor,'admin.view')&&<Link href="/admin">Admin Paneli</Link>}<Link href="/change-password">Şifremi Değiştir</Link><button onClick={async()=>{const r=await fetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(r.ok){
  if(typeof BroadcastChannel==='function'){
    const channel=new BroadcastChannel('kg-portal-logout');
    channel.postMessage('signed-out');
    channel.close();
  }
  window.location.replace('/login');
}}}>Çıkış Yap</button></div>}</div>}
