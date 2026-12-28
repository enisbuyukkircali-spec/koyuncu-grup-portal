'use client';
import Link from 'next/link';
import KoyuncuWordmark from './KoyuncuWordmark';
import {usePathname} from 'next/navigation';
import {useEffect,useRef,useState} from 'react';
import {Identity,can,canViewWindyHub,officeOnly,WINDYHUB_VIEW,FINANCE_VIEW,OPERATIONS_TRACKING_VIEW} from '@/lib/permissions';
import {portalMenu,portalMenuPaths} from '@/lib/portal-menu';
import {Building2, CalendarClock, ChartNoAxesCombined, ChevronDown, ClipboardCheck, ClipboardList, Megaphone, Newspaper, PanelsTopLeft, Settings, Timer, Truck, Wallet, X} from 'lucide-react';
import styles from './PortalSidebar.module.css';
import type {LucideIcon} from 'lucide-react';

const menuIcons:Record<(typeof portalMenu)[number]['name'], LucideIcon>={
  'Duyurular':Megaphone, 'Haberler':Newspaper, 'Zimmetlerim':Timer,
  'Koyuncu Akademi':ClipboardCheck, 'Anketler':ClipboardList, 'WindyHub':ChartNoAxesCombined,
  'Finans':Wallet, 'Operasyon':Truck, 'Ajandam':CalendarClock, 'Kurumsal İletişim':PanelsTopLeft, 'Ayarlar':Settings,
};

const officeReports=[['gidisat','Gidişat Tablosu'],['nps','NPS Skoru']] as const;
const windyHubReports=[
  ['gidisat','Gidişat Tablosu'], ['sales','Satış Performansı'],
  ['reservations','Rezervasyon Performansı'], ['wheego','Wheego'],
  ['distribution','Kanal Ofis Dağılımı'], ['nps','NPS Raporu'], ['dashboard','Dashboard'],
] as const;

// PortalFrame also needs titles for pages outside the sidebar.
export const portalRoutes:Record<string,string>={
  'Ödeme Talebi':portalMenuPaths.Finans,
  'Araç Takip':portalMenuPaths.Operasyon,
  ...portalMenuPaths,
  'Benden Beklenenler':'/my-area','Organizasyon Şeması':'/organization','Yaklaşan Süreler':'/deadlines',
  'Şirket Bilgileri':'/companies','Görevlerim':'/tasks','İletişim Rehberi':'/directory',
  'Toplantı Odası':'/meeting-rooms','Öneri & Bildirim':'/suggestions','Talepler':'/requests',
  'Taleplerim':'/requests','Yeni Talep':'/requests/new','İzin Talebi':'/leave/new','İK İşlemleri':'/leave',
  'Onaylarım':'/approvals','Dokümanlar':'/documents','Etkinlikler':'/events','Şirket Politikaları':'/documents',
  'BT Destek':'/requests/new','Yardım & Destek':'/requests/new',
};

