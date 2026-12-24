import {OperationDetail} from './OperationDetail';
import {OperationList} from './OperationList';
import {parseOperation,type OperationRegister,type OperationSummary} from '@/lib/operation-procedure';
import {awardNewsSlug,AwardNewsCard,AwardNewsDetail} from './AwardNews';
import {vehicleProcedureSlug} from '@/lib/vehicle-procedure';
import {ProcedureCard,ProcedureBody} from './VehicleProcedure';
import AcknowledgeButton from './AcknowledgeButton';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requireIdentity} from '@/lib/auth';
import {publicContentList,publicContentDetail,visibleOperationPosts} from '@/lib/content';
import {ContentKind,contentNames,portalContentPermission,contentDate,contentTime} from '@/lib/content-shared';
import {AppError} from '@/lib/security';
import ProfileMenu from './ProfileMenu';
import ParticipationButton from './ParticipationButton';
export default async function PortalContent({kind,slug,searchParams}:{kind:ContentKind;slug?:string;searchParams?:Record<string,string|string[]|undefined>}){const actor=await requireIdentity(portalContentPermission[kind]);let item,list;try{if(slug)item=await publicContentDetail(actor,kind,slug);else{const params=new URLSearchParams();for(const k of ['q','page'])if(typeof searchParams?.[k]==='string')params.set(k,searchParams[k] as string);list=await publicContentList(actor,kind,params);}}catch(e){if(e instanceof AppError&&e.status===404)notFound();throw e;}
 if(kind==='announcements'){
   const doc=item?.slug.startsWith('windycar-op-')?parseOperation(item.body):null;
   if(list||(doc&&item)){
     const posts=await visibleOperationPosts(actor);
     const visible=posts.map(({slug,title,body})=>({slug,title,doc:parseOperation(body),text:body.split('\n\nSimgeler • ')[0]}))
       .filter(p=>p.doc!==null);
     const catalog:OperationRegister={};
     for(const post of visible)Object.assign(catalog,post.doc?.register);
     if(doc&&item){
       const index=visible.findIndex(p=>p.slug===item.slug);
       const links=doc.related.flatMap(slug=>{
         const match=visible.find(p=>p.slug===slug);
         return match?[{slug,title:match.title}]:[];
       });
       return <main className="admin-content" style={{maxWidth:1150,margin:'auto'}}>
         <OperationDetail row={item} doc={doc} links={links} previous={visible[index-1]?.slug}
           next={index>=0?visible[index+1]?.slug:undefined} hasReport={!!catalog[doc.ref]}/>
         {item.acknowledgement_required&&<AcknowledgeButton kind={kind} slug={item.slug} revision={item.acknowledgement_revision} acknowledged={!!item.acknowledged_at}/>}
       </main>;
     }
     if(list){
       const rows:OperationSummary[]=list.rows.map(({id,title,slug,summary,category_name,publish_at,cover,thumbnail})=>{
         const match=visible.find(p=>p.slug===slug);
         return {id,title,slug,summary,category_name,publish_at,thumbnail,cover:thumbnail?null:cover,operation:!!match,
           cat:match?.doc?.cat,ref:match?.doc?.ref,text:match?.text};
       });
       const register=typeof searchParams?.register==='string'?searchParams.register:'';
       const query=typeof searchParams?.q==='string'?searchParams.q:'';
       return <main className="admin-content" style={{maxWidth:1150,margin:'auto'}}>
         <OperationList key={JSON.stringify([register,query,list.page])} rows={rows} register={catalog}
           initialRegister={register} query={query} page={list.page} total={list.total}/>
       </main>;
     }
   }
 }
 return <div><header className="admin-header"><Link className="a-link" href="/">← Çalışan Portalı</Link><ProfileMenu actor={actor}/></header><main className="admin-content" style={{maxWidth:1150,margin:'auto'}}>
{kind==='news'&&item?.slug===awardNewsSlug
  ? <AwardNewsDetail row={item}/>
  : <><div className="admin-heading"><h1>{item?.title??contentNames[kind]}</h1>{item&&<Link href={'/'+kind}>← {contentNames[kind]}</Link>}</div>{item?<article className="a-card">{kind==='announcements'&&item.slug===vehicleProcedureSlug?<ProcedureBody row={item}/>:<>{kind==='announcements'&&item.thumbnail&&<img src={item.thumbnail} alt="Marka logosu" style={{display:'block',width:150,maxWidth:'100%',height:46,objectFit:'contain',objectPosition:'left center',marginBottom:16}}/>}{item.cover&&<img className="content-cover" src={item.cover} alt={item.title}/>}<p>{item.category_name} · {contentDate(item.publish_at)} · {item.author_name}</p><p>{item.summary}</p>{kind==='events'&&<div className="a-card"><p>{contentDate(item.event_start)} {contentTime(item.event_start)} — {contentDate(item.event_end)} {contentTime(item.event_end)}</p><p>{item.venue}</p>{item.online&&item.online_url&&<a href={item.online_url} target="_blank" rel="noopener noreferrer">Online Etkinlik Bağlantısı</a>}{item.capacity&&<p>Kapasite: {item.capacity}</p>}{item.rsvp_deadline&&<p>Son Katılım: {contentDate(item.rsvp_deadline)} {contentTime(item.rsvp_deadline)}</p>}{item.participation_required&&<ParticipationButton slug={item.slug} attending={item.attending} disabled={new Date(item.event_start!).getTime()<=Date.now()||!!item.rsvp_deadline&&new Date(item.rsvp_deadline).getTime()<Date.now()}/>}</div>}<div className="content-body">{item.body}</div></>}{item.acknowledgement_required&&<AcknowledgeButton kind={kind} slug={item.slug} revision={item.acknowledgement_revision} acknowledged={!!item.acknowledged_at}/>}{kind==='documents'&&<p><a className="a-primary" href={'/api/content/documents/'+item.slug+'/download'}>Dosyayı İndir · {item.file_name} · v{item.version}</a></p>}</article>:<><form className="a-filters" method="GET"><input aria-label="İçerik ara" name="q" placeholder="Başlık veya özette ara" defaultValue={typeof searchParams?.q==='string'?searchParams.q:''}/><button className="a-button">Ara</button></form><div className="content-cards">{list?.rows.map(row=>
  kind==='news'&&row.slug===awardNewsSlug ? <AwardNewsCard row={row} key={row.id}/> :
  kind==='announcements'&&row.slug===vehicleProcedureSlug?<ProcedureCard row={row} key={row.id}/>:<Link className="a-card" key={row.id} href={'/'+kind+'/'+row.slug}>{(row.thumbnail||row.cover)&&<img className="content-cover" src={row.thumbnail||row.cover!} alt={row.title}/>}<small>{row.category_name} · {contentDate(row.publish_at)}</small><h2>{row.title}</h2><p>{row.summary}</p>{kind==='events'&&<p>{contentDate(row.event_start)} {contentTime(row.event_start)} · {row.venue}</p>}{kind==='documents'&&<small>Versiyon {row.version}</small>}</Link>)}</div>{!list?.rows.length&&<p className="a-empty">Görüntüleyebileceğiniz içerik bulunmuyor.</p>}<div className="a-actions">{list&&list.page>1&&<Link className="a-button" href={'/'+kind+'?'+new URLSearchParams({page:String(list.page-1),q:String(searchParams?.q??'')})}>Önceki</Link>}<span>{list?.total??0} kayıt · Sayfa {list?.page??1}</span>{list&&list.page*20<list.total&&<Link className="a-button" href={'/'+kind+'?'+new URLSearchParams({page:String(list.page+1),q:String(searchParams?.q??'')})}>Sonraki</Link>}</div></>}</>}
</main></div>}
