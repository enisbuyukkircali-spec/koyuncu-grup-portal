import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  observances,
  observancesInMonth,
  observancesOn,
  observanceDates,
  firstVisibleDay,
} from '../lib/observances';
import { holidayOn } from '../lib/public-holidays';

const codes = (date: string) => observancesOn(date).map((o) => o.code);
test('Only approved items in each year, including the second Miraç Kandili in 2027', () => {
  const approved = (
    '001 006 013 015 016 017 019 021 028 032 033 034 035 036 039 041 042 044 050 051 ' +
    '052 055 057 062 064 065 071 073 078 080 082 089 097 098 101 107 109 117 119 120 ' +
    '121 124 125 126 127 129 132 134 135 138 139 145 147 149 151 152 155 156 159 162 ' +
    '163 165 166 172 178 186 187 190 191 192 193 195 198 199 201 207 212 214 215 216'
  ).split(' ');
  assert.equal(observances.length, 159);
  for (const y of ['2026', '2027']) {
    const entries = observances.filter((o) => o.start.startsWith(y));
    assert.deepEqual(
      entries.map((o) => o.code).sort(),
      approved.filter((c) => y === '2027' || c !== '212'),
    );
    assert.equal(entries.filter((o) => o.start !== o.end).length, 7);
    for (const o of entries) {
      assert.ok(o.start <= o.end);
      for (const date of [o.start, o.end]) assert.equal(new Date(date).toISOString().slice(0, 10), date);
    }
  }
  assert.deepEqual(codes('2026-12-24'), []);
  assert.deepEqual(codes('2027-01-04'), ['001']);
  assert.deepEqual(codes('2027-12-24'), ['212']);
  assert.deepEqual(observancesInMonth('2028-01'), []);
  assert.deepEqual(observancesInMonth('2025-12'), []);
});

test('Ranges include both ends, appear once per month and retain the full label', () => {
  const week = observancesOn('2027-04-01')[0];
  assert.equal(week.code, '051');
  assert.equal(observanceDates(week), '29 Mart–4 Nisan');
  assert.equal(firstVisibleDay(week, '2027-04'), '2027-04-01');
  for (const month of ['2027-03', '2027-04'])
    assert.equal(observancesInMonth(month).filter((o) => o.code === '051').length, 1);
  assert.ok(codes('2027-04-04').includes('051'));
  assert.ok(!codes('2027-04-05').includes('051'));
  assert.deepEqual(codes('2026-04-05'), ['051']);
  assert.deepEqual(codes('2027-11-04'), ['172']);
  assert.deepEqual(codes('2027-11-05'), []);
  assert.deepEqual(codes('2026-05-10'), ['080', '082']);
  assert.deepEqual(codes('2027-05-09'), ['080']);
});

test('Overlapping titles and holidays remain independent', () => {
  assert.deepEqual(codes('2027-03-08'), ['033', '034']);
  assert.equal(holidayOn('2027-03-08')?.duration, 'half');
  assert.deepEqual(codes('2027-10-29'), ['172']);
  assert.equal(holidayOn('2027-10-29')?.duration, 'full');
  assert.deepEqual(codes('2026-12-10'), ['195', '198', '207']);
  assert.deepEqual(codes('2027-11-26'), ['192', '193']);
  assert.deepEqual(codes('2027-12-31'), ['216']);
  assert.equal(holidayOn('2027-12-31'), undefined);
});
