'use client';
import './bulletin.css';
import './bulletin-mobile.css';
import './plaza-hero.css';
import PortalHeader from './PortalHeader';
import Directory from './Directory';
import PortalSidebar from './PortalSidebar';
import Agenda from './Agenda';
import {AgendaData} from '@/lib/meeting-shared';
import DashboardSuggestions from './DashboardSuggestions';
import {EngagementSummary,emptyEngagement} from '@/lib/engagement-shared';
import {useState} from 'react';
import {MarketStrip,WeatherCard,useDashboardData} from './DashboardLiveData';
import {useRouter} from 'next/navigation';
import {EventBlock,NewsBlock} from './DashboardContentBlocks';
import HomeAnnouncements from './HomeAnnouncements';
import {DashboardContent,contentDate,homepageDefaults} from '@/lib/content-shared';
import AssetCards from './AssetCards';
import type {AssetSummary} from '@/lib/inventory-shared';
import Image from 'next/image';
import {Identity,can} from '@/lib/permissions';
import {ArrowRight, CalendarDays, ChevronRight, Files, Laptop} from 'lucide-react';

const plazaImage='/images/hero/hunko-plaza-mavi-saat.webp';

function Photo({src,alt,className='',priority=false}:{src:string,alt:string,className?:string,priority?:boolean}){return <Image src={src} alt={alt} fill sizes="(max-width: 720px) 90vw, 40vw" className={className} priority={priority}/>}
function SectionTitle({title,onClick}:{title:string,onClick:()=>void}){return <div className="section-title"><h2>{title}</h2><button className="text-link" onClick={onClick}>Tümünü Gör <ArrowRight size={13}/></button></div>}
export default function Dashboard({actor,assets,content,counts={requests:0,approvals:0},engagement=emptyEngagement,agendaData}:{actor:Identity;assets:AssetSummary;content:DashboardContent;counts?:{requests:number;approvals:number};engagement?:EngagementSummary;agendaData?:AgendaData}){
 const liveData=useDashboardData(actor.id);
 const router=useRouter();
 const home=content.homepage;
 // Keep custom images selected in the homepage editor.
 const plaza=home.hero_active && (!home.hero_image || home.hero_image===homepageDefaults.hero_image || home.hero_image===plazaImage);
 const now=new Date();
 const greeting=home.hero_title.replaceAll('{ad}',actor.first_name);
 const wave=greeting.match(/\s*👋\uFE0F?\s*$/u);
 const [sidebar,setSidebar]=useState(false);
 const summary=[
   {label:'Taleplerim',count:counts.requests,subtitle:'Açık Talep',Icon:Files,color:'blue',href:'/requests'},
   {label:'Zimmetlerim',count:assets.total,subtitle:'Aktif Zimmet',Icon:Laptop,color:'blue',href:'/my-assets'},
   {label:'Yaklaşan Etkinlikler',count:content.upcomingEventCount??content.events.length,subtitle:'Yaklaşan',Icon:CalendarDays,color:'orange',href:'/events'},
 ];
 return <div id="top" className="portal bulletin">
 <PortalSidebar actor={actor} open={sidebar} onClose={()=>setSidebar(false)}/>
 <div className="workspace"><PortalHeader actor={actor} open={sidebar} onOpen={()=>setSidebar(true)} initialUnread={engagement.unread} market={<MarketStrip data={liveData}/>}/>
 <main className="dashboard"><div className="main-column">
 <section className={plaza?'hero plaza-hero':'hero'} aria-labelledby={home.hero_active?'welcome':undefined}>
  {home.hero_active && (plaza
   ? <div className="plaza-photo"><Photo src={plazaImage} alt="Hunko Plaza" priority/></div>
   : <Photo src={home.hero_image} alt="Koyuncu Grup merkez binası" priority/>)}
  <div className="hero-shade"/>
  {home.hero_active && <div className="welcome">
   <b>{contentDate(now.toISOString())}{!plaza && <span className="phone-only"> {now.toLocaleDateString('tr-TR',{weekday:'long',timeZone:'Europe/Istanbul'})}</span>}</b>
   <h1 id="welcome">{wave ? <>{greeting.slice(0,wave.index)}<span className="welcome-wave">{wave[0]}</span></> : greeting}</h1>
   <p>{home.hero_subtitle}</p>
  </div>}
  <WeatherCard data={liveData} plaza={plaza}/>
 </section>
 <section className="summary" aria-label="Özet bilgiler">
   {summary.map(({label,count,subtitle,Icon,color,href})=>
     <button className="summary-card" key={label} onClick={()=>router.push(href)}>
       <div className={'summary-icon '+color}><Icon size={32}/></div>
       <div><h3>{label}</h3><strong>{count}</strong><small>{subtitle}{href==='/events'&&<span className="phone-only"> Etkinlik</span>}</small></div>
       <ChevronRight size={16}/>
     </button>
   )}
 </section>
 <div className="middle-grid">{can(actor,'portal.assets.view')&&<section className="panel assets" id="zimmet"><SectionTitle title="Zimmetlerim" onClick={()=>router.push('/my-assets')}/><AssetCards rows={assets.rows}/></section>}
 {can(actor,'calendar.view_own')&&agendaData&&<Agenda initial={agendaData} compact/>}
 {can(actor,'portal.announcements.view')&&<HomeAnnouncements rows={content.announcements} title={home.announcements_title}/>}
 {can(actor,'portal.events.view')&&<EventBlock rows={content.events} title={home.events_title}/>}</div>
 {can(actor,'portal.directory.view')&&can(actor,'directory.view')&&<Directory compact/>}</div>
 <aside className="right-column"><section className="office-banner">{home.corporate_active&&<><Photo src={home.corporate_image||'/images/hero/lounge.webp'} alt="Koyuncu Grup kurumsal görseli" priority/><div className="office-shade"/><blockquote style={{whiteSpace:'pre-line'}}>{home.corporate_quote}<cite>{home.corporate_caption}</cite></blockquote></>}</section>
 {can(actor,'suggestions.view_own')&&<DashboardSuggestions data={engagement} canCreate={can(actor,'suggestions.create')}/>}
 {can(actor,'portal.communications.view')&&<NewsBlock rows={content.news} title={home.news_title}/>}</aside></main></div>
 </div>
}
