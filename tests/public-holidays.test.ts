import { test } from 'node:test';
import assert from 'node:assert/strict';
import { holidayHours, holidayOn, publicHolidays } from '../lib/public-holidays';

test('Türkiye national and religious holidays match the two annual calendars', () => {
  const fixed = ['01-01', '04-23', '05-01', '05-19', '07-15', '08-30', '10-28', '10-29'];
  const movable = {
    '2026': ['03-19', '03-20', '03-21', '03-22', '05-26', '05-27', '05-28', '05-29', '05-30'],
    '2027': ['03-08', '03-09', '03-10', '03-11', '05-15', '05-16', '05-17', '05-18', '05-19'],
  };
  const expected = Object.entries(movable).flatMap(([year, dates]) =>
    [...new Set([...fixed, ...dates])].sort().map((date) => year + '-' + date),
  );
  assert.deepEqual(
    publicHolidays.map((day) => day.date),
    expected,
  );
  assert.equal(holidayOn('2026-12-31'), undefined);
  assert.equal(holidayOn('2028-01-01'), undefined);
});

test('Half days and the two holidays on 19 May 2027', () => {
  const half = publicHolidays.filter((day) => day.duration === 'half');
  assert.deepEqual(
    half.map((day) => day.date),
    ['2026-03-19', '2026-05-26', '2026-10-28', '2027-03-08', '2027-05-15', '2027-10-28'],
  );
  for (const day of half) assert.match(holidayHours(day), /13\.00/);
  const overlap = holidayOn('2027-05-19')!;
  assert.equal(holidayHours(overlap), 'Tam gün');
  assert.equal(overlap.names.length, 2);
  assert.match(overlap.names.join(' '), /Atatürk/);
  assert.match(overlap.names.join(' '), /Kurban Bayramı · 4\. gün/);
  assert.equal(holidayOn('2026-05-19')?.names.length, 1);
  assert.match(holidayOn('2027-03-11')!.names[0], /Ramazan Bayramı · 3\. gün/);
});
