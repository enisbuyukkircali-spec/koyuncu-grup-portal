'use client';
import Link from 'next/link';
import Image from 'next/image';
import {usePathname} from 'next/navigation';
import {useEffect,useRef} from 'react';
import {Identity,can,canViewWindyHub,WINDYHUB_VIEW} from '@/lib/permissions';
import {portalMenu} from '@/lib/portal-menu';
import {Building2, CalendarClock, ChartNoAxesCombined, ClipboardCheck, ClipboardList, Megaphone, Newspaper, PanelsTopLeft, Settings, Timer, X} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';

const menuIcons:Record<(typeof portalMenu)[number]['name'], LucideIcon>={
  'Duyurular':Megaphone, 'Haberler':Newspaper, 'Zimmetlerim':Timer,
  'Koyuncu Akademi':ClipboardCheck, 'Anketler':ClipboardList, 'WindyHub':ChartNoAxesCombined,
  'Ajandam':CalendarClock, 'Kurumsal İletişim':PanelsTopLeft, 'Ayarlar':Settings,
};

// PortalFrame also needs titles for pages outside the sidebar.
export const portalRoutes:Record<string,string>={'Benden Beklenenler':'/my-area','Organizasyon Şeması':'/organization','Yaklaşan Süreler':'/deadlines','Şirket Bilgileri':'/companies','Koyuncu Akademi':'/academy','Görevlerim':'/tasks','Anketler':'/surveys','İletişim Rehberi':'/directory','Ajandam':'/calendar','Toplantı Odası':'/meeting-rooms','Öneri & Bildirim':'/suggestions','Talepler':'/requests','Taleplerim':'/requests','Yeni Talep':'/requests/new','İzin Talebi':'/leave/new','İK İşlemleri':'/leave','Onaylarım':'/approvals','Duyurular':'/announcements','Haberler':'/news','Dokümanlar':'/documents','Etkinlikler':'/events','Zimmetlerim':'/my-assets','Şirket Politikaları':'/documents','BT Destek':'/requests/new','Yardım & Destek':'/requests/new','Kurumsal İletişim':'/corporate-communications'};
portalRoutes['Ayarlar']='/admin';

export default function PortalSidebar({actor,open,onClose}:{actor:Identity;open:boolean;onClose:()=>void}){
 const path=usePathname(),ref=useRef<HTMLElement>(null);
 useEffect(()=>{if(!open)return;const previous=document.activeElement as HTMLElement|null,old=document.body.style.overflow;document.body.style.overflow='hidden';ref.current?.querySelector<HTMLButtonElement>('.mobile-close')?.focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();if(e.key==='Tab'){const items=Array.from(ref.current?.querySelectorAll<HTMLElement>('a,button')??[]).filter(x=>x.getClientRects().length);const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}};document.addEventListener('keydown',key);return()=>{document.body.style.overflow=old;document.removeEventListener('keydown',key);previous?.focus();};},[open,onClose]);
 return <>{open&&<button className="scrim" aria-label="Menüyü kapat" onClick={onClose}/>}<aside ref={ref} id="portal-sidebar" className={'sidebar '+(open?'open':'')}><Link href="/" className="logo" aria-label="Koyuncu Grup ana sayfa" onClick={onClose}><Image src="/brand/koyuncu-grup.png" alt="Koyuncu Grup" width={148} height={52} priority/></Link><button className="mobile-close" aria-label="Menüyü kapat" onClick={onClose}><X/></button><nav aria-label="Ana menü">
   {portalMenu.map(({name:label,id:permission})=>{
     const Icon=menuIcons[label];
     if(permission===WINDYHUB_VIEW){
       if(!canViewWindyHub(actor))return null;
       return <a key={label} href="/windyhub" className="nav-item" onClick={onClose}>
         <Icon size={19} strokeWidth={1.6}/><span>{label}</span>
       </a>;
     }
     if(!can(actor,permission))return null;
     const href=portalRoutes[label];
     const active=path===href||path.startsWith(href+'/');
     return <Link key={label} href={href} className={'nav-item '+(active?'active':'')} aria-current={active?'page':undefined} onClick={onClose}>
       <Icon size={19} strokeWidth={1.6}/><span>{label}</span>
     </Link>;
   })}
 </nav><div className="sidebar-bottom"><Building2 size={42} strokeWidth={.8}/><span>Birlikte<br/>Daha Güçlüyüz</span></div></aside></>;
}
