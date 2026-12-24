// Portal selection codes. Dates are local civil dates, with inclusive ranges.
// Columns: selection code, label, 2026, 2027. A missing year never recurs.
type Selection = readonly [string, string, string | null, string];
const selections: readonly Selection[] = [
  ['001', 'Miraç Kandili', '01-15', '01-04'],
  ['006', 'Berat Kandili', '02-02', '01-22'],
  ['013', 'Dünya Kanser Günü', '02-04', '02-04'],
  ['015', 'Ramazan ayının başlangıcı', '02-19', '02-08'],
  ['016', 'Sigarayı Bırakma Günü', '02-09', '02-09'],
  ['017', 'Uluslararası Bilimde Kadın ve Kız Çocukları Günü', '02-11', '02-11'],
  ['019', 'Sevgililer Günü', '02-14', '02-14'],
  ['021', 'Küresel Turizm Dayanıklılığı Günü', '02-17', '02-17'],
  ['028', 'Yeşilay Haftası', '03-01/03-07', '03-01/03-07'],
  ['032', 'Kadir Gecesi', '03-16', '03-05'],
  ['033', 'Dünya Kadınlar Günü', '03-08', '03-08'],
  ['034', 'Bilim ve Teknoloji Haftası', '03-08/03-14', '03-08/03-14'],
  ['035', 'İstiklâl Marşı’nın Kabulü ve Mehmet Âkif Ersoy’u Anma Günü', '03-12', '03-12'],
  ['036', 'Tıp Bayramı', '03-14', '03-14'],
  ['039', 'Çanakkale Zaferi ve Şehitleri Anma Günü', '03-18', '03-18'],
  ['041', 'Dünya Geri Dönüşüm Günü', '03-18', '03-18'],
  ['042', 'Dünya Mutluluk Günü', '03-20', '03-20'],
  ['044', 'Dünya Down Sendromu Farkındalık Günü', '03-21', '03-21'],
  ['050', 'Dünya Tiyatro Günü', '03-27', '03-27'],
  ['051', 'Kütüphane Haftası', '03-30/04-05', '03-29/04-04'],
  ['052', 'Uluslararası Sıfır Atık Günü', '03-30', '03-30'],
  ['055', 'Dünya Otizm Farkındalık Günü', '04-02', '04-02'],
  ['057', 'Dünya Sokak Hayvanları Günü', '04-04', '04-04'],
  ['062', 'Türk Polis Teşkilatı’nın Kuruluşu ve Polis Günü', '04-10', '04-10'],
  ['064', 'Dünya Sanat Günü', '04-15', '04-15'],
  ['065', 'Turizm Haftası', '04-15/04-22', '04-15/04-22'],
  ['071', 'Dünya Dans Günü', '04-29', '04-29'],
  ['073', 'Uluslararası Caz Günü', '04-30', '04-30'],
  ['078', 'Hıdırellez', '05-05/05-06', '05-05/05-06'],
  ['080', 'Anneler Günü', '05-10', '05-09'],
  ['082', 'Engelliler Haftası', '05-10/05-16', '05-10/05-16'],
  ['089', 'Uluslararası Müzeler Günü', '05-18', '05-18'],
  ['097', 'İstanbul’un Fethi', '05-29', '05-29'],
  ['098', 'Dünya Tütünsüz Günü', '05-31', '05-31'],
  ['101', 'Dünya Çevre Günü', '06-05', '06-05'],
  ['107', 'Aşure Günü', '06-25', '06-15'],
  ['109', 'Babalar Günü', '06-21', '06-20'],
  ['117', 'Dünya Çikolata Günü', '07-07', '07-07'],
  ['119', 'Kıbrıs Barış Harekâtı’nın Yıl Dönümü', '07-20', '07-20'],
  ['120', 'Dünya Satranç Günü', '07-20', '07-20'],
  ['121', 'Lozan Barış Antlaşması’nın Yıl Dönümü', '07-24', '07-24'],
  ['124', 'Uluslararası Dostluk Günü', '07-30', '07-30'],
  ['125', 'Uluslararası Kedi Günü', '08-08', '08-08'],
  ['126', 'Uluslararası Gençlik Günü', '08-12', '08-12'],
  ['127', 'Mevlid Kandili', '08-24', '08-13'],
  ['129', 'Dünya İnsani Yardım Günü', '08-19', '08-19'],
  ['132', 'Büyük Taarruz’un Başlangıcı', '08-26', '08-26'],
  ['134', 'Dünya Barış Günü (Türkiye’de anılan tarih)', '09-01', '09-01'],
  ['135', 'Sivas Kongresi’nin Başlangıcı', '09-04', '09-04'],
  ['138', 'İzmir’in Kurtuluşu', '09-09', '09-09'],
  ['139', 'Dünya Elektrikli Araç Günü', '09-09', '09-09'],
  ['145', 'Gaziler Günü', '09-19', '09-19'],
  ['147', 'Dünya Alzheimer Günü', '09-21', '09-21'],
  ['149', 'Uluslararası İşaret Dilleri Günü', '09-23', '09-23'],
  ['151', 'Türk Dil Bayramı', '09-26', '09-26'],
  ['152', 'Dünya Turizm Günü', '09-27', '09-27'],
  ['155', 'Uluslararası Çeviri Günü', '09-30', '09-30'],
  ['156', 'Uluslararası Kahve Günü', '10-01', '10-01'],
  ['159', 'Hayvanları Koruma Günü', '10-04', '10-04'],
  ['162', 'Dünya Öğretmenler Günü (UNESCO)', '10-05', '10-05'],
  ['163', 'İstanbul’un Kurtuluşu', '10-06', '10-06'],
  ['165', 'Dünya Kız Çocukları Günü', '10-11', '10-11'],
  ['166', 'Ankara’nın Başkent Oluşu', '10-13', '10-13'],
  ['172', 'Kızılay Haftası', '10-29/11-04', '10-29/11-04'],
  ['178', 'Atatürk’ü Anma Günü', '11-10', '11-10'],
  ['186', 'Uluslararası Erkekler Günü', '11-19', '11-19'],
  ['187', 'Dünya Çocuk Hakları Günü', '11-20', '11-20'],
  ['190', 'Öğretmenler Günü (Türkiye)', '11-24', '11-24'],
  ['191', 'Kadına Yönelik Şiddete Karşı Uluslararası Mücadele Günü', '11-25', '11-25'],
  ['192', 'Dünya Sürdürülebilir Ulaşım Günü', '11-26', '11-26'],
  ['193', 'Efsane Cuma', '11-27', '11-26'],
  ['195', 'Üç ayların başlangıcı', '12-10', '11-29'],
  ['198', 'Regaib Kandili', '12-10', '12-02'],
  ['199', 'Dünya Engelliler Günü', '12-03', '12-03'],
  ['201', 'Türk Kadınına Milletvekili Seçme ve Seçilme Hakkının Verilişi', '12-05', '12-05'],
  ['207', 'Dünya İnsan Hakları Günü', '12-10', '12-10'],
  ['212', 'Miraç Kandili (2027’de ikinci kez)', null, '12-24'],
  ['214', 'Atatürk’ün Ankara’ya Gelişi', '12-27', '12-27'],
  ['215', 'Mehmet Âkif Ersoy’un Vefat Yıl Dönümü', '12-27', '12-27'],
  ['216', 'Yılbaşı gecesi', '12-31', '12-31'],
];

