'use client';

import {useState} from 'react';
import Link from 'next/link';
import {ArrowRight, ChevronLeft, ChevronRight} from 'lucide-react';
import {contentDate, type ContentRow} from '@/lib/content-shared';
import {vehicleProcedureSlug} from '@/lib/vehicle-procedure';
import styles from './HomeAnnouncements.module.css';

function href(row: ContentRow) {
  return '/announcements/' + encodeURIComponent(row.slug);
}

function windyCar(row: ContentRow) {
  return row.slug === vehicleProcedureSlug || row.slug.startsWith('windycar-op-');
}

function category(row: ContentRow) {
  return row.category_name || (row.slug === vehicleProcedureSlug ? 'Rezervasyon' : 'Duyuru');
}

function Published({row}: {row: ContentRow}) {
  return <time dateTime={row.publish_at}>{contentDate(row.publish_at)}</time>;
}

function DesktopNotices({rows}: {rows: ContentRow[]}) {
  const [first, ...more] = rows;
  const image = first.thumbnail || first.cover;
  return <div className={styles.desktop}>
    <div className={styles.byline}>
      <div>
        {image && <img src={image} alt={first.thumbnail ? 'Marka logosu' : windyCar(first) ? 'WindyCar Rental' : ''}
          width={88} height={26} style={first.thumbnail ? {objectFit:'contain',objectPosition:'left center'} : undefined}/>}
        <span>{category(first)}</span>
      </div>
      <Published row={first}/>
    </div>
    <Link className={styles.lead} href={href(first)}>
      <h3>{first.title}</h3>
      {first.summary && <p>{first.summary}</p>}
    </Link>
    {more.length > 0 && <div className={styles.headlines}>
      {more.map(row => <Link key={row.id} href={href(row)}>
        <span>{row.title}</span>
        <ArrowRight size={17} strokeWidth={1.65} aria-hidden/>
      </Link>)}
    </div>}
  </div>;
}

function MobileNotices({rows}: {rows: ContentRow[]}) {
  const [index, setIndex] = useState(0);
  const current = rows[index];
  const move = (step: number) => setIndex(i => (i + step + rows.length) % rows.length);

  return <div className={styles.mobile}>
    <div aria-live="polite" aria-atomic="true">
      <div className={styles.meta}>
        {current.thumbnail
          ? <><img src={current.thumbnail} alt="Marka logosu" width={76} height={22} style={{objectFit:'contain',verticalAlign:'middle'}}/> · </>
          : windyCar(current) && <><b>WindyCar</b> · </>}
        {category(current)} · <Published row={current}/>
      </div>
      <Link className={styles.lead} href={href(current)}>
        <h3>{current.title}</h3>
        {current.summary && <p>{current.summary}</p>}
      </Link>
    </div>
    <div className={styles.actions}>
      <Link href={href(current)} aria-label={'Duyuruyu oku · ' + current.title}>
        Duyuruyu oku <ArrowRight size={17} strokeWidth={1.65} aria-hidden/>
      </Link>
      {rows.length > 1 && <div className={styles.pager}>
        <button type="button" aria-label="Önceki duyuru" onClick={() => move(-1)}>
          <ChevronLeft size={18} aria-hidden/>
        </button>
        <span>{index + 1} / {rows.length}</span>
        <button type="button" aria-label="Sonraki duyuru" onClick={() => move(1)}>
          <ChevronRight size={18} aria-hidden/>
        </button>
      </div>}
    </div>
  </div>;
}

export default function HomeAnnouncements({rows, title}: {rows: ContentRow[]; title: string}) {
  return <section className="panel announcements" id="duyurular" aria-labelledby="home-notices-title">
    <div className="section-title">
      <h2 id="home-notices-title">{title}</h2>
      <Link className="text-link" href="/announcements">Tümünü Gör <ArrowRight size={13} aria-hidden/></Link>
    </div>
    {rows.length ? <>
      <DesktopNotices rows={rows}/>
      <MobileNotices key={rows.map(row => row.id).join(',')} rows={rows}/>
    </> : <p className="content-dashboard-empty">Şu anda görüntüleyebileceğiniz duyuru bulunmuyor.</p>}
  </section>;
}
