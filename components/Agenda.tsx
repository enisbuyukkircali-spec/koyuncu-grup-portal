'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { AgendaData, AgendaItem, agendaForDay, localTime } from '@/lib/meeting-shared';
import { holidayOn, holidayHours, publicHolidays, type PublicHoliday } from '@/lib/public-holidays';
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

function holidayAttributes(date: string, label: string) {
  const day = holidayOn(date);
  if (!day) return { 'aria-label': label };
  const description = [...day.names, holidayHours(day)].join(' · ');
  return {
    'aria-label': label + ' · ' + description,
    'data-holiday': day.duration,
    title: description,
  };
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
              {...holidayAttributes(day, label)}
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
                  {...holidayAttributes(day, label)}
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
          {!compact && (holiday || inMonth.length > 0) && (
            <div className="holiday-key">
              <span data-mark="full">Resmî tatil</span>
              <span data-mark="half">Yarım gün</span>
            </div>
          )}
        </div>
        <div className="meetings" aria-live="polite" aria-busy={loading}>
          {holiday && <HolidayEntry day={holiday} />}
          {error ? (
            <p role="alert">{error}</p>
          ) : loading ? (
            <p className="agenda-loading" role="status">
              Yükleniyor…
            </p>
          ) : rows.length ? (
            rows.map(item)
          ) : (
            !holiday && (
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
              onSelect={setSelected}
              label={holiday ? 'Bu ayın diğer resmî tatilleri' : 'Bu ayın resmî tatilleri'}
            />
          ) : (
            showNext &&
            next && <HolidayLinks days={[next]} onSelect={setSelected} label="Sıradaki resmî tatil" />
          )}
        </div>
      </div>
    </section>
  );
}
