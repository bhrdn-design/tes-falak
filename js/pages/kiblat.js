/* Arah kiblat: azimuth, kompas live (sensor HP) atau kompas geser (desktop), peta lintasan,
   bayangan tongkat, rashdul kiblat, dan tabel perhitungan terpisah. */
import { $, esc, fmt, dms, hm, copyText, downloadCsv, dayAt, tableHtml, stepsHtml, toast, offsetOf } from '../util.js';
import { state, onChange } from '../state.js';
import { FM } from '../falak.js';

let el = null, map = null, layers = {}, polyline = null, heading = 0, sensorOn = false, rafId = 0, dateVal = null;
let dragLast = null;

const OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

function template() {
  const ticks = Array.from({ length: 72 }, (_, i) =>
    `<line x1="120" y1="${i % 6 === 0 ? 24 : 28}" x2="120" y2="36" transform="rotate(${i * 5} 120 120)" stroke="currentColor" stroke-width="${i % 6 === 0 ? 2.5 : 1.2}" opacity="${i % 6 === 0 ? 1 : .5}"/>`
  ).join('');
  return `
  <header>
    <p class="eb">Ka’bah ${dms(FM.KA.lat, 4)} LU · ${dms(FM.KA.lon, 4)} BT</p>
    <h1>Arah Kiblat</h1>
  </header>

  <div class="two">
    <div class="side">
      <section class="card" aria-labelledby="hKib">
        <h2 id="hKib">Kompas kiblat</h2>
        <div class="bigdeg num sp1" id="qDeg">—</div>
        <p class="muted" style="text-align:center;margin:4px 0 0" id="qDms">—</p>
        <svg class="compass sp1" id="dial" viewBox="0 0 240 240" role="img" aria-label="Kompas kiblat. Geser untuk simulasi bila sensor tidak tersedia." tabindex="0" style="touch-action:none;cursor:grab">
          <circle cx="120" cy="120" r="108" fill="var(--card)" stroke="currentColor" stroke-width="3"/>
          <g id="dialRot">
            ${ticks}
            <g text-anchor="middle" font-family="var(--fb)" font-weight="800" font-size="14">
              <text x="120" y="20">U</text><text x="120" y="232">S</text><text x="14" y="125">B</text><text x="226" y="125">T</text>
            </g>
            <g id="needle"><path d="M120 46l-12 74h24Z" fill="var(--lime)" stroke="#0B0B0F" stroke-width="2.5"/><path d="M120 194l-9-72h18Z" fill="var(--soft)" stroke="currentColor" stroke-width="2"/><circle cx="120" cy="44" r="6" fill="var(--sun)" stroke="#0B0B0F" stroke-width="2"/></g>
          </g>
          <circle cx="120" cy="120" r="5" fill="currentColor"/>
        </svg>
        <p class="status" id="sensorMsg" role="status" style="text-align:center">Sensor tidak tersedia. Geser kompas untuk simulasi.</p>
        <div class="row sp1" style="justify-content:center">
          <button class="btn pri" id="sensorBtn" type="button">Aktifkan kompas HP</button>
        </div>
        <dl class="kv sp1">
          <dt>Jarak ke Ka’bah</dt><dd id="qDist">—</dd>
        </dl>
      </section>
    </div>

    <div class="stack">
      <section class="card" aria-labelledby="hPeta">
        <div class="row between"><h2 id="hPeta">Peta lintasan kiblat</h2>
          <div class="seg" role="group" aria-label="Layer peta"><button id="kOsm" type="button" aria-pressed="true">Peta</button><button id="kSat" type="button" aria-pressed="false">Satelit</button></div>
        </div>
        <div id="kmap" class="map tall sp1" role="region" aria-label="Peta lintasan kiblat">Peta memerlukan internet</div>
        <p class="muted" style="font-size:13px;margin:8px 0 0">Cocokkan garis kiblat dengan atap atau bangunan untuk menentukan arah shaf secara visual.</p>
      </section>

      <section class="card" aria-labelledby="hBay">
        <div class="row between" style="align-items:flex-end">
          <h2 id="hBay">Bayangan tongkat tegak</h2>
          <label style="min-width:180px">Tanggal<input id="kDate" type="date"></label>
        </div>
        <div id="shadowOut" class="sp1"></div>
      </section>

      <section class="card" aria-labelledby="hRas">
        <h2 id="hRas">Rashdul kiblat global tahunan</h2>
        <div id="rashOut" class="sp1"></div>
      </section>

      <section class="card" aria-labelledby="hTabK">
        <div class="row between" style="align-items:flex-end">
          <div><h2 id="hTabK">Tabel perhitungan kiblat</h2>
          <p class="muted" style="margin:4px 0 0;font-size:13.5px">Trigonometri bola: Δλ, Q, dan jarak.</p></div>
          <button class="btn pri" id="copyK" type="button">Salin tabel</button>
        </div>
        <div id="stepsOut" class="sp1"></div>
        <div class="row sp1"><button class="btn cy" id="csvK" type="button">Ekspor CSV</button></div>
      </section>
    </div>
  </div>`;
}

