'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Search,ArrowRight,ChevronRight} from 'lucide-react';
import {Person,DirectoryData,Birthday,shortDate,directoryQuery} from '@/lib/directory-shared';
export function PersonPhoto({person}:{person:{photo:string|null;name:string}}){return person.photo?<img src={person.photo} alt={person.name} width={42} height={42}/>:<span className="directory-avatar">{person.name.split(' ').map(s=>s[0]).slice(0,2).join('')}</span>;}
export function Absence({person}:{person:Person}){const a=person.absence;if(!a)return null;return <div className="person-absence"><strong>Ofis Dışında{a.leave_type?' · '+a.leave_type:''}</strong><small>{a.from?shortDate(a.from)+' – ':''}{shortDate(a.until)} tarihine kadar · Dönüş: {shortDate(a.return_date)}</small>{a.backup&&<small>Yerine Bakan: <Link href={'/directory/'+a.backup.id}>{a.backup.name}</Link>{a.backup.job_title?' · '+a.backup.job_title:''}</small>}</div>;}
export function PersonCards({rows}:{rows:Person[]}){return <div className="people-grid">{rows.length?rows.map(p=><article className="person" key={p.id} style={{minWidth:0,overflowWrap:"anywhere"}}><Link className="person-top" href={'/directory/'+p.id}><PersonPhoto person={p}/><div style={{minWidth:0}}><h3 style={{whiteSpace:"normal"}}>{p.name}</h3><small>{p.job_title||'—'}<br/>{p.department||''}</small></div><ChevronRight size={13}/></Link><div className="person-contact" style={{whiteSpace:"normal"}}><span>{p.company||''}</span></div><div className="person-contact" style={{whiteSpace:"normal"}}><span>{[p.location,p.unit].filter(Boolean).join(' · ')}</span></div><Absence person={p}/></article>):<p className="no-results">Aramanızla eşleşen kişi bulunamadı.</p>}</div>;}

type Filters=Record<string,string>;
type Options=Record<string,{id:string;name:string}[]>;
type Results=DirectoryData&{birthdays?:Birthday[]};
type ResponseState={key:string;result?:Results;error?:string};

function DirectoryBirthdays({rows}:{rows:Birthday[]}){
  return <div className="birthday-strip"><h3>🎂 Doğum Günleri</h3>
    <div>{rows.map(p=><Link href={'/directory/'+p.id} key={p.id}>
      <PersonPhoto person={p}/>
      <span><b>{p.days_away===0?'Bugün':shortDate(`2000-${String(p.month).padStart(2,'0')}-${String(p.day).padStart(2,'0')}`)}</b>
        <strong>{p.name}</strong><small>{p.job_title}</small></span>
    </Link>)}</div>
  </div>;
}

export default function Directory({initial,compact=false,filters={}}:{initial?:DirectoryData;compact?:boolean;filters?:Filters}){
  const [fields,setFields]=useState<Filters>(filters);
  const [options,setOptions]=useState<Options>({});
  const [optionsFailed,setOptionsFailed]=useState(false);
  const query=directoryQuery(fields.q??'');
  const params=new URLSearchParams({...fields,q:query});
  const key=params.toString();
  const [response,setResponse]=useState<ResponseState|null>(()=>initial&&query?{key,result:initial}:null);
  const current=query&&response?.key===key?response:null;

  useEffect(()=>{
    // Only filter metadata, never people, is requested when the form is empty.
    const controller=new AbortController();
    fetch('/api/directory/options',{signal:controller.signal,cache:'no-store'}).then(async r=>{
      if(!r.ok)throw Error();
      const result=await r.json();
      if(!controller.signal.aborted)setOptions(result);
    }).catch(()=>{if(!controller.signal.aborted)setOptionsFailed(true);});
    return ()=>controller.abort();
  },[]);

  useEffect(()=>{
    if(!query||current)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      const search=new URLSearchParams(key);
      if(compact){
        search.set('compact','1');
        search.set('birthdays','1');
      }
      try{
        const r=await fetch('/api/directory?'+search,{signal:controller.signal,cache:'no-store'});
        const result=await r.json();
        if(!r.ok)throw Error(result.error||'Rehber yüklenemedi.');
        if(!controller.signal.aborted)setResponse({key,result});
      }catch(error){
        if(!controller.signal.aborted)setResponse({key,error:error instanceof Error?error.message:'Rehber yüklenemedi.'});
      }
    },220);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[key,query,compact,current]);

  function change(field:string,value:string){
    setResponse(null);
    setFields(previous=>{
      const next={...previous};
      delete next.page;
      if(value)next[field]=value;
      else delete next[field];
      return next;
    });
  }
  const input=<input type="search" name="q" aria-label="İletişim rehberinde ara"
    placeholder="Ad, soyad veya departman · En az 3 harf" maxLength={100}
    autoComplete="off" value={fields.q??''} onChange={e=>change('q',e.target.value)}/>;
  const select=(name:string,label:string,group:string)=>
    <select aria-label={label} name={name} value={fields[name]??''} onChange={e=>change(name,e.target.value)}>
      <option value="">{compact?'Tüm Departmanlar':'Tümü'}</option>
      {options[group]?.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
    </select>;
  const filter=(name:string,label:string,group:string)=>
    <label className="a-field"><span>{label}</span>{select(name,label,group)}</label>;
  const result=current?.result;
  const pageHref=(page:number)=>'/directory?'+new URLSearchParams({...fields,q:query,page:String(page)});
  return <section className={compact?'panel directory':'directory-page'} id={compact?'rehber':undefined}>
    {compact?<div className="directory-head">
      <h2>İletişim Rehberi</h2>
      <label className="directory-search"><Search size={16}/>{input}</label>
      {select('department_id','Departman filtresi','departments')}
      <Link className="text-link" prefetch={false} href={query?'/directory?'+key:'/directory'}>
        {result&&result.total>result.rows.length?'Tümünü Gör ('+result.total+')':'Rehberi Aç'} <ArrowRight size={12}/>
      </Link>
    </div>:<div className="a-card a-filters" role="search" aria-label="Rehberde ara">
      <label className="a-field"><span>Ara</span>{input}</label>
      {filter('company_id','Şirket','companies')}
      {filter('location_id','Lokasyon','locations')}
      {filter('department_id','Departman','departments')}
      {filter('unit_id','Birim','units')}
      <Link href="/directory" onClick={()=>{setFields({});setResponse(null);}}>Temizle</Link>
    </div>}
    {query&&<>
      {optionsFailed&&<p role="alert">Filtre seçenekleri yüklenemedi.</p>}
      {current?.error?<p role="alert">{current.error}</p>:result?
        <div aria-live="polite">
          <PersonCards rows={result.rows}/>
          {!compact&&result.total>0&&<div className="a-pagination">
            <span>{result.total} kişi · Sayfa {result.page}</span>
            {result.page>1&&<Link href={pageHref(result.page-1)}>← Önceki</Link>}
            {result.page*result.size<result.total&&<Link href={pageHref(result.page+1)}>Sonraki →</Link>}
          </div>}
          {compact&&!!result.birthdays?.length&&<DirectoryBirthdays rows={result.birthdays}/>}
        </div>:<p className="no-results" role="status">Aranıyor…</p>}
    </>}
  </section>;
}
