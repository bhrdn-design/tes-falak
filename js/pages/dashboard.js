import { localDate, sunset } from '../lunar-local.js';
import { gregToHijri, hijriLabel } from '../hijri.js';
/* Dashboard: pusat cek lokasi dan ringkasan harian. */
import { $, esc, fmt, dms, hijri, masehi, hariMasehi, pasaran, dayAt, offsetOf, copyText, toast } from '../util.js';
import { state, setLoc, onChange, saveFavLoc, removeFavLoc, useFavLoc } from '../state.js';
import { FM } from '../falak.js';
import { geoSearch, geoReverse, elevation, timeZoneOf, zoneFromAdminArea, zoneFromLongitude, fetchRandomAyah } from '../api.js';
import { cacheGet, cacheSet } from '../storage.js';
import { nextSalat, countdown, formatTime } from '../schedule.js';

const OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SURABAYA = { lat: -7.2575, lon: 112.7521, label: 'Surabaya, Jawa Timur' };

let el = null, map = null, marker = null, layers = {}, seq = 0;
let nextInfo = null, ayahDate = null, ayahData = null, searchResults = [];

function template() {
  return `
  <header>
    <p class="eb">Pusat lokasi &amp; ringkasan</p>
    <h1>Dashboard</h1>
  </header>
  <div class="two">
    <div class="side">
      <section class="card" aria-labelledby="hLok">
        <h2 id="hLok">Lokasi</h2>
        <form id="searchForm" class="row sp1" role="search">
          <label style="flex:1 1 180px">Kota, desa, atau masjid
            <input id="q" placeholder="Contoh: Masjid Istiqlal" autocomplete="off" required maxlength="120">
          </label>
          <button class="btn" type="submit" style="align-self:flex-end">Cari</button>
        </form>
        <div id="results" class="sp1" aria-live="polite"></div>
        <div class="row sp1 between">
          <button class="btn pri" id="gps" type="button">Deteksi GPS akurat</button>
          <div class="seg" role="group" aria-label="Layer peta">
            <button id="lOsm" type="button" aria-pressed="true">Peta</button>
            <button id="lSat" type="button" aria-pressed="false">Satelit</button>
          </div>
        </div>
        <div id="map" class="map tall sp1" role="region" aria-label="Peta lokasi"></div>
        <p class="muted" style="font-size:13px;margin:8px 0 0">Klik peta atau geser penanda untuk memilih lokasi.</p>
        <div class="grid2 sp1">
          <label>Lintang (°)<input id="lat" type="number" step="any" min="-90" max="90" inputmode="decimal"></label>
          <label>Bujur (°)<input id="lon" type="number" step="any" min="-180" max="180" inputmode="decimal"></label>
          <label>Elevasi (m)<input id="el" type="number" step="any" inputmode="decimal"></label>
          <label>Zona UTC (jam)<input id="tz" type="number" step="any" min="-12" max="14" inputmode="decimal"></label>
        </div>
        <p class="mono" id="dmsLine" style="font-size:13px;margin:12px 0 0"></p>
        <p class="mono" id="zoneLine" style="font-size:13px;margin:4px 0 0"></p>
        <p id="addr" style="font-weight:700;margin:10px 0 0;word-break:break-word"></p>
        <p class="status" id="notice" role="status"></p>
        <div class="row sp1"><button class="btn sm" id="resetLoc" type="button">Kembali ke Surabaya</button></div>
      </section>
      <section class="card" aria-labelledby="hFav">
        <h2 id="hFav">Lokasi favorit</h2>
        <div id="favs" class="row sp1"></div>
        <form id="favForm" class="row sp1">
          <label style="flex:1 1 160px">Simpan lokasi ini sebagai
            <input id="favName" placeholder="Rumah, Masjid, Kantor" aria-label="Nama lokasi favorit" maxlength="30" required>
          </label>
          <button class="btn" type="submit" style="align-self:flex-end">Simpan</button>
        </form>
      </section>
    </div>

    <div class="stack">
      <section class="card hero" aria-labelledby="hHero">
        <p class="eb">Waktu lokal · <span id="hZone"></span></p>
        <div class="big num" id="hClock" aria-live="off">--:--:--</div>
        <dl class="kv" style="margin-top:10px">
          <dt>Masehi</dt><dd id="hMasehi" style="font-family:var(--fb);text-align:left">—</dd>
          <dt>Hijriah lokal</dt><dd id="hHijri" style="font-family:var(--fb);text-align:left">—</dd>
          <dt>Pasaran Jawa</dt><dd id="hPasar" style="font-family:var(--fb);text-align:left">—</dd>
        </dl>
      </section>
      <section class="card" aria-labelledby="hNext">
        <div class="row between"><h2 id="hNext">Salat berikutnya</h2><span class="chip" id="nextName">—</span></div>
        <div class="grid2 sp1">
          <div><small class="eb">Pukul</small><div class="mono" style="font:800 28px var(--fm);font-variant-numeric:tabular-nums" id="nextTime">—</div></div>
          <div><small class="eb">Hitung mundur</small><div class="mono" style="font:800 28px var(--fm);font-variant-numeric:tabular-nums" id="nextCount">—</div></div>
        </div>
        <dl class="kv sp1">
          <dt>Arah kiblat</dt><dd id="kibDeg">—</dd>
          <dt>Jarak ke Ka’bah</dt><dd id="kibDist">—</dd>
        </dl>
      </section>
      <section class="card" aria-labelledby="hAyat">
        <div class="row between"><h2 id="hAyat">Ayat hari ini</h2><button class="btn sm" id="ayahRandom" type="button">Acak lagi</button></div>
        <div id="ayahBox" class="sp1" aria-live="polite"><p class="muted">Memuat ayat…</p></div>
        <div class="row sp1">
          <button class="btn sm" id="ayahCopy" type="button">Salin ayat</button>
          <button class="btn sm" id="ayahOpen" type="button">Buka surah</button>
        </div>
        <small class="muted">Sumber: Al Quran Cloud (teks Utsmani &amp; terjemahan Indonesia).</small>
      </section>
    </div>
  </div>`;
}

