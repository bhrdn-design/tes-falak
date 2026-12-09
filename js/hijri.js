/* Kalender Hijriah.
   - hijriToGregTab : perkiraan tabular (aritmetika) untuk titik awal pencarian hisab.
     Tidak dipakai sebagai hasil akhir; hasil akhir selalu dari hisab (lihat hisab.js).
   - gregToHijri   : tampilan tanggal Hijriah dari Masehi (ICU islamic-umalqura).
   Nama bulan memakai ejaan Kemenag RI. */
export const HIJRI_MONTHS = [
  'Muharram', 'Safar', 'Rabiulawal', 'Rabiulakhir', 'Jumadilawal', 'Jumadilakhir',
  'Rajab', "Sya'ban", 'Ramadan', 'Syawal', 'Dzulkaidah', 'Dzulhijjah'
];

const EPOCH = 1948439.5; // JD tengah malam 1 Muharram 1 H (kalender tabular)
const UNIX_JD = 2440587.5;

/* Hijri (y, m, d) → tanggal Masehi "YYYY-MM-DD" versi tabular. */
export function hijriToGregTab(y, m, d) {
  const jd = d + Math.ceil(29.5 * (m - 1)) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + EPOCH - 1;
  return new Date((jd - UNIX_JD) * 864e5).toISOString().slice(0, 10);
}

// Awal bulan pada Kalender Hijriah Indonesia 2026, Ditjen Bimas Islam.
const starts = ['2025-12-21','2026-01-20','2026-02-19','2026-03-21','2026-04-19',
  '2026-05-18','2026-06-16','2026-07-16','2026-08-14','2026-09-13',
  '2026-10-12','2026-11-11','2026-12-10','2027-01-09'];
// Acuan awal bulan juga tersedia untuk Rajab yang dimulai sebelum Januari 2026.
export function referenceStart(y,m) {
  const index = (y-1447)*12 + m-7;
  return starts[index] || hijriToGregTab(y,m,1);
}
export const serial = iso => Date.parse(iso + 'T00:00Z') / 864e5;

export function gregToHijri(iso, mode = 'auto') {
  const n = serial(iso);
  if (!Number.isFinite(n)) return null;
  if (mode === 'auto' && iso >= starts[0] && iso < '2027-02-08') {
    let i = starts.length - 1;
    while (starts[i] > iso) i--;
    return { ...shiftHijriMonth(1447, 7, i), d: n - serial(starts[i]) + 1,
      source: iso >= '2027-01-01' ? 'Almanak BMKG 2027' : 'Kalender Kemenag 2026', start: starts[i] };
  }
  const y = Math.floor((30 * (n + UNIX_JD - EPOCH) + 10646) / 10631);
  let m = 1;
  while (m < 12 && hijriToGregTab(y, m + 1, 1) <= iso) m++;
  const start = hijriToGregTab(y, m, 1);
  return { y, m, d: n - serial(start) + 1, source: 'Hisab urfi', start };
}

export const JAVA_MONTHS = ['Sura','Sapar','Mulud','Bakdamulud','Jumadilawal','Jumadilakir',
  'Rejeb','Ruwah','Pasa','Sawal','Sela','Besar'];
const windu = ['Alip','Ehe','Jimawal','Je','Dal','Be','Wawu','Jimakir'];
const lengths = [354,355,354,354,355,354,354,355];
export function jawa(iso) {
  const days = serial(iso) - serial('2006-01-31');
  let y = 1939 + 8 * Math.floor(days / 2835);
  let left = ((days % 2835) + 2835) % 2835;
  let pos = 0;
  while (left >= lengths[pos]) { left -= lengths[pos++]; y++; }
  if (y < 1867 || y > 1986 || (y === 1986 && left === 354)) return null;
  let m = 1;
  while (m < 12 && left >= (m % 2 ? 30 : 29)) { left -= m % 2 ? 30 : 29; m++; }
  return { y, m, d: left + 1, windu: windu[pos] };
}
/* Label lengkap, misal "9 Ramadan 1448 H". */
export function hijriLabel(h) {
  if (!h) return '—';
  return `${h.d} ${HIJRI_MONTHS[h.m - 1]} ${h.y} H`;
}

export function hijriOfGreg(dateStr) {
  return hijriLabel(gregToHijri(dateStr));
}

/* Bulan Hijriah sebelum/sesudah. */
export function shiftHijriMonth(y, m, n) {
  const idx = (y * 12 + (m - 1)) + n;
  return { y: Math.floor(idx / 12), m: (idx % 12 + 12) % 12 + 1 };
}
