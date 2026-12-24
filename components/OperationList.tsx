'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Files, FileSpreadsheet, Search } from 'lucide-react';
import type { OperationSummary, OperationRegister } from '@/lib/operation-procedure';
import { contentDate } from '@/lib/content-shared';
import s from './OperationList.module.css';

type Props = {
  rows: OperationSummary[];
  register: OperationRegister;
  initialRegister?: string;
  query: string;
  page: number;
  total: number;
};

const home = '/announcements';
const recordLink = (slug: string) => home + '/' + encodeURIComponent(slug);
const registerLink = (value: string) => home + '?register=' + encodeURIComponent(value);
const category = (item: OperationSummary) => item.cat || item.category_name || 'Genel';
const isShort = (item: OperationSummary) => item.operation && item.ref === '02';

function fold(text: string) {
  return text.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim();
}
function matches(parts: unknown[], search: string) {
  if (!search.trim()) return true;
  const value = fold(parts.join(' '));
  return fold(search).split(' ').every(word => value.includes(word));
}

function SearchBox({ value, onChange, placeholder, global = false }: {
  value: string; onChange: (value: string) => void; placeholder: string; global?: boolean;
}) {
  const field = <label className={s.search}>
    <Search aria-hidden size={18} strokeWidth={1.7}/>
    <input type="search" name="q" maxLength={120} placeholder={placeholder} aria-label={placeholder}
      value={value} onChange={e => onChange(e.currentTarget.value)}/>
  </label>;
  return global
    ? <form className={s.form} method="get" action={home}>{field}<button type="submit">Tümünde ara</button></form>
    : field;
}

function RecordLink({ row, featured }: { row: OperationSummary; featured: boolean }) {
  const date = <time dateTime={row.publish_at}>{contentDate(row.publish_at)}</time>;
  const code = row.ref ? 'OP-P' + row.ref : 'Prosedür';
  return <Link href={recordLink(row.slug)} prefetch={false} className={featured ? s.lead : s.entry}>
    {featured
      ? <div className={s.brand}>{row.cover && <img alt="" src={row.cover}/>}<span>{category(row)}</span></div>
      : <div className={s.meta}>
        <b>{category(row)}</b>
        {row.operation && <span>{code}{isShort(row) && ' · Kısa taslak'}</span>}
        {date}
      </div>}
    <div>
      {featured && <div className={s.tags}><b>{code}</b>{date}</div>}
      <h2>{row.title}</h2>
      <p>{row.summary}</p>
      {featured && <span className={s.link}>Duyuruyu oku <ArrowRight size={17} aria-hidden/></span>}
    </div>
    {!featured && <ArrowRight size={19} aria-hidden/>}
  </Link>;
}

function Announcements({ rows, query, page, total, register }: Props) {
  const [term, setTerm] = useState(query);
  const [choice, choose] = useState('');
  const tabs = Array.from(new Set(rows.map(category)));
  const showServerSearch = total > rows.length || page > 1 || !!query;
  const selected = rows.filter(row => (!choice || choice === category(row)) &&
    (term === query || matches([row.title, row.summary, category(row), row.ref && 'OP-P' + row.ref, row.text,
      isShort(row) ? 'Kısa taslak' : row.operation ? 'Prosedür' : ''], term)));
  const featured = !choice && !term && page === 1 && selected.find(row => row.operation && !isShort(row));
  const pageLink = (n: number) => home + '?' + new URLSearchParams({page: String(n), q: query}).toString();
  return <>
    <div className={s.head}>
      <h1>Duyurular</h1>
      {Object.keys(register).length > 0 && <Link prefetch={false} className={s.link} href={registerLink('p')}>
        <FileSpreadsheet size={18} aria-hidden/>Operasyon rapor ve prosedür listesi
      </Link>}
    </div>
    <div className={s.filters}>
      <div role="group" aria-label="Duyuru kategorileri" className={s.tabs}>
        {['', ...tabs].map(tab => <button key={tab} type="button" aria-pressed={tab === choice}
          onClick={() => choose(tab)}>{tab || 'Tümü'}</button>)}
      </div>
      <SearchBox value={term} onChange={setTerm} global={showServerSearch}
        placeholder={showServerSearch ? 'Bu sayfada ara' : 'Duyurularda ara'}/>
    </div>
    {query && <Link className={s.clear} href={home}>Tüm duyurulara dön</Link>}
    <div className={s.entries}>
      {selected.map(row => <RecordLink key={row.id} row={row} featured={featured === row}/>)}
    </div>
    {selected.length === 0 && <div className={s.empty} role="status">
      <p>{choice || term ? 'Aramanızla eşleşen duyuru bulunamadı.' : 'Görüntüleyebileceğiniz duyuru bulunmuyor.'}</p>
      {query || page > 1 ? <Link href={home}>Filtreleri temizle</Link> :
        (choice || term) && <button type="button" onClick={() => {setTerm(''); choose('');}}>Filtreleri temizle</button>}
    </div>}
    <div className={s.pager}>
      {page > 1 && <Link href={pageLink(page - 1)}>Önceki</Link>}
      <span aria-live="polite">{choice || term !== query ? selected.length + ' sonuç' : total + ' duyuru'}
        {(page > 1 || total > 20) && ' · Sayfa ' + page}</span>
      {page * 20 < total && <Link href={pageLink(page + 1)}>Sonraki</Link>}
    </div>
  </>;
}

