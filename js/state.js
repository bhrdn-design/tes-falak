/* State global. Lokasi dan parameter hisab tersimpan otomatis (localStorage)
   sehingga tidak kembali ke Surabaya setiap kali halaman dimuat ulang. */
import { prefs } from './storage.js';

export const DEFAULT_LOC = {
  lat: -7.2575, lon: 112.7521, elev: 10, tz: 7, iana: 'Asia/Jakarta',
  label: 'Surabaya, Jawa Timur', addr: 'Surabaya, Jawa Timur'
};

/* Preset kitab/metode. Sudut Subuh/Isya/Duha dalam derajat. */
export const METHODS = {
  irsyad:       { name: 'Irsyad al-Murid', fajr: -20, isha: -18, duha: 4.5, ikh: 0, asar: 1, datum: 'ut' },
  kemenag:      { name: 'Kemenag RI',      fajr: -20, isha: -18, duha: 4.5, ikh: 2, asar: 1, datum: 'loc' },
  muhammadiyah: { name: 'Muhammadiyah',    fajr: -18, isha: -18, duha: 4.5, ikh: 0, asar: 1, datum: 'loc' },
  mwl:          { name: 'MWL',             fajr: -18, isha: -17, duha: 4.5, ikh: 0, asar: 1, datum: 'loc' },
  custom:       { name: 'Kustom',          fajr: -20, isha: -18, duha: 4.5, ikh: 0, asar: 1, datum: 'ut' }
};

const DEFAULT_PARAMS = { method: 'irsyad', ...METHODS.irsyad, format: 'hms', hilalSrc: 'eph' };

const listeners = new Set();
export const state = {
  loc: { ...DEFAULT_LOC, ...(prefs.get('loc', {}) || {}) },
  params: { ...DEFAULT_PARAMS, ...(prefs.get('params', {}) || {}) },
  favLoc: prefs.get('favLoc', []) || []
};

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit(kind) { for (const fn of listeners) { try { fn(kind); } catch (e) { console.error(e); } } }

export function setLoc(patch, { persist = true, silent = false } = {}) {
  Object.assign(state.loc, patch);
  if (persist) prefs.set('loc', state.loc);
  if (!silent) emit('loc');
}

export function setParams(patch) {
  Object.assign(state.params, patch);
  prefs.set('params', state.params);
  emit('params');
}

/* Pilih metode: isi sudut sesuai preset. Metode "custom" mempertahankan nilai pengguna. */
export function applyMethod(key) {
  if (key === 'custom') return setParams({ method: 'custom' });
  const m = METHODS[key];
  if (!m) return;
  setParams({ method: key, fajr: m.fajr, isha: m.isha, duha: m.duha, ikh: m.ikh, asar: m.asar, datum: m.datum });
}

export function saveFavLoc(name) {
  const entry = { name, lat: state.loc.lat, lon: state.loc.lon, elev: state.loc.elev, tz: state.loc.tz, iana: state.loc.iana, addr: state.loc.addr };
  state.favLoc = [...state.favLoc.filter(f => f.name !== name), entry].slice(-12);
  prefs.set('favLoc', state.favLoc);
  emit('favs');
}
export function removeFavLoc(name) {
  state.favLoc = state.favLoc.filter(f => f.name !== name);
  prefs.set('favLoc', state.favLoc);
  emit('favs');
}
export function useFavLoc(name) {
  const f = state.favLoc.find(x => x.name === name);
  if (f) setLoc({ ...f, label: f.name }, { silent: false });
  return !!f;
}