function initMap() {
  const host = $('map');
  if (!window.L) { host.textContent = 'Peta memerlukan internet (Leaflet belum termuat).'; return; }
  host.textContent = '';
  const { lat, lon } = state.loc;
  map = L.map(host).setView([lat, lon], 12);
  layers.osm = L.tileLayer(OSM, { maxZoom: 19, attribution: '© OpenStreetMap' });
  layers.sat = L.tileLayer(ESRI, { maxZoom: 19, attribution: 'Tiles © Esri' });
  layers.osm.addTo(map);
  marker = L.marker([lat, lon], { draggable: true, title: 'Lokasi Anda' }).addTo(map);
  map.on('click', e => moveTo(e.latlng.lat, FM.mod(e.latlng.lng + 180) - 180));
  marker.on('dragend', () => { const p = marker.getLatLng(); moveTo(p.lat, FM.mod(p.lng + 180) - 180); });
}

function setLayer(kind) {
  if (!map) return;
  const other = kind === 'osm' ? 'sat' : 'osm';
  map.removeLayer(layers[other]);
  layers[kind].addTo(map);
  $('lOsm').setAttribute('aria-pressed', String(kind === 'osm'));
  $('lSat').setAttribute('aria-pressed', String(kind === 'sat'));
}

/* Tampilkan nilai lokasi saat ini ke seluruh input dan teks ringkas. */
function syncInputs() {
  const L_ = state.loc;
  $('lat').value = +L_.lat.toFixed(6);
  $('lon').value = +L_.lon.toFixed(6);
  $('el').value = Number.isFinite(L_.elev) ? L_.elev : 0;
  $('tz').value = Number.isFinite(L_.tz) ? L_.tz : 7;
  const a = Math.abs(L_.lat), b = Math.abs(L_.lon);
  $('dmsLine').textContent = `${dms(a, 2)} ${L_.lat < 0 ? 'LS' : 'LU'} · ${dms(b, 2)} ${L_.lon < 0 ? 'BB' : 'BT'}`;
  const z = L_.iana ? `${L_.iana}` : 'Manual';
  $('zoneLine').textContent = `Zona: ${z} · UTC${L_.tz >= 0 ? '+' : ''}${L_.tz}`;
  $('addr').textContent = L_.addr || L_.label || '';
  if (marker) {
    marker.setLatLng([L_.lat, L_.lon]);
    if (map && !map.getBounds().contains([L_.lat, L_.lon])) map.setView([L_.lat, L_.lon], map.getZoom());
  }
}

