/* Teks berjalan di atas halaman: hari & tanggal Masehi, pasaran, Hijriah, jam lokal,
   dan salat berikutnya beserta hitung mundur. Diperbarui setiap detik lewat ui.js.
   Hanya isi teks yang berubah, sehingga animasi gulir tidak ikut ter-reset. */
import { esc, dayAt, offsetOf, pasaran, hariMasehi, masehi, addDays } from './util.js';
import { state } from './state.js';
import { localDate, sunset } from './lunar-local.js';
import { gregToHijri, hijriLabel } from './hijri.js';
import { nextSalat, localClock, countdown } from './schedule.js';

const SALAT_IKON = { Subuh: '🌄', Zuhur: '☀️', Asar: '🌤️', Magrib: '🌇', Isya: '🌙' };
const ZONA = { 7: 'WIB', 8: 'WITA', 9: 'WIT' };
let hijriKunci = '', hijriTeks = '—', terakhir = '';

/* Tanggal Hijriah mengikuti aturan halaman Hisab Hilal: berganti setelah magrib.
   Hasil kitab hanya di-cache bila berhasil, agar fallback tidak tertahan. */
function hijriUntuk(now, hari) {
  let ss = null;
  try { ss = sunset(hari); } catch { ss = null; }
  const d = ss !== null && now >= ss ? addDays(hari, 1) : hari;
  if (d === hijriKunci) return hijriTeks;
  try {
    const h = localDate(d);
    if (!h) throw new Error('kosong');
    hijriKunci = d; hijriTeks = hijriLabel(h);
    return hijriTeks;
  } catch {
    try { return hijriLabel(gregToHijri(d)); } catch { return '—'; }
  }
}

export function updateTicker(now = Date.now()) {
  const el = document.querySelectorAll('[data-ticker]');
  if (!el.length) return;
  const loc = state.loc;
  const hari = dayAt(now, loc);
  const off = offsetOf(now, loc);
  const zona = ZONA[off] ?? `UTC${off >= 0 ? '+' : ''}${off}`;
  const nx = nextSalat(now);
  const item = [
    `📅 ${esc(hariMasehi(hari))}, ${esc(masehi(hari))}`,
    `🔷 Pasaran ${esc(pasaran(hari))}`,
    `🌙 ${esc(hijriUntuk(now, hari))}`,
    `🕐 <b>${localClock(now, loc, true)}</b> ${zona}`,
    nx
      ? `${SALAT_IKON[nx.name] || '🕌'} Salat ${esc(nx.name)} <b>${localClock(nx.epoch, loc, false)}</b> · sisa ${countdown(nx.epoch - now)}`
      : '🕌 Jadwal salat berikutnya tidak tersedia',
    `📍 ${esc(loc.label || 'Lokasi Anda')}`
  ];
  const html = item.map(t => `<span class="tk">${t}</span><span class="tk-dot" aria-hidden="true">✦</span>`).join('');
  if (html === terakhir) return;
  terakhir = html;
  el.forEach(n => { n.innerHTML = html; });
}