export type Observance = {
  readonly code: string;
  readonly name: string;
  readonly start: string;
  readonly end: string;
};

function forYear(year: 2026 | 2027): Observance[] {
  return selections
    .flatMap(([code, name, in2026, in2027]) => {
      const dates = year === 2026 ? in2026 : in2027;
      if (!dates) return [];
      const [from, to = from] = dates.split('/');
      return [{ code, name, start: year + '-' + from, end: year + '-' + to }];
    })
    .sort((a, b) => a.start.localeCompare(b.start));
}

export const observances: readonly Observance[] = [...forYear(2026), ...forYear(2027)];

export function observancesInMonth(month: string) {
  return observances.filter((item) => item.start.slice(0, 7) <= month && month <= item.end.slice(0, 7));
}

export function observancesOn(date: string) {
  return observances.filter((item) => item.start <= date && date <= item.end);
}

// Project a multi-day entry to the first visible day without changing its label.
export function firstVisibleDay(item: Observance, month: string) {
  return item.start < month + '-01' ? month + '-01' : item.start;
}

const shortDate = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
export function observanceDates(item: Observance) {
  const from = new Date(item.start + 'T00:00:00Z');
  if (item.start === item.end) return shortDate.format(from);
  const to = new Date(item.end + 'T00:00:00Z');
  const startLabel =
    from.getUTCMonth() === to.getUTCMonth() ? String(from.getUTCDate()) : shortDate.format(from);
  return startLabel + '–' + shortDate.format(to);
}