function shortLabel(a = {}, fallback = '') {
  const first = a.village || a.hamlet || a.suburb || a.town || a.city || a.municipality || a.county || '';
  const second = a.state || a.region || '';
  const s = [first, second].filter(Boolean).join(', ');
  return s || (fallback || '').split(',').slice(0, 2).join(',').trim();
}

function notice(t) { $('notice').textContent = t; }

/* Pindah lokasi: perbarui koordinat segera, lalu lengkapi alamat, elevasi, dan zona. */
async function moveTo(lat, lon, opts = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    notice('Koordinat tidak valid. Lintang −90…90, bujur −180…180.');
    return;
  }
  const tk = ++seq;
  lat = +lat.toFixed(6); lon = +lon.toFixed(6);
  setLoc({ lat, lon, label: opts.label || '', addr: opts.label || `${lat.toFixed(5)}°, ${lon.toFixed(5)}°` });
  if (map) map.setView([lat, lon], Math.max(map.getZoom(), 12));
  notice('Memuat alamat, elevasi, dan zona waktu…');

  const [rev, elv, tzn] = await Promise.allSettled([geoReverse(lat, lon), elevation(lat, lon), timeZoneOf(lat, lon)]);
  if (tk !== seq) return; // ada pergerakan lebih baru

  const msgs = [];
  const patch = {};
  const a = rev.status === 'fulfilled' ? rev.value.address : null;
  if (rev.status === 'fulfilled') {
    patch.addr = rev.value.name || patch.addr;
    if (!opts.label) patch.label = shortLabel(a, rev.value.name);
  } else msgs.push('Alamat tidak dapat dimuat (periksa internet). Koordinat tetap dipakai.');

  if (elv.status === 'fulfilled') patch.elev = Math.round(elv.value);
  else msgs.push('Elevasi otomatis gagal. Isi manual bila perlu.');

  let iana = null;
  if (tzn.status === 'fulfilled') iana = tzn.value;
  else {
    const cc = (a?.country_code || '').toLowerCase();
    const rule = a ? zoneFromAdminArea(a.state || a.region || '', cc) : null;
    if (rule) iana = rule.iana;
    else if (cc === 'id' || (!cc && lon > 94 && lon < 142 && lat > -11 && lat < 6)) iana = zoneFromLongitude(lon).iana;
    else msgs.push('Zona waktu dari bujur (estimasi). Periksa dan ubah manual bila perlu.');
    if (!iana) iana = null;
  }
  patch.iana = iana;
  patch.tz = Number(offsetOf(Date.now(), { iana, tz: Math.round(lon / 15) }));

  setLoc(patch);
  notice(msgs.join(' ') || 'Lokasi diperbarui.');
  refreshAll();
}

function refreshAll() {
  syncInputs();
  refreshNext();
}

/* Ringkasan real-time: waktu salat berikutnya dan arah kiblat. */
function refreshNext() {
  nextInfo = nextSalat(Date.now());
  const q = FM.qibla(state.loc.lat, state.loc.lon);
  $('kibDeg').textContent = Number.isFinite(q.az) ? `${fmt(q.az, 2)}° dari utara` : 'Di Ka’bah';
  $('kibDist').textContent = Number.isFinite(q.dist) ? `${fmt(q.dist, 1)} km` : '—';
  if (!nextInfo) { $('nextName').textContent = '—'; $('nextTime').textContent = '—'; return; }
  $('nextName').textContent = nextInfo.name;
  $('nextTime').textContent = formatTime(nextInfo.epoch);
}

