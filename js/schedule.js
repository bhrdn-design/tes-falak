/* Jadwal harian dan hitung mundur salat. Dipakai bersama oleh Dashboard,
   halaman Waktu Salat, dan pengingat adzan. */
import { FM } from './falak.js';
import { state } from './state.js';
import { noonOffset, offsetOf, dayAt } from './util.js';

export const NAMES = ['Imsak', 'Subuh', 'Terbit', 'Duha', 'Zuhur', 'Asar', 'Magrib', 'Isya'];
export const SALAT = ['Subuh', 'Zuhur', 'Asar', 'Magrib', 'Isya'];

/* Mengembalikan jam lokal (desimal) dan epoch UTC untuk setiap peristiwa. */
export function computeSchedule(dateStr, loc = state.loc, p = state.params) {
  const z = noonOffset(dateStr, loc);
  const r = FM.prayer({
    date: dateStr,
    lat: loc.lat, lon: loc.lon, elev: loc.elev || 0,
    tz: z,
    asar: Number(p.asar) || 1,
    ikh: Number(p.ikh) || 0,
    datum: p.datum || 'ut',
    fajr: Number(p.fajr), isha: Number(p.isha), duha: Number(p.duha)
  });
  const base = Date.parse(dateStr + 'T00:00Z');
  const epochs = r.times.map(h => {
    if (!Number.isFinite(h)) return NaN;
    const approx = base + (h - z) * 36e5;
    const off = offsetOf(approx, loc);
    return base + (h - off) * 36e5;
  });
  return { date: dateStr, z, r, times: r.times, epochs, steps: r.steps, dek: r.dek, DZ: r.DZ };
}

/* Salat berikutnya setelah waktu `now` (epoch ms). Lewat tengah malam otomatis ke esok hari. */
export function nextSalat(now = Date.now(), loc = state.loc, p = state.params) {
  const today = dayAt(now, loc);
  const cands = [];
  for (const d of [today, nextDay(today)]) {
    const s = computeSchedule(d, loc, p);
    SALAT.forEach(name => {
      const idx = NAMES.indexOf(name);
      const e = s.epochs[idx];
      if (Number.isFinite(e)) cands.push({ name, epoch: e, date: d });
    });
  }
  cands.sort((a, b) => a.epoch - b.epoch);
  return cands.find(c => c.epoch > now) ?? null;
}

export function nextDay(dateStr) {
  const d = new Date(dateStr + 'T00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/* Format "HH:MM:SS" dari epoch dalam zona lokal. */
export function localClock(epoch, loc = state.loc, withSec = true) {
  const local = new Date(epoch + offsetOf(epoch, loc) * 36e5);
  const p = n => String(n).padStart(2, '0');
  return `${p(local.getUTCHours())}:${p(local.getUTCMinutes())}${withSec ? ':' + p(local.getUTCSeconds()) : ''}`;
}

/* Hitung mundur "jj:mm:dd" ke epoch target. */
export function countdown(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00:00';
  const t = Math.floor(ms / 1000);
  const p = n => String(n).padStart(2, '0');
  return `${p(Math.floor(t / 3600))}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}`;
}

/* Format jam sesuai preferensi pengguna (HH:MM:SS atau HH:MM). */
export function formatTime(epoch, loc = state.loc, p = state.params) {
  return localClock(epoch, loc, p.format !== 'hm');
}
