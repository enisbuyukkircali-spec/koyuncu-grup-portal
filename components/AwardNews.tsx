import type {ReactNode} from 'react';
import Link from 'next/link';
import {ArrowLeft, ArrowRight, CalendarDays} from 'lucide-react';
import type {ContentRow} from '@/lib/content-shared';
import styles from './AwardNews.module.css';

export const awardNewsSlug='windycar-a-economybookings-ten-altin-odul';

function Byline({row}:{row:ContentRow}) {
  const date=new Date(row.publish_at);
  return <div className={styles.byline}>
    <b>WindyCar</b>
    <span><CalendarDays size={15} aria-hidden/>
      <time dateTime={date.toISOString()}>
        {date.toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'2-digit',year:'numeric'})}
      </time>
    </span>
  </div>;
}

function Cover({src}:{src:string|null}) {
  return src ? <div className={styles.photo}>
    <img src={src} width={1200} height={630} alt="Road Heroes 2026, Altın Ödül. WindyCar, Türkiye Şampiyonu. EconomyBookings."/>
  </div> : null;
}

export function AwardNewsCard({row}:{row:ContentRow}) {
  return <Link className={'a-card '+styles.cardlink} href={'/news/'+row.slug}>
    <Cover src={row.cover || row.thumbnail}/>
    <div className={styles.teaser}>
      <Byline row={row}/>
      <h2>{row.title}</h2>
      <p>{row.summary}</p>
      <span className={styles.go}>Haberi oku <ArrowRight size={16} aria-hidden/></span>
    </div>
  </Link>;
}

export function AwardNewsDetail({row,children}:{row:ContentRow;children?:ReactNode}) {
  const paragraphs=String(row.body ?? '').split(/\r?\n+/).filter(p=>p.trim());
  return <>
    <article className={'a-card '+styles.piece}>
      <div className={styles.opening}>
        <Cover src={row.cover || row.thumbnail}/>
        <div className={styles.headline}>
          <Byline row={row}/>
          <h1>{row.title}</h1>
          <p>{row.summary}</p>
        </div>
      </div>
      <div className={styles.story}>
        {paragraphs.map((p,i)=><p key={i}>
          {p.split(/(\b[\d.]+ yorumu\b)/g).map((part,j)=>j%2?<strong key={j}>{part}</strong>:part)}
        </p>)}
      </div>
      {children}
    </article>
    <Link href="/news" className={styles.back}><ArrowLeft size={15} aria-hidden/> Haberlere dön</Link>
  </>;
}
