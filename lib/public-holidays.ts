// Turkish civil dates from the annual Diyanet public holiday lists.
// https://vakithesaplama.diyanet.gov.tr/icerik.php?icerik=158 (2026)
// https://vakithesaplama.diyanet.gov.tr/icerik.php?icerik=159 (2027)
// Half days start at 13.00 in Türkiye under Law 2429, articles 1 and 2.
export type PublicHoliday = {
  readonly date: string;
  readonly names: readonly string[];
  readonly duration: 'full' | 'half';
};

function calendarYear(year: number, ramadanEve: number, sacrificeEve: number) {
  const dates = new Map<string, PublicHoliday>();
  function add(monthDay: string, name: string, duration: PublicHoliday['duration'] = 'full') {
    const date = year + '-' + monthDay;
    const existing = dates.get(date);
    // 19 May 2027 has two names but is one calendar day.
    dates.set(date, {
      date,
      names: [...(existing?.names ?? []), name],
      duration: existing?.duration === 'full' ? 'full' : duration,
    });
  }
  function feast(name: string, month: string, eve: number, length: number) {
    const day = (offset: number) => month + '-' + String(eve + offset).padStart(2, '0');
    add(day(0), name + ' Arifesi', 'half');
    for (let i = 1; i <= length; i++) add(day(i), name + ' · ' + i + '. gün');
  }
  add('01-01', 'Yılbaşı');
  add('04-23', 'Ulusal Egemenlik ve Çocuk Bayramı');
  add('05-01', 'Emek ve Dayanışma Günü');
  add('05-19', 'Atatürk’ü Anma, Gençlik ve Spor Bayramı');
  add('07-15', 'Demokrasi ve Millî Birlik Günü');
  add('08-30', 'Zafer Bayramı');
  add('10-28', 'Cumhuriyet Bayramı', 'half');
  add('10-29', 'Cumhuriyet Bayramı');
  feast('Ramazan Bayramı', '03', ramadanEve, 3);
  feast('Kurban Bayramı', '05', sacrificeEve, 4);
  return [...dates.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// Keep the range explicit. The dates of the religious holidays change each year.
export const publicHolidays: readonly PublicHoliday[] = [
  ...calendarYear(2026, 19, 26),
  ...calendarYear(2027, 8, 15),
];
const byDate = new Map(publicHolidays.map((day) => [day.date, day]));
export function holidayOn(date: string) {
  return byDate.get(date);
}
export function holidayHours(day: PublicHoliday) {
  return day.duration === 'half' ? 'Yarım gün · 13.00’ten itibaren' : 'Tam gün';
}