/* ---------- Kompas ---------- */
function paintDial() {
  rafId = 0;
  const rot = $('dialRot');
  if (rot) rot.setAttribute('transform', `rotate(${-heading} 120 120)`);
}
function scheduleDial() { if (!rafId) rafId = requestAnimationFrame(paintDial); }

function setQiblaNeedle(az) {
  const n = $('needle');
  if (n) n.setAttribute('transform', `rotate(${az} 120 120)`);
}

function onOrientation(e) {
  let h = null;
  if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
  else if (typeof e.alpha === 'number') h = (360 - e.alpha + 360) % 360;
  if (h === null) return;
  heading = h;
  scheduleDial();
  const az = FM.qibla(state.loc.lat, state.loc.lon).az;
  const diff = FM.mod(az - heading + 180) - 180;
  $('sensorMsg').textContent = Math.abs(diff) < 3 ? 'Anda menghadap kiblat.' : `Putar ${Math.abs(diff).toFixed(0)}° ke ${diff > 0 ? 'kanan' : 'kiri'}.`;
}

async function toggleSensor() {
  if (sensorOn) {
    window.removeEventListener('deviceorientationabsolute', onOrientation);
    window.removeEventListener('deviceorientation', onOrientation);
    sensorOn = false;
    $('sensorBtn').textContent = 'Aktifkan kompas HP';
    $('sensorMsg').textContent = 'Sensor dimatikan. Geser kompas untuk simulasi.';
    return;
  }
  if (typeof DeviceOrientationEvent === 'undefined') {
    $('sensorMsg').textContent = 'Perangkat ini tidak memiliki sensor kompas. Gunakan geser manual.';
    return;
  }
  try {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      const r = await DeviceOrientationEvent.requestPermission();
      if (r !== 'granted') { $('sensorMsg').textContent = 'Izin sensor ditolak. Aktifkan di pengaturan Safari.'; return; }
    }
  } catch {
    $('sensorMsg').textContent = 'Izin sensor tidak dapat diminta di sini.';
    return;
  }
  const abs = 'ondeviceorientationabsolute' in window;
  window.addEventListener(abs ? 'deviceorientationabsolute' : 'deviceorientation', onOrientation);
  sensorOn = true;
  $('sensorBtn').textContent = 'Matikan kompas HP';
  $('sensorMsg').textContent = 'Menunggu data sensor…';
}

function bindDial() {
  const dial = $('dial');
  const angleOf = e => {
    const r = dial.getBoundingClientRect();
    return Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180 / Math.PI;
  };
  dial.addEventListener('pointerdown', e => { dragLast = angleOf(e); dial.setPointerCapture(e.pointerId); dial.style.cursor = 'grabbing'; });
  dial.addEventListener('pointermove', e => {
    if (dragLast === null) return;
    const cur = angleOf(e);
    const d = FM.mod(cur - dragLast + 180) - 180;
    heading = FM.mod(heading + d);
    dragLast = cur;
    scheduleDial();
    const az = FM.qibla(state.loc.lat, state.loc.lon).az;
    const diff = FM.mod(az - heading + 180) - 180;
    $('sensorMsg').textContent = Math.abs(diff) < 3 ? 'Anda menghadap kiblat.' : `Putar ${Math.abs(diff).toFixed(0)}° ke ${diff > 0 ? 'kanan' : 'kiri'}.`;
  });
  const end = () => { dragLast = null; dial.style.cursor = 'grab'; };
  dial.addEventListener('pointerup', end);
  dial.addEventListener('pointercancel', end);
  dial.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      heading = FM.mod(heading + (e.key === 'ArrowRight' ? 5 : -5));
      scheduleDial();
      e.preventDefault();
    }
  });
}

/* ---------- Peta (dibuat saat masuk, dihapus saat keluar) ---------- */
function mountMap() {
  const host = $('kmap');
  if (!window.L) { host.textContent = 'Peta memerlukan internet (Leaflet belum termuat).'; return; }
  unmountMap();
  host.textContent = '';
  const { lat, lon } = state.loc;
  map = L.map(host).setView([lat, lon], 4);
  layers.osm = L.tileLayer(OSM, { maxZoom: 19, attribution: '© OpenStreetMap' });
  layers.sat = L.tileLayer(ESRI, { maxZoom: 19, attribution: 'Tiles © Esri' });
  layers.osm.addTo(map);
  const pts = FM.route(lat, lon);
  if (pts.length) {
    polyline = L.polyline(pts.map(([a, b]) => [a, b]), { color: '#0B0B0F', weight: 4 }).addTo(map);
    map.fitBounds(polyline.getBounds(), { padding: [24, 24] });
  }
  L.circleMarker([lat, lon], { radius: 8, color: '#0B0B0F', fillColor: '#00F0FF', fillOpacity: 1, weight: 2 }).bindTooltip('Lokasi Anda').addTo(map);
  L.circleMarker([FM.KA.lat, FM.KA.lon], { radius: 9, color: '#0B0B0F', fillColor: '#FFD600', fillOpacity: 1, weight: 2 }).bindTooltip('Ka’bah').addTo(map);
}
function unmountMap() {
  if (map) { map.remove(); map = null; }
  polyline = null; layers = {};
}
function setMapLayer(kind) {
  if (!map) return;
  const other = kind === 'osm' ? 'sat' : 'osm';
  map.removeLayer(layers[other]);
  layers[kind].addTo(map);
  $('kOsm').setAttribute('aria-pressed', String(kind === 'osm'));
  $('kSat').setAttribute('aria-pressed', String(kind === 'sat'));
}