export default function PortalSidebar({actor,open,onClose}:{actor:Identity;open:boolean;onClose:()=>void}){
 const [reportsOpen,setReportsOpen]=useState(false);
 const path=usePathname(),ref=useRef<HTMLElement>(null);
 const financeActive=path===portalMenuPaths.Finans||path.startsWith(portalMenuPaths.Finans+'/');
 const [financeExpanded,setFinanceExpanded]=useState<boolean|null>(null);
 const financeOpen=financeExpanded??financeActive;
 const operationsActive=path===portalMenuPaths.Operasyon||path.startsWith(portalMenuPaths.Operasyon+'/');
 const [operationsExpanded,setOperationsExpanded]=useState<boolean|null>(null);
 const operationsOpen=operationsExpanded??operationsActive;
 useEffect(()=>{if(!open)return;const previous=document.activeElement as HTMLElement|null,old=document.body.style.overflow;document.body.style.overflow='hidden';ref.current?.querySelector<HTMLButtonElement>('.mobile-close')?.focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();if(e.key==='Tab'){const items=Array.from(ref.current?.querySelectorAll<HTMLElement>('a,button')??[]).filter(x=>x.getClientRects().length);const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}};document.addEventListener('keydown',key);return()=>{document.body.style.overflow=old;document.removeEventListener('keydown',key);previous?.focus();};},[open,onClose]);
 return <>{open&&<button className="scrim" aria-label="Menüyü kapat" onClick={onClose}/>}<aside ref={ref} id="portal-sidebar" className={'sidebar '+(open?'open':'')}><Link href="/" className="logo" aria-label="Koyuncu Grup ana sayfa" onClick={onClose}><KoyuncuWordmark/></Link><button className="mobile-close" aria-label="Menüyü kapat" onClick={onClose}><X/></button><nav aria-label="Ana menü">
   {portalMenu.map(({name:label,id:permission})=>{
     const Icon=menuIcons[label];
     if(permission===WINDYHUB_VIEW){
       if(!canViewWindyHub(actor))return null;
       return <div key={label} className="hub-menu">
         <button type="button" className="nav-item" aria-controls="windyhub-reports"
           aria-expanded={reportsOpen} onClick={()=>setReportsOpen(current=>!current)}>
           <Icon size={19} strokeWidth={1.6}/><span>{label}</span>
           <ChevronDown size={15} aria-hidden="true"/>
         </button>
         <div id="windyhub-reports" hidden={!reportsOpen}>
           {(officeOnly(actor)?officeReports:windyHubReports).map(([page,title])=>(
             <a key={page} href={`${portalMenuPaths.WindyHub}#page=${page}&year=compare`} onClick={onClose}>{title}</a>
           ))}
         </div>
       </div>;
     }
     if(!can(actor,permission))return null;
     if(permission===FINANCE_VIEW){
       return <div key={label} className={styles.finance}>
         <button type="button" className="nav-item" aria-controls="finance-submenu"
           aria-expanded={financeOpen} onClick={()=>setFinanceExpanded(!financeOpen)}>
           <Icon size={19} strokeWidth={1.6}/><span>{label}</span>
           <ChevronDown className={styles.chevron} size={15} aria-hidden="true"/>
         </button>
         <div id="finance-submenu" hidden={!financeOpen} className={styles.children}>
           <Link href={portalMenuPaths.Finans} className={'nav-item '+(financeActive?'active':'')} aria-current={financeActive?'page':undefined} onClick={onClose}>Ödeme Talebi</Link>
         </div>
       </div>;
     }
     if(permission===OPERATIONS_TRACKING_VIEW){
       return <div key={label} className={styles.finance}>
         <button type="button" className="nav-item" aria-controls="operations-submenu"
           aria-expanded={operationsOpen} onClick={()=>setOperationsExpanded(!operationsOpen)}>
           <Icon size={19} strokeWidth={1.6}/><span>{label}</span>
           <ChevronDown className={styles.chevron} size={15} aria-hidden="true"/>
         </button>
         <div id="operations-submenu" hidden={!operationsOpen} className={styles.children}>
           <Link href={portalMenuPaths.Operasyon} className={'nav-item '+(operationsActive?'active':'')} aria-current={operationsActive?'page':undefined} onClick={onClose}>Araç Takip</Link>
         </div>
       </div>;
     }
     const href=portalRoutes[label];
     const active=path===href||path.startsWith(href+'/');
     return <Link key={label} href={href} className={'nav-item '+(active?'active':'')} aria-current={active?'page':undefined} onClick={onClose}>
       <Icon size={19} strokeWidth={1.6}/><span>{label}</span>
     </Link>;
   })}
 </nav><div className="sidebar-bottom"><Building2 size={42} strokeWidth={.8}/><span>Birlikte<br/>Daha Güçlüyüz</span></div></aside></>;
}