function updateHero(now) {
  const off = offsetOf(now, state.loc);
  const local = new Date(now + off * 36e5);
  const p = n => String(n).padStart(2, '0');
  $('hClock').textContent = `${p(local.getUTCHours())}:${p(local.getUTCMinutes())}:${p(local.getUTCSeconds())}`;
  $('hZone').textContent = state.loc.iana ? state.loc.iana : `UTC${off >= 0 ? '+' : ''}${off}`;
  const today = dayAt(now, state.loc);
  $('hMasehi').textContent = `${hariMasehi(today)}, ${masehi(today)}`;
  const ss=sunset(today), base=ss!==null && Date.now()>=ss ? new Date(Date.parse(today+'T12:00Z')+864e5).toISOString().slice(0,10):today;
  try { $('hHijri').textContent=hijriLabel(localDate(base)); } catch {$('hHijri').textContent='Hisab lokal belum tersedia';}
  $('hPasar').textContent = pasaran(base);
  if (nextInfo && now >= nextInfo.epoch) refreshNext();
  if (nextInfo) $('nextCount').textContent = countdown(nextInfo.epoch - now);
}

/* ---------- Hasil pencarian ---------- */
function renderResults(list) {
  searchResults = list;
  $('results').innerHTML = list.length
    ? '<div class="tagrow">' + list.map((r, i) => `<button class="btn sm" type="button" data-res="${i}">${esc(r.name.split(',').slice(0, 3).join(','))}</button>`).join('') + '</div>'
    : '<p class="muted">Lokasi tidak ditemukan. Coba nama yang lebih umum atau isi koordinat langsung.</p>';
}

/* ---------- Ayat ---------- */
function renderAyah(a) {
  $('ayahBox').innerHTML = `
    <p class="arab" lang="ar">${esc(a.arab)}</p>
    <p>${esc(a.terjemahan)}</p>
    <p class="muted" style="font-size:13px">QS. ${esc(a.namaLatin)} ${a.surah}:${a.ayat}${a.juz ? ' · Juz ' + a.juz : ''}${a.halaman ? ' · Halaman ' + a.halaman : ''}</p>`;
}
async function loadAyahToday() {
  const today = dayAt(Date.now(), state.loc);
  if (ayahDate === today && ayahData) return renderAyah(ayahData);
  const cached = await cacheGet('ayat-hari:' + today);
  if (cached) { ayahDate = today; ayahData = cached; return renderAyah(cached); }
  return randomAyah(today);
}
async function randomAyah(cacheFor = null) {
  $('ayahBox').innerHTML = '<p class="muted">Memuat ayat…</p>';
  try {
    const a = await fetchRandomAyah();
    ayahData = a;
    if (cacheFor) { ayahDate = cacheFor; await cacheSet('ayat-hari:' + cacheFor, a); }
    renderAyah(a);
  } catch {
    $('ayahBox').innerHTML = '<p class="bad">Ayat belum dapat dimuat. Sambungkan internet lalu tekan Acak lagi.</p>';
  }
}

/* ---------- Favorit ---------- */
function renderFavs() {
  const favs = state.favLoc;
  $('favs').innerHTML = favs.length
    ? favs.map(f => `<span class="row" style="gap:4px"><button class="chip cy" style="cursor:pointer" type="button" data-fav="${esc(f.name)}">${esc(f.name)}</button><button class="btn sm warn" type="button" data-del="${esc(f.name)}" aria-label="Hapus ${esc(f.name)}">×</button></span>`).join('')
    : '<p class="muted" style="font-size:13px">Belum ada favorit. Simpan lokasi yang sering dipakai.</p>';
}

