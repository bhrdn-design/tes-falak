/* Pengendali inti: router berbasis hash (Back/Forward browser & HP bekerja),
   tema terang/gelap di top bar, jam lokal, dan siklus hidup halaman. */
import { $, offsetOf } from './util.js';
import { prefs } from './storage.js';
import { state, onChange } from './state.js';
import { startAdzanEngine } from './adzan.js';
import { updateTicker } from './ticker.js';
import dashboard from './pages/dashboard.js';
import salat from './pages/salat.js';
import hilal from './pages/hilal.js';
import kiblat from './pages/kiblat.js';
import quran from './pages/quran.js';
import doa from './pages/doa.js';

import kalender from './pages/kalender.js';
const PAGES = { kalender, dashboard, salat, hilal, kiblat, quran, doa };
let current = null;
let currentRoute = null;

/* ---------- Tema ---------- */
function isDark() {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
}
function applyTheme(mode) {
  const root = document.documentElement;
  if (mode === 'dark' || mode === 'light') root.dataset.theme = mode;
  else root.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
  const dark = isDark();
  const btn = $('themeBtn');
  btn.textContent = dark ? 'Mode siang' : 'Mode malam';
  btn.setAttribute('aria-pressed', String(dark));
  btn.setAttribute('aria-label', dark ? 'Ganti ke mode siang' : 'Ganti ke mode malam');
}
function initTheme() {
  applyTheme(prefs.get('theme', null));
  $('themeBtn').addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';
    prefs.set('theme', next);
    applyTheme(next);
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (!prefs.get('theme', null)) applyTheme(null);
  });
}

/* ---------- Jam & zona ---------- */
function zoneLabel(off) {
  const map = { 7: 'WIB', 8: 'WITA', 9: 'WIT' };
  return map[off] ?? `UTC${off >= 0 ? '+' : ''}${off}`;
}
function tickClock() {
  const now = Date.now();
  const off = offsetOf(now, state.loc);
  const local = new Date(now + off * 36e5);
  const p = n => String(n).padStart(2, '0');
  $('clock').textContent = `${p(local.getUTCHours())}:${p(local.getUTCMinutes())}:${p(local.getUTCSeconds())}`;
  $('zoneChip').textContent = zoneLabel(off);
  $('locChip').textContent = state.loc.label || state.loc.addr || `${state.loc.lat.toFixed(3)}, ${state.loc.lon.toFixed(3)}`;
  try { updateTicker(now); } catch (e) { console.error(e); }
  if (current?.onTick) current.onTick(now);
}

/* ---------- Router ---------- */
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [route, ...rest] = raw.split('/');
  const name = PAGES[route] ? route : 'dashboard';
  return { name, args: rest.map(decodeURIComponent) };
}

function setActive(name) {
  document.querySelectorAll('.nav-btn[data-route], .tabbar [data-route]').forEach(b => {
    if (b.dataset.route === name) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  document.querySelectorAll('main > .page').forEach(sec => {
    sec.hidden = sec.dataset.page !== name;
  });
}

function route() {
  const { name, args } = parseHash();
  const page = PAGES[name];
  const key = name + '/' + args.join('/');
  if (currentRoute === key && current === page) return;

  if (current && current !== page) { try { current.leave?.(); } catch (e) { console.error(e); } }
  current = page;
  currentRoute = key;

  const el = document.getElementById('page-' + name);
  if (!page.mounted) { page.mount(el); page.mounted = true; }
  setActive(name);
  $('pageTitle').textContent = page.title;
  document.title = `${page.title} · Rumah Falak`;
  try { page.enter(args); } catch (e) { console.error(e); }
  // Fokus ke judul halaman agar pembaca layar mengumumkan perpindahan.
  const h = el.querySelector('h1');
  if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function initNav() {
  document.addEventListener('click', e => {
    const b = e.target.closest('.nav-btn[data-route], .tabbar [data-route]');
    if (!b) return;
    const target = '#/' + b.dataset.route;
    if (location.hash !== target) location.hash = target;
    else route();
  });
  window.addEventListener('hashchange', route);
  window.addEventListener('popstate', route);
}

/* ---------- Dialog Tentang ---------- */
function initAbout() {
  const dlg = $('about');
  $('aboutBtn').addEventListener('click', () => dlg.showModal());
}

/* ---------- Start ---------- */
function start() {
  initTheme();
  initAbout();
  const railButton=$('railToggle');
  function rail(closed){
    document.documentElement.classList.toggle('rail-closed',closed);
    railButton.setAttribute('aria-expanded',String(!closed));
    railButton.textContent=closed?'☰ Buka menu':'☰ Tutup menu';
  }
  rail(prefs.get('railClosed',false));
  railButton.onclick=()=>{const closed=!document.documentElement.classList.contains('rail-closed');rail(closed);prefs.set('railClosed',closed);};
  if('serviceWorker' in navigator && ['https:','http:'].includes(location.protocol)) navigator.serviceWorker.register('./sw.js').catch(()=>{});
  initNav();

  // Lengkapi kerangka halaman sebelum route pertama.
  if (!location.hash) history.replaceState(null, '', '#/kalender');

  // Sinkronkan lokasi: perubahan apa pun langsung tercermin di top bar.
  onChange(kind => { if (kind === 'loc') tickClock(); });

  setInterval(tickClock, 1000);
  tickClock();

  startAdzanEngine((name, time) => {
    const t = document.getElementById('toast');
    if (t) { t.textContent = `Waktunya ${name} (${time})`; t.hidden = false; setTimeout(() => (t.hidden = true), 6000); }
  });

  route();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();

/* Sinyal bahwa app siap (dipakai uji otomatis). */
document.documentElement.dataset.ready = '1';
