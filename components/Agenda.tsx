'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { AgendaData, AgendaItem, agendaForDay, localTime } from '@/lib/meeting-shared';
import { holidayOn, holidayHours, publicHolidays, type PublicHoliday } from '@/lib/public-holidays';
import {
  firstVisibleDay,
  observanceDates,
  observances,
  observancesInMonth,
  observancesOn,
  type Observance,
} from '@/lib/observances';
import './agenda-holidays.css';

const weekdays = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const civilDate = (value: string) => new Date(value + 'T12:00:00Z');
const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const dateLabel = (date: string) =>
  civilDate(date).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

function dayAttributes(date: string, label: string) {
  const day = holidayOn(date);
  const special = observancesOn(date);
  const description = [
    ...(day ? [...day.names, holidayHours(day)] : []),
    ...special.map((item) =>
      item.start === item.end ? item.name : item.name + ' (' + observanceDates(item) + ')',
    ),
  ].join(' · ');
  return {
    'aria-label': description ? label + ' · ' + description : label,
    'data-holiday': day?.duration,
    'data-observance': special.length || undefined,
    title: description || undefined,
  };
}

function ObservanceEntry({ date, items }: { date: string; items: Observance[] }) {
  return (
    <div className="observance-entry">
      <time dateTime={date}>
        {dateLabel(date)} · {items.length === 1 ? 'Özel gün' : 'Özel günler'}
      </time>
      {items.map((item) => (
        <div key={item.code} data-code={item.code}>
          <strong>{item.name}</strong>
          {item.start !== item.end && <small>{observanceDates(item)}</small>}
        </div>
      ))}
    </div>
  );
}

