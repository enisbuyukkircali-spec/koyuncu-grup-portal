import Link from 'next/link';
import {
  ArrowLeft, ArrowUpRight, CalendarDays, CalendarCheck2, Camera, CarFront,
  CheckSquare, ChevronLeft, ChevronRight, ClipboardCheck, Clock3, FileClock,
  FilePenLine, Files, FileSpreadsheet, IdCard, Info, KeyRound, ListChecks,
  Mail, MessageSquareText, MonitorCheck, PhoneCall, ReceiptText, ScanLine,
  Stamp, Tablet, TriangleAlert, Wrench, type LucideIcon,
} from 'lucide-react';
import type {ContentRow} from '@/lib/content-shared';
import type {OperationDoc} from '@/lib/operation-procedure';
import {OperationChecks, PrintButton} from './OperationChecks';
import styles from './OperationDetail.module.css';

const symbols = new Map<string, LucideIcon>(Object.entries({
  CalendarDays, CalendarCheck2, Camera, CarFront, CheckSquare, ClipboardCheck,
  Clock3, FileClock, FilePenLine, Files, IdCard, KeyRound, ListChecks, Mail,
  MessageSquareText, MonitorCheck, PhoneCall, ReceiptText, ScanLine, Stamp, Tablet, Wrench,
}));

type Props = {
  row: ContentRow;
  doc: OperationDoc;
  links: {slug:string; title:string}[];
  previous?: string;
  next?: string;
  hasReport?: boolean;
};

function BackLink() {
  return <Link className={styles.inline} href="/announcements"><ArrowLeft size={17} aria-hidden/>Tüm duyurular</Link>;
}

export function OperationDetail({row, doc, links, previous, next, hasReport}: Props) {
  const draft = doc.ref === '02';
  const AlertIcon = draft ? Info : TriangleAlert;
  const published = new Date(row.publish_at);
  return <article className={styles.detail}>
    <div className={styles.actions}>
      <BackLink/>
      {(previous || next) && <nav className={styles.pager} aria-label="Duyurular arası geçiş">
        {previous && <Link href={'/announcements/'+previous} rel="prev" aria-label="Önceki duyuru">
          <ChevronLeft size={19} aria-hidden/>
        </Link>}
        {next && <Link href={'/announcements/'+next} rel="next" aria-label="Sonraki duyuru">
          <ChevronRight size={19} aria-hidden/>
        </Link>}
      </nav>}
      <PrintButton/>
    </div>
    <div className={styles.mast}>
      <h1>{row.title}</h1>
      {row.thumbnail
        ? <img className={styles.logo} src={row.thumbnail} alt="Marka logosu" style={{objectFit:'contain'}}/>
        : row.cover && <img className={styles.logo} src={row.cover} alt="WindyCar Rental"/>}
    </div>
    <div className={styles.meta}>
      <b>{draft ? 'Kısa taslak' : 'Prosedür'}</b>
      <span>{doc.category || doc.cat}</span>
      {doc.ref && <span>OP-P{doc.ref}</span>}
      <span><CalendarDays size={15} aria-hidden/>Yayın tarihi <time dateTime={published.toISOString()}>
        {published.toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'2-digit',year:'numeric'})}
      </time></span>
      {doc.rev && <span>Taslak tarihi <time dateTime="2026-10-30">30.10.2026</time> · Rev. 00</span>}
    </div>
    <p className={styles.intro}>{row.summary}</p>
    <div className={styles.conditions}>
      <section>
        <h2>{doc.leadTitle}</h2>
        {doc.lead.map(([heading, text], index) => {
          const Icon = symbols.get(doc.icons[index]) ?? ClipboardCheck;
          return <div className={styles.point} key={index}>
            <Icon size={22} strokeWidth={1.65} aria-hidden/>
            <div><h3>{heading}</h3><p>{text}</p></div>
          </div>;
        })}
      </section>
      <OperationChecks key={row.id} docId={row.id} check={doc.check}/>
    </div>
    <div className={styles.warning}>
      <AlertIcon size={19} strokeWidth={1.65} aria-hidden/>
      <p>{draft && <strong>Kısa taslak. </strong>}{doc.warning}</p>
    </div>
    {doc.sections.map(({title,items}, index) => <section key={index} className={styles.part}>
      <h2>{title}</h2>
      <div>{items.map(([heading,text], n) => <p key={n}>
        <strong>{heading}{/[.!?…]$/.test(heading) ? '' : '.'}</strong>{' '}{text}
      </p>)}</div>
    </section>)}
    <div className={styles.note}>
      {doc.note && <p>{doc.note}</p>}
      {doc.ref && hasReport && <Link className={styles.inline} href={'/announcements?register=r-'+doc.ref}>
        <FileSpreadsheet size={17} aria-hidden/>OP-R{doc.ref} · İlgili raporu görüntüle
      </Link>}
    </div>
    {links.length > 0 && <nav className={styles.related} aria-label="İlgili duyurular">
      <strong>İlgili duyurular</strong>
      {links.map(link => <Link key={link.slug} className={styles.inline} href={'/announcements/'+link.slug}>
        {link.title}<ArrowUpRight size={17} aria-hidden/>
      </Link>)}
    </nav>}
    <div className={styles.end}><BackLink/></div>
  </article>;
}