function Directory({ rows, register, initialRegister = 'p' }: Props) {
  const [term, setTerm] = useState('');
  const mode = initialRegister.startsWith('r') ? 'r' : 'p';
  const active = initialRegister.split('-')[1];
  const anchor = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (active) anchor.current?.scrollIntoView({block:'center'});
  }, [active, mode]);
  const keys = Object.keys(register).sort();
  const found = keys.filter(id => matches([...Object.values(register[id][mode]), register[id].p.code, register[id].r.code], term));
  return <>
    <Link className={s.back} href={home}><ArrowLeft size={17} aria-hidden/>Tüm duyurular</Link>
    <div className={s.head}><h1>Operasyon rapor ve prosedür listesi</h1></div>
    <p className={s.intro}>Sorumlu birimleri, takip sıklığını ve ilgili kayıtları görmek için başlığı açın.</p>
    <div className={s.filters}>
      <nav aria-label="Kayıt türü" className={s.tabs}>
        <Link href={registerLink('p')} aria-current={mode === 'p' ? 'page' : undefined}>Prosedürler ({keys.length})</Link>
        <Link href={registerLink('r')} aria-current={mode === 'r' ? 'page' : undefined}>Raporlar ({keys.length})</Link>
      </nav>
      <SearchBox value={term} onChange={setTerm} placeholder="Kod, konu veya birim ara"/>
    </div>
    <div className={s.catalog}>
      {found.map(id => {
        const record = register[id][mode];
        const otherMode = mode === 'p' ? 'r' : 'p';
        const paired = register[id][otherMode];
        const item = rows.find(row => row.operation && row.ref === id);
        return <details key={id} ref={active === id ? anchor : undefined} open={active === id}>
          <summary><span>{record.code}</span><strong>{record.name}</strong><small>{record.freq}</small><ChevronDown size={18} aria-hidden/></summary>
          <div className={s.spec}>
            <p>{record.content}</p>
            <p><b>Sorumlu</b> · {record.owner}</p>
            <p><b>Birim</b> · {record.department}</p>
            <p><b>Dağıtım</b> · {record.share}</p>
            <Link prefetch={false} className={s.link} href={registerLink(otherMode + '-' + id)}>
              <Files size={16} aria-hidden/>{paired.code} · {paired.name}
            </Link>
            {item && <Link prefetch={false} className={s.link} href={recordLink(item.slug)}>
              <ArrowRight size={16} aria-hidden/>{isShort(item) ? 'Kısa taslağı aç' : 'Duyuruyu oku'}
            </Link>}
          </div>
        </details>;
      })}
      {found.length === 0 && <div className={s.empty} role="status">
        <p>Aramanızla eşleşen kayıt bulunamadı.</p>
        {term && <button type="button" onClick={() => setTerm('')}>Aramayı temizle</button>}
      </div>}
    </div>
  </>;
}

export function OperationList(props: Props) {
  return <div className={s.surface}>{props.initialRegister && /^[pr](-\d{2})?$/.test(props.initialRegister)
    ? <Directory {...props} key={props.initialRegister}/>
    : <Announcements {...props} key={props.page + '-' + props.query}/>}</div>;
}
