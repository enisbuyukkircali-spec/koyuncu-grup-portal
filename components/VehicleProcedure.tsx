import Link from 'next/link';
import {ArrowRight, CalendarDays, ClipboardCheck, CreditCard, Gauge, History, Info, TriangleAlert} from 'lucide-react';
import {contentDate,type ContentRow} from '@/lib/content-shared';
import {parseVehicleProcedure} from '@/lib/vehicle-procedure';
import styles from './VehicleProcedure.module.css';

function DateLine({row}:{row:ContentRow}){
  const date=new Date(row.publish_at);
  return <div className={styles.meta}>
    <b>Prosedür</b>
    <span><CalendarDays size={15} aria-hidden/>Yayın Tarihi: <time dateTime={date.toISOString()}>
      {date.toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'2-digit',year:'numeric'})}
    </time></span>
  </div>;
}
function Brand({row}:{row:ContentRow}){
  if(row.thumbnail)return <div className={styles.logo}><img src={row.thumbnail} alt="Marka logosu" style={{height:'100%',objectFit:'contain'}}/></div>;
  return row.cover?<div className={styles.logo}><img alt="WindyCar Rental" src={row.cover}/></div>:null;
}

export function ProcedureCard({row,compact=false}:{row:ContentRow;compact?:boolean}){
  return <Link className={styles.card+(compact?' '+styles.compact:'')} href={'/announcements/'+row.slug}>
    <div className={styles.art}>
      <Brand row={row}/>
      <span>Rezervasyon ve<br/>araç teslimi</span>
      <ClipboardCheck size={110} strokeWidth={1.2} aria-hidden/>
    </div>
    <div className={styles.teaser}>
      <DateLine row={row}/>
      <div className={styles.phoneMeta}><b>WindyCar</b> · Rezervasyon · {contentDate(row.publish_at)}</div>
      <h2>{row.title}</h2>
      <p>{row.summary}</p>
      <span className={styles.go}>Duyuruyu oku <ArrowRight size={16} aria-hidden/></span>
    </div>
  </Link>;
}

function Emphasis({text}:{text:string}){
  return <>{text.split(/(\d[\d.]* (?:puan|yıldır|ayda)\b)/g).map((part,i)=>i%2?<strong key={i}>{part}</strong>:part)}</>;
}

const symbols=[Gauge,CreditCard,History];
export function ProcedureBody({row}:{row:ContentRow}){
  const data=parseVehicleProcedure(row.body);
  return <div className={styles.memo}>
    <div className={styles.mast}><DateLine row={row}/><Brand row={row}/></div>
    <p className={styles.intro}>{row.summary}</p>
    {!data?<div className="content-body">{row.body}</div>:<>
      <div className={styles.conditions}>
        <section>
          <h2>Finansal uygunluk koşulları</h2>
          {data.rules.map(([title,text],i)=>{
            const Icon=symbols[i];
            return <div className={styles.rule} key={i}>
              <i><Icon aria-hidden size={21}/></i>
              <div><h3>{title}</h3><p><Emphasis text={text}/></p></div>
            </div>;
          })}
        </section>
        <section className={styles.limits}>
          <h2>{data.limitTitle}</h2>
          <table aria-label={data.limitTitle}>
            <thead><tr><th scope="col">Araç grubu</th><th scope="col">Kullanılabilir limit</th></tr></thead>
            <tbody>{data.groups.map(g=><tr key={g.name}><td>{g.name}</td><td>{g.limit}</td></tr>)}</tbody>
          </table>
          <p className={styles.explain}><Info size={16} aria-hidden/>{data.limitNote}</p>
        </section>
      </div>
      <div className={styles.warning}><TriangleAlert aria-hidden size={20}/>
        <p><strong>{data.warning.split('. ')[0]}</strong>{data.warning.slice(data.warning.split('. ')[0].length)}</p>
      </div>
      <section className={styles.models} aria-label="Araç kodları ve modelleri">
        <h2>Araç kodları ve modelleri</h2>
        <div className={styles.groups}>
          {data.groups.map(group=><section key={group.name} className={styles.group}>
            <div className={styles.groupTitle}><h3>{group.name}</h3><span>{group.limit}</span></div>
            <dl>{group.cars.map(car=><div key={car.code}><dt>{car.code}</dt><dd>{car.model}</dd></div>)}</dl>
          </section>)}
        </div>
      </section>
      <p className={styles.note}>{data.privacy}</p>
    </>}
  </div>;
}
