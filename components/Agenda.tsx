'use client';
import {useEffect,useState,useRef} from 'react';
import Link from 'next/link';
import {ChevronLeft,ChevronRight,ArrowRight} from 'lucide-react';
import {AgendaData,AgendaItem,agendaForDay,localTime} from '@/lib/meeting-shared';
export default function Agenda({initial,compact=false}:{initial:AgendaData;compact?:boolean}){const [selected,setSelected]=useState(initial.date),[month,setMonth]=useState(initial.date.slice(0,7)),[data,setData]=useState(initial),[error,setError]=useState(''),[loading,setLoading]=useState(false);const key=compact?selected:month,loaded=useRef(key);useEffect(()=>{if(loaded.current===key)return;const control=new AbortController();setLoading(true);setError('');fetch('/api/meetings/agenda?'+(compact?'date='+selected:'month='+month),{signal:control.signal,cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error||'Ajanda yüklenemedi.');setData(d);loaded.current=key;}).catch(e=>{if(e.name!=='AbortError')setError(e.message);}).finally(()=>{if(!control.signal.aborted)setLoading(false);});return()=>control.abort();},[key,compact]);const first=new Date(month+'-01T12:00:00Z'),title=first.toLocaleDateString('tr-TR',{month:'long',year:'numeric',timeZone:'UTC'}),offset=(first.getUTCDay()+6)%7,days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate(),rows=agendaForDay(data.rows,selected,data.timezone);function shift(n:number){const d=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+n,1)).toISOString().slice(0,10);setMonth(d.slice(0,7));setSelected(d);}
function moveDay(delta:number) {
 const date=new Date(selected+'T12:00:00Z');
 date.setUTCDate(date.getUTCDate()+delta);
 const next=date.toISOString().slice(0,10);
 setSelected(next);
 setMonth(next.slice(0,7));
}
const weekday=(new Date(selected+'T12:00:00Z').getUTCDay()+6)%7;
const week=compact&&<div className="phone-week">
 <div className="week-controls">
   <button aria-label="Önceki hafta" onClick={()=>moveDay(-7)}><ChevronLeft size={16}/></button>
   <Link href="/calendar" aria-label={title+' · Ajandamı aç'}>{title}</Link>
   <button aria-label="Sonraki hafta" onClick={()=>moveDay(7)}><ChevronRight size={16}/></button>
 </div>
 <div className="week-days">{['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map((name,i)=>{
   const date=new Date(selected+'T12:00:00Z');
   date.setUTCDate(date.getUTCDate()+i-weekday);
   return <button key={name} aria-label={date.toLocaleDateString('tr-TR',{dateStyle:'full',timeZone:'UTC'})}
     onClick={()=>moveDay(i-weekday)} aria-pressed={weekday===i}><span>{name}</span>{date.getUTCDate()}</button>;
 })}</div>
</div>;
function item(r:AgendaItem){return <Link className={'meeting '+(r.kind==='LEAVE'?'agenda-leave':r.kind==='EVENT'?'purple':'agenda-meeting')} href={r.link} key={r.kind+r.id}><span>{r.kind==='LEAVE'?(r.part==='AM'?'İzinli · Sabah':r.part==='PM'?'İzinli · Öğleden sonra':'İzinli'):localTime(r.start_at,data.timezone)+' – '+localTime(r.end_at,data.timezone)}</span><strong>{r.title}</strong><small>{r.kind==='MEETING'?'Toplantı · ':r.kind==='EVENT'?'Etkinlik · ':r.kind==='TRAINING'?'Eğitim · ':''}{r.venue}</small></Link>;}
return <section className={compact?'panel agenda':'a-card calendar-page'}>{compact?<div className="section-title"><h2>Ajandam</h2><Link className="text-link" href="/calendar">Tümünü Gör <ArrowRight size={13}/></Link></div>:<p>Saat dilimi: {data.timezone} · <Link href="/meeting-rooms">Toplantı odası ayırt</Link></p>}{week}<div className="agenda-grid"><div className="calendar"><div className="calendar-title"><button aria-label="Önceki ay" onClick={()=>shift(-1)}><ChevronLeft size={12}/></button><b>{title}</b><button aria-label="Sonraki ay" onClick={()=>shift(1)}><ChevronRight size={13}/></button></div><div className="calendar-days">{['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map(d=><span key={d}>{d}</span>)}{Array.from({length:offset},(_,i)=><span key={'empty'+i}/>)}{Array.from({length:days},(_,i)=>{const day=month+'-'+String(i+1).padStart(2,'0'),count=compact?0:agendaForDay(data.rows,day,data.timezone).length;return <button key={day} aria-label={`${i+1} ${title}${count?' · '+count+' kayıt':''}`} aria-pressed={selected===day} className={selected===day?'selected':''} onClick={()=>setSelected(day)}>{i+1}{count>0&&<small className="agenda-dot">{count}</small>}</button>;})}</div></div><div className="meetings" aria-live="polite" aria-busy={loading}>{error?<p role="alert">{error}</p>:loading?<p className="empty-agenda">Yükleniyor…</p>:rows.length?rows.map(item):<p className="empty-agenda">{selected.split('-').reverse().join('.')}<br/><br/>Gösterilecek kayıt yok.</p>}</div></div></section>;}