function ObservanceList({
  items,
  selected,
  onSelect,
}: {
  items: Observance[];
  selected: string;
  onSelect: (date: string) => void;
}) {
  if (!items.length) return null;
  return (
    <div className="observance-list">
      <h2 className="holiday-caption">Bu ayın özel günleri ve haftaları</h2>
      <div>
        {items.map((item) => {
          const current = item.start <= selected && selected <= item.end;
          return (
            <button
              key={item.code}
              type="button"
              data-code={item.code}
              aria-current={current ? 'date' : undefined}
              onClick={() => onSelect(current ? selected : firstVisibleDay(item, selected.slice(0, 7)))}
            >
              <span>{observanceDates(item)}</span>
              <strong>{item.name}</strong>
              <ChevronRight size={14} aria-hidden />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function HolidayEntry({ day }: { day: PublicHoliday }) {
  return (
    <div className="holiday-entry">
      <time dateTime={day.date}>{dateLabel(day.date)}</time>
      {day.names.map((name) => (
        <strong key={name}>{name}</strong>
      ))}
      <span>Resmî tatil · {holidayHours(day)}</span>
    </div>
  );
}

function HolidayLinks({
  days,
  onSelect,
  label,
}: {
  days: readonly PublicHoliday[];
  onSelect: (date: string) => void;
  label: string;
}) {
  return (
    <div className="holiday-links">
      <div className="holiday-caption">{label}</div>
      {days.map((day) => (
        <button type="button" key={day.date} onClick={() => onSelect(day.date)}>
          <time dateTime={day.date}>{dateLabel(day.date)}</time>
          <span>
            {day.names.map((name) => (
              <strong key={name}>{name}</strong>
            ))}
            {day.duration === 'half' && <small>{holidayHours(day)}</small>}
          </span>
          <ChevronRight size={14} aria-hidden />
        </button>
      ))}
    </div>
  );
}

export default function Agenda({ initial, compact = false }: { initial: AgendaData; compact?: boolean }) {
  const [selected, setSelected] = useState(initial.date);
  const [data, setData] = useState(initial);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const month = selected.slice(0, 7);
  const key = compact ? selected : month;
  const calendarHref = selected === initial.date ? '/calendar' : '/calendar?date=' + selected;
  const loaded = useRef(key);
  const details = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (details.current) details.current.scrollTop = 0;
  }, [selected]);

  function revealDate(date: string) {
    setSelected(date);
    requestAnimationFrame(() => {
      const panel = details.current;
      if (!panel) return;
      panel.scrollTop = 0;
      panel.focus({ preventScroll: true });
      const top = panel.getBoundingClientRect().top;
      if (top < 70 || top > window.innerHeight - 160) panel.scrollIntoView({ block: 'start' });
    });
  }

  useEffect(() => {
    setError('');
    if (loaded.current === key) {
      setLoading(false);
      return;
    }
    const control = new AbortController();
    setLoading(true);
    const query = (compact ? 'date=' : 'month=') + key;
    fetch('/api/meetings/agenda?' + query, { signal: control.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw Error(result.error || 'Ajanda yüklenemedi.');
        if (control.signal.aborted) return;
        setData(result);
        loaded.current = key;
      })
      .catch((e) => {
        if (!control.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!control.signal.aborted) setLoading(false);
      });
    return () => control.abort();
  }, [key, compact]);

  const first = civilDate(month + '-01');
  const title = first.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const offset = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const rows = agendaForDay(data.rows, selected, data.timezone);
  const holiday = holidayOn(selected);
  const special = observancesOn(selected);
  const specialMonth = compact ? [] : observancesInMonth(month);
  const upcoming =
    compact && !rows.length && !holiday && !special.length && !error && !loading
      ? observances.find((item) => item.start > selected)
      : undefined;
  const inMonth = publicHolidays.filter((d) => d.date.startsWith(month + '-') && d.date !== selected);
  const next = publicHolidays.find((d) => d.date > selected);
  const showNext = !holiday && (compact ? !rows.length : !inMonth.length);
  const weekday = (civilDate(selected).getUTCDay() + 6) % 7;

  function shift(delta: number) {
    setSelected(isoDay(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + delta, 1))));
  }
  function relativeDay(delta: number) {
    const date = civilDate(selected);
    date.setUTCDate(date.getUTCDate() + delta);
    return isoDay(date);
  }

  const week = compact && (
    <div className="phone-week">
      <div className="week-controls">
        <button aria-label="Önceki hafta" onClick={() => setSelected(relativeDay(-7))}>
          <ChevronLeft size={16} />
        </button>
        <Link href={calendarHref} aria-label={title + ' · Ajandamı aç'}>
          {title}
        </Link>
        <button aria-label="Sonraki hafta" onClick={() => setSelected(relativeDay(7))}>
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="week-days">
        {weekdays.map((name, i) => {
          const day = relativeDay(i - weekday);
          const date = civilDate(day);
          const label = date.toLocaleDateString('tr-TR', { dateStyle: 'full', timeZone: 'UTC' });
          return (
            <button
              key={name}
              {...dayAttributes(day, label)}
              onClick={() => setSelected(day)}
              aria-pressed={selected === day}
            >
              <span>{name}</span>
              {date.getUTCDate()}
            </button>
          );
        })}
      </div>
    </div>
  );

  function item(r: AgendaItem) {
    const period =
      r.kind === 'LEAVE'
        ? r.part === 'AM'
          ? 'İzinli · Sabah'
          : r.part === 'PM'
            ? 'İzinli · Öğleden sonra'
            : 'İzinli'
        : localTime(r.start_at, data.timezone) + ' – ' + localTime(r.end_at, data.timezone);
    return (
      <Link
        className={
          'meeting ' +
          (r.kind === 'LEAVE' ? 'agenda-leave' : r.kind === 'EVENT' ? 'purple' : 'agenda-meeting')
        }
        href={r.link}
        key={r.kind + r.id}
      >
        <span>{period}</span>
        <strong>{r.title}</strong>
        <small>
          {r.kind === 'MEETING'
            ? 'Toplantı · '
            : r.kind === 'EVENT'
              ? 'Etkinlik · '
              : r.kind === 'TRAINING'
                ? 'Eğitim · '
                : ''}
          {r.venue}
        </small>
      </Link>
    );
  }

  return (
    <section className={compact ? 'panel agenda' : 'a-card calendar-page'}>
      {compact ? (
        <div className="section-title">
          <h2>Ajandam</h2>
          <Link className="text-link" href={calendarHref}>
            Tümünü Gör <ArrowRight size={13} />
          </Link>
        </div>
      ) : (
        <p>
          Saat dilimi: {data.timezone} · <Link href="/meeting-rooms">Toplantı odası ayırt</Link>
        </p>
      )}
      {week}
      <div className="agenda-grid">
        <div className="calendar">
          <div className="calendar-title">
            <button aria-label="Önceki ay" onClick={() => shift(-1)}>
              <ChevronLeft size={12} />
            </button>
            <b>{title}</b>
            <button aria-label="Sonraki ay" onClick={() => shift(1)}>
              <ChevronRight size={13} />
            </button>
          </div>
          <div className="calendar-days">
            {weekdays.map((d) => (
              <span key={d}>{d}</span>
            ))}
            {Array.from({ length: offset }, (_, i) => (
              <span key={'empty' + i} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const day = month + '-' + String(i + 1).padStart(2, '0');
              const count = compact ? 0 : agendaForDay(data.rows, day, data.timezone).length;
              const label = i + 1 + ' ' + title + (count ? ' · ' + count + ' kayıt' : '');
              return (
                <button
                  key={day}
                  {...dayAttributes(day, label)}
                  aria-pressed={selected === day}
                  className={selected === day ? 'selected' : ''}
                  onClick={() => setSelected(day)}
                >
                  {i + 1}
                  {count > 0 && <small className="agenda-dot">{count}</small>}
                </button>
              );
            })}
          </div>
          {!compact && (holiday || inMonth.length > 0 || specialMonth.length > 0) && (
            <div className="holiday-key">
              {(holiday || inMonth.length > 0) && (
                <>
                  <span data-mark="full">Resmî tatil</span>
                  <span data-mark="half">Yarım gün</span>
                </>
              )}
              {specialMonth.length > 0 && <span data-mark="special">Özel gün</span>}
            </div>
          )}
        </div>
        <div ref={details} tabIndex={-1} className="meetings" aria-live="polite" aria-busy={loading}>
          {holiday && <HolidayEntry day={holiday} />}
          {special.length > 0 && <ObservanceEntry date={selected} items={special} />}
          {error ? (
            <p role="alert">{error}</p>
          ) : loading ? (
            <p className="agenda-loading" role="status">
              Yükleniyor…
            </p>
          ) : rows.length ? (
            rows.map(item)
          ) : upcoming ? (
            <button className="next-observance" type="button" onClick={() => setSelected(upcoming.start)}>
              <span>Sıradaki özel gün · {dateLabel(upcoming.start)}</span>
              {observancesOn(upcoming.start).map((item) => (
                <strong key={item.code}>{item.name}</strong>
              ))}
              <ChevronRight size={14} aria-hidden />
            </button>
          ) : (
            !holiday &&
            !special.length && (
              <p className="empty-agenda">
                {selected.split('-').reverse().join('.')}
                <br />
                <br />
                Gösterilecek kayıt yok.
              </p>
            )
          )}
          {!compact && inMonth.length > 0 ? (
            <HolidayLinks
              days={inMonth}
              onSelect={revealDate}
              label={holiday ? 'Bu ayın diğer resmî tatilleri' : 'Bu ayın resmî tatilleri'}
            />
          ) : (
            showNext &&
            next && (
              <HolidayLinks
                days={[next]}
                onSelect={compact ? setSelected : revealDate}
                label="Sıradaki resmî tatil"
              />
            )
          )}
        </div>
      </div>
      {!compact && <ObservanceList items={specialMonth} selected={selected} onSelect={revealDate} />}
    </section>
  );
}
