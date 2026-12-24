'use client';
import './bulletin.css';
import './bulletin-mobile.css';
import PortalHeader from './PortalHeader';
import './bulletin-sections.css';
import {useState,useCallback,useEffect} from 'react';
import {usePathname} from 'next/navigation';
import Link from 'next/link';
import {ChevronRight} from 'lucide-react';
import {Identity} from '@/lib/permissions';
import PortalSidebar,{portalRoutes} from './PortalSidebar';
export default function PortalFrame({actor,children}:{actor:Identity;children:React.ReactNode}){const path=usePathname(),[open,setOpen]=useState(false),close=useCallback(()=>setOpen(false),[]);useEffect(()=>setOpen(false),[path]);const label=Object.entries(portalRoutes).find(([,r])=>r!=='/requests/new'&&(path===r||path.startsWith(r+'/')))?.[0]??({'/notifications':'Bildirimler','/meeting-rooms':'Toplantı Odaları','/orientation':'Oryantasyon','/approvals':'Onaylarım','/news':'Haberler','/brand-center':'Marka Merkezi','/asset-handover':'Teslim ve İade','/search':'Arama','/training':'Eğitimlerim'} as Record<string,string>)[ '/'+path.split('/')[1]]??'Çalışan Portalı';return <div className="portal portal-inner bulletin"><PortalSidebar actor={actor} open={open} onClose={close}/><div className="workspace"><PortalHeader actor={actor} open={open} onOpen={()=>setOpen(true)}/><div className="portal-breadcrumb"><Link href="/">Koyuncu Grup</Link><ChevronRight size={13}/><span>{label}</span><small>ÇALIŞAN PORTALI</small></div><div className="portal-page-body" data-section={path.split('/')[1]}>{children}</div><footer className="portal-page-footer">Koyuncu Grup <span>Birlikte daha güçlüyüz.</span></footer></div></div>;}