/* ---------- Render data ---------- */
function render() {
  if (!el) return;
  const { lat, lon } = state.loc;
  const q = FM.qibla(lat, lon);
  const d = dateVal || dayAt(Date.now(), state.loc);
  dateVal = d;
  $('kDate').value = d;

  if (!Number.isFinite(q.az)) {
    $('qDeg').textContent = '—';
    $('qDms').textContent = 'Anda berada di Ka’bah. Semua arah adalah kiblat.';
    $('qDist').textContent = '0 km';
    return;
  }
  $('qDeg').textContent = fmt(q.az, 4) + '°';
  $('qDms').textContent = `${dms(q.az, 2)} dari utara sejati, searah jarum jam`;
  $('qDist').textContent = `${fmt(q.dist, 1)} km`;
  setQiblaNeedle(q.az);
  scheduleDial();

  const z = offsetOf(Date.parse(d + 'T12:00Z'), state.loc);
  const sh = FM.shadowQibla({ date: d, lat, lon, tz: z, elev: state.loc.elev || 0 });
  $('shadowOut').innerHTML = sh.length
    ? tableHtml(sh.map(([l, h]) => [esc(l), hm(h), 'WIB']))
    : '<p class="muted">Tidak ada peristiwa bayangan pada tanggal ini.</p>';

  const year = +d.slice(0, 4);
  const rk = FM.rashdulKiblat(year);
  $('rashOut').innerHTML = rk.length
    ? tableHtml(rk.map(r => {
        const epoch = Date.UTC(r.y, r.m - 1, r.d) + r.ut * 36e5;
        const local = dayAt(epoch, state.loc);
        return [`Rashdul kiblat ${r.d}/${r.m}/${r.y}`, `${local} ${hm(FM.mod(r.ut + offsetOf(epoch, state.loc)))}`, ''];
      }))
      + '<small class="muted">Matahari tepat di atas Ka’bah. Pada jam ini bayangan benda tegak menunjuk berlawanan arah kiblat.</small>'
    : '<p class="muted">Tidak ada data rashdul untuk tahun ini.</p>';

  $('stepsOut').innerHTML = stepsHtml([
    { t: 'Δλ, Q, dan jarak', r: q.steps.map(([k, v]) => [k, v, '']) }
  ]);
  $('stepsOut').dataset.rows = JSON.stringify(q.steps);
  if (map) {
    map.remove();
    mountMap();
  }
}

function bind() {
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'sensorBtn') return toggleSensor();
    if (b.id === 'kOsm') return setMapLayer('osm');
    if (b.id === 'kSat') return setMapLayer('sat');
    if (b.id === 'copyK') {
      const rows = JSON.parse($('stepsOut').dataset.rows || '[]');
      copyText(rows.map(([k, v]) => `${k}\t${v}`).join('\n'));
    }
    if (b.id === 'csvK') {
      const rows = JSON.parse($('stepsOut').dataset.rows || '[]');
      downloadCsv(`kiblat-${state.loc.lat.toFixed(3)}_${state.loc.lon.toFixed(3)}.csv`, [['Langkah', 'Hasil'], ...rows]);
    }
  });
  el.addEventListener('change', e => {
    if (e.target.id === 'kDate') { dateVal = e.target.value; render(); }
  });
}

export default {
  id: 'kiblat',
  title: 'Arah Kiblat',
  mounted: false,
  mount(root) {
    el = root;
    root.innerHTML = template();
    bind();
    bindDial();
    onChange(k => { if (k === 'loc' && el && !el.hidden) render(); });
    if (!('ondeviceorientation' in window) && !('ondeviceorientationabsolute' in window)) {
      $('sensorBtn').disabled = true;
    }
  },
  enter() {
    render();
    setTimeout(() => {
      if (!el || el.hidden) return; // pengguna sudah pindah halaman
      mountMap();
    }, 40);
  },
  leave() {
    // Bersihkan instance Leaflet agar tidak terjadi kebocoran memori saat berpindah halaman.
    unmountMap();
    if (sensorOn) toggleSensor();
  }
};