/* ---------- Event ---------- */
function bind() {
  $('searchForm').addEventListener('submit', async e => {
    e.preventDefault();
    const q = $('q').value.trim();
    if (!q) return;
    notice('Mencari…');
    $('results').innerHTML = '';
    try {
      const list = await geoSearch(q);
      notice(list.length ? 'Pilih hasil yang sesuai.' : '');
      renderResults(list);
    } catch (err) {
      notice(err.message || 'Pencarian gagal. Periksa internet.');
      renderResults([]);
    }
  });

  $('results').addEventListener('click', e => {
    const b = e.target.closest('[data-res]');
    if (!b) return;
    const r = searchResults[+b.dataset.res];
    if (!r) return;
    $('results').innerHTML = '';
    moveTo(r.lat, r.lon, { label: r.name.split(',').slice(0, 2).join(',').trim() });
  });

  $('gps').addEventListener('click', () => {
    if (!navigator.geolocation) return notice('Perangkat ini tidak mendukung GPS. Gunakan pencarian atau isi koordinat.');
    notice('Menunggu izin lokasi…');
    navigator.geolocation.getCurrentPosition(
      p => moveTo(p.coords.latitude, p.coords.longitude),
      err => notice(err.code === 1 ? 'Izin lokasi ditolak. Aktifkan di pengaturan browser atau isi koordinat.' : 'GPS belum dapat membaca posisi. Coba di tempat terbuka.'),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  });

  $('lOsm').addEventListener('click', () => setLayer('osm'));
  $('lSat').addEventListener('click', () => setLayer('sat'));

  const latIn = () => { const a = parseFloat($('lat').value), b = parseFloat($('lon').value); moveTo(a, b); };
  $('lat').addEventListener('change', latIn);
  $('lon').addEventListener('change', latIn);
  $('el').addEventListener('change', () => {
    const v = parseFloat($('el').value);
    if (Number.isFinite(v)) { setLoc({ elev: v }); notice('Elevasi diubah manual dan disimpan.'); }
  });
  $('tz').addEventListener('change', () => {
    const v = parseFloat($('tz').value);
    if (Number.isFinite(v) && v >= -12 && v <= 14) {
      setLoc({ tz: v, iana: null });
      refreshAll();
      notice('Zona waktu diubah manual.');
    } else notice('Zona UTC harus antara −12 dan +14.');
  });

  $('resetLoc').addEventListener('click', () => moveTo(SURABAYA.lat, SURABAYA.lon, { label: SURABAYA.label }));

  $('favForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('favName').value.trim();
    if (!name) return;
    saveFavLoc(name);
    $('favName').value = '';
    toast(`Favorit “${name}” disimpan`);
  });
  $('favs').addEventListener('click', e => {
    const use = e.target.closest('[data-fav]');
    const del = e.target.closest('[data-del]');
    if (use) { useFavLoc(use.dataset.fav); refreshAll(); toast(`Lokasi: ${use.dataset.fav}`); }
    if (del) { removeFavLoc(del.dataset.del); toast('Favorit dihapus'); }
  });

  $('ayahRandom').addEventListener('click', () => randomAyah(null));
  $('ayahCopy').addEventListener('click', () => {
    const a = ayahData;
    if (!a) return toast('Ayat belum tersedia');
    copyText(`${a.arab}\n${a.terjemahan}\n(QS. ${a.namaLatin} ${a.surah}:${a.ayat})`);
  });
  $('ayahOpen').addEventListener('click', () => {
    const a = ayahData;
    if (!a?.surah) return toast('Ayat belum tersedia');
    location.hash = `#/quran/${a.surah}/${a.ayat}`;
  });
}

export default {
  id: 'dashboard',
  title: 'Dashboard',
  mounted: false,
  mount(root) {
    el = root;
    root.innerHTML = template();
    bind();
    initMap();
    onChange(kind => {
      if (kind === 'loc') { syncInputs(); refreshNext(); }
      if (kind === 'params') refreshNext();
      if (kind === 'favs') renderFavs();
    });
    syncInputs();
    renderFavs();
  },
  enter() {
    syncInputs();
    renderFavs();
    refreshNext();
    loadAyahToday();
    setTimeout(() => map && map.invalidateSize(), 60);
  },
  onTick(now) { if (el && !el.hidden) updateHero(now); }
};
