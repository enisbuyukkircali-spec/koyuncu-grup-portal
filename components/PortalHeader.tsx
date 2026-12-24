'use client';

import {useEffect, useRef, useState, type ReactNode} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {Menu, Search, X} from 'lucide-react';
import {can, type Identity} from '@/lib/permissions';
import {LiveClock} from './DashboardLiveData';
import GlobalSearch from './GlobalSearch';
import {NotificationBell} from './NotificationCenter';
import ProfileMenu from './ProfileMenu';
import './portal-header.css';

type HeaderProps = {
  actor: Identity;
  open: boolean;
  onOpen: () => void;
  initialUnread?: number;
  market?: ReactNode;
};

export default function PortalHeader({actor, open, onOpen, initialUnread = 0, market}: HeaderProps) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const path = usePathname();
  const initials = [actor.first_name, actor.last_name]
    .map(name => (name ?? '').trim().slice(0, 1)).join('').toLocaleUpperCase('tr-TR');

  useEffect(() => { setExpanded(false); }, [path]);
  useEffect(() => {
    if (!expanded) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const close = () => setExpanded(false);
    desktop.addEventListener('change', close);
    return () => desktop.removeEventListener('change', close);
  }, [expanded]);

  return (
    <header className="header portal-header" data-expanded={expanded}
      onKeyDown={event => {
        if (event.key === 'Escape' && expanded) {
          setExpanded(false);
          toggle.current?.focus();
        }
      }}>
      <button type="button" className="hamburger" aria-label="Menüyü aç"
        aria-expanded={open} aria-controls="portal-sidebar" onClick={onOpen}>
        <Menu size={22} strokeWidth={1.5}/>
      </button>
      <Link href="/" className="phone-brand" aria-label="Koyuncu Grup ana sayfa">
        <Image src="/brand/koyuncu-grup.png" alt="Koyuncu Grup" width={105} height={37}/>
      </Link>
      <button type="button" className="phone-search" ref={toggle}
        aria-label={expanded ? 'Aramayı kapat' : 'Aramayı aç'}
        aria-expanded={expanded} aria-controls="portal-tools"
        onClick={() => {
          setExpanded(!expanded);
          if (!expanded) requestAnimationFrame(() => tools.current?.querySelector('input')?.focus());
        }}>
        {expanded ? <X size={21}/> : <Search size={19} strokeWidth={1.6}/>}
      </button>
      <div id="portal-tools" className="portal-tools" ref={tools}>
        <GlobalSearch/>
        {market}
      </div>
      <div className="header-right">
        {can(actor, 'notifications.view_own') && <NotificationBell initialUnread={initialUnread}/>}
        <div className="profile-slot" data-initials={initials}>
          <ProfileMenu actor={actor} portalStyle/>
        </div>
        <LiveClock/>
      </div>
    </header>
  );
}
