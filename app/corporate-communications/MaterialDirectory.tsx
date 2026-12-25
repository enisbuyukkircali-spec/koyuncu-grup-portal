'use client';

import Link from 'next/link';
import KoyuncuWordmark, {groupLogoUrl} from '@/components/KoyuncuWordmark';
import {useSearchParams} from 'next/navigation';
import {ArrowRight, ChevronDown} from 'lucide-react';
import type {MaterialSection} from '@/lib/corporate-materials';

type Props = {sections:MaterialSection[]; manageAssets:boolean; manageSignatures:boolean};

function BrandRow({brand,sectionId}:{brand:MaterialSection['brands'][number]; sectionId:string}) {
  const {name,links} = brand;
  // Published materials take precedence over the built-in portal logo.
  if (sectionId === 'logolar' && name === 'Koyuncu Grup' && !links.length) return <li>
    <a className="material-row group-logo" href={groupLogoUrl} download="Koyuncu-Grup.png"
       aria-label="Koyuncu Grup logosunu indir" title="Koyuncu Grup logosunu indir">
      <strong>{name}</strong>
      <KoyuncuWordmark/>
    </a>
  </li>;
  if (!links.length) return <li>
    <div className="material-row"><span>{name}</span><small>Henüz eklenmedi</small></div>
  </li>;
  if (links.length === 1) {
    const item = links[0];
    return <li><Link className="material-row" href={item.href} prefetch={false}>
      <strong>{name}</strong>
      <span className="material-action">
        {item.href === '/brand-center/email-signature' ? item.title : 'Görüntüle'}
        <ArrowRight size={16} aria-hidden/>
      </span>
    </Link></li>;
  }
  return <li className="material-row">
    <strong>{name}</strong>
    <div className="material-files">
      {links.map(item => <Link key={item.href} href={item.href} prefetch={false}>
        {item.title} <ArrowRight size={14} aria-hidden/>
      </Link>)}
    </div>
  </li>;
}

export default function MaterialDirectory({sections,manageAssets,manageSignatures}:Props) {
  const category = useSearchParams().get('kategori');
  const selected = sections.find(s => s.id === category);
  const signature = selected?.id === 'e-posta-imzasi';
  return <>
    <nav aria-label="Materyal kategorileri" className="material-categories">
      {sections.map(section => {
        const active = selected === section;
        const href = active ? '/corporate-communications' : '?kategori=' + section.id;
        return <a key={section.id} href={href} aria-current={active ? 'true' : undefined}
            aria-expanded={active} aria-controls="material-brands" onClick={event => {
              if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              // Keep the local category switch instant, with a URL that works on reload and Back.
              window.history.pushState(null,'',href);
            }}>
          <span>{section.title}<ChevronDown size={16} aria-hidden/></span>
          <small>{section.description}</small>
        </a>;
      })}
    </nav>
    <div id="material-brands" aria-live="polite">
      {selected && <section aria-labelledby="material-heading">
        <div className="material-heading">
          <h2 id="material-heading">{selected.title}</h2>
          <div>
            {!signature && <Link href="/brand-center" prefetch={false}>Tüm materyaller</Link>}
            {!signature && manageAssets && <Link href="/admin/brand-center" prefetch={false}>Materyalleri yönet</Link>}
            {signature && manageSignatures && <Link href="/admin/brand-center/email-signatures" prefetch={false}>İmzaları yönet</Link>}
          </div>
        </div>
        <ul className="material-list">
          {selected.brands.map(brand => <BrandRow key={brand.name} brand={brand} sectionId={selected.id}/>)}
        </ul>
      </section>}
    </div>
  </>;
}
