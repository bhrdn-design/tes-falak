import { localStart } from '../lunar-local.js';
/* Waktu Salat: dua sub-tab terpisah.
   1) Jadwal & grafik: hero countdown, lintasan Matahari, 8 waktu, jadwal bulanan, pengingat adzan.
   2) Tabel perhitungan: tahapan hisab lengkap dengan salin dan ekspor CSV. */
import { $, esc, fmt, dms, copyText, downloadCsv, dayAt, toast, stepsHtml } from '../util.js';
import { state, setParams, setLoc, applyMethod, METHODS, onChange } from '../state.js';
import { FM } from '../falak.js';
import { computeSchedule, nextSalat, NAMES, SALAT, countdown, localClock } from '../schedule.js';
import { adzan, stopAdzanSound, sendNotice, saveAdzan, unlockAudio, requestNotifPermission, playAdzanSound, uploadAdzanFile, removeAdzanFile } from '../adzan.js';
import { HIJRI_MONTHS, gregToHijri, hijriLabel, shiftHijriMonth } from '../hijri.js';
import { referenceStart, serial } from '../hijri.js';
import { addDays } from '../util.js';

let followDay=true;
let el = null, tab = 'jadwal', date = null, nextInfo = null;
let mHy = null, mHm = null, monthSeq = 0;

const SKRIPSI = { date: '2022-04-04', lat: -7.2575, lon: 112.7521, label: 'Surabaya, Jawa Timur', tz: 7 };

function template() {
  return `
  <header>
    <p class="eb">Irsyad al-Murid · Kemenag · Muhammadiyah · MWL · Kustom</p>
    <h1>Waktu Salat</h1>
  </header>

  <section class="card" aria-labelledby="hParam">
    <div class="row between" style="align-items:flex-end">
      <h2 id="hParam">Kitab &amp; parameter</h2>
      <span class="chip" id="methodChip">Irsyad al-Murid</span>
    </div>
    <div class="grid3 sp1">
      <label>Metode / kitab
        <select id="method">
          <option value="irsyad">Irsyad al-Murid</option>
          <option value="kemenag">Kemenag RI (−20° / −18°, ikhtiyat 2 mnt)</option>
          <option value="muhammadiyah">Muhammadiyah (−18° / −18°)</option>
          <option value="mwl">MWL (−18° / −17°)</option>
          <option value="custom">Kustom</option>
        </select>
      </label>
      <label>Tanggal hisab
        <input id="date" type="date">
      </label>
      <label>Format jam
        <select id="format">
          <option value="hms">HH:MM:SS</option>
          <option value="hm">HH:MM</option>
        </select>
      </label>
    </div>
    <div class="grid4 sp1">
      <label>Subuh (°)<input id="fajr" type="number" step="0.1" min="-30" max="-5"></label>
      <label>Isya (°)<input id="isha" type="number" step="0.1" min="-30" max="-5"></label>
      <label>Duha (°)<input id="duha" type="number" step="0.1" min="1" max="10"></label>
      <label>Ikhtiyat (menit)
        <select id="ikh"><option>0</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select>
      </label>
    </div>
    <div class="grid2 sp1">
      <label>Mazhab asar
        <select id="asar"><option value="1">Syafi’i · jumhur (bayang-bayang ×1)</option><option value="2">Hanafi (bayang-bayang ×2)</option></select>
      </label>
      <label>Data Matahari
        <select id="datum"><option value="ut">12:00 UT · sesuai kitab</option><option value="loc">Tengah hari lokal</option></select>
      </label>
    </div>
    <p class="status" id="paramNote">Mengubah sudut atau mazhab akan otomatis beralih ke mode Kustom.</p>
  </section>

  <div class="seg" role="tablist" aria-label="Tampilan waktu salat">
    <button type="button" id="tabJadwal" role="tab" aria-pressed="true">Jadwal &amp; grafik</button>
    <button type="button" id="tabTabel" role="tab" aria-pressed="false">Tabel perhitungan</button>
  </div>

  <div id="panelJadwal" class="stack" role="tabpanel"></div>
  <div id="panelTabel" class="stack" role="tabpanel" hidden></div>`;
}

/* ---------- Panel 1: jadwal & grafik ---------- */
function arcSvg(s) {
  const W = 720, H = 180;
  const x = h => 34 + (h / 24) * (W - 68);
  const y = a => 130 - Math.max(-18, Math.min(90, a)) * (96 / 90);
  const { lat } = state.loc;
  const pts = [];
  for (let h = 0; h <= 24.001; h += 0.1) pts.push([x(h), y(FM.sunAlt(lat, s.dek, (h - s.DZ) * 15))]);
  const path = 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
  const marks = ['Subuh', 'Terbit', 'Zuhur', 'Asar', 'Magrib', 'Isya'].map((n, k) => {
    const h = s.times[NAMES.indexOf(n)];
    if (!Number.isFinite(h)) return '';
    const yy = k % 2 ? 170 : 150;
    return `<g><line x1="${x(h)}" x2="${x(h)}" y1="${y(0) - 8}" y2="${y(0) + 8}" stroke="currentColor" stroke-width="2"/>
      <text x="${x(h)}" y="${yy}" text-anchor="middle">${n}</text></g>`;
  }).join('');
  const hours = [0, 6, 12, 18, 24].map(h => `<text x="${x(h)}" y="12" text-anchor="middle">${String(h).padStart(2, '0')}</text>`).join('');
  return `<svg class="arc" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik lintasan Matahari dan waktu salat hari ini">
    <line x1="${x(0)}" x2="${x(24)}" y1="${y(0)}" y2="${y(0)}" stroke="currentColor" stroke-opacity=".4" stroke-dasharray="4 4"/>
    ${shadeRect(s, x, y)}
    <path d="${path}" fill="none" stroke="currentColor" stroke-width="3"/>
    <g>${hours}</g>${marks}</svg>`;
}

function shadeRect(s, x, y) {
  const a = s.times[1], b = s.times[7];
  if (!Number.isFinite(a) || !Number.isFinite(b)) return '';
  return `<rect x="${x(a)}" y="${y(90)}" width="${x(b) - x(a)}" height="${y(0) - y(90)}" fill="var(--soft)" opacity=".6"/>`;
}

function timesGrid(s) {
  const epochs = s.epochs;
  return NAMES.map((n, i) => {
    const e = epochs[i];
    const txt = Number.isFinite(e) ? localClock(e, state.loc, state.params.format !== 'hm') : '—';
    const isNow = nextInfo && nextInfo.name === n && nextInfo.date === s.date;
    return `<div class="tcell ${isNow ? 'on' : ''} ${['Imsak', 'Terbit', 'Duha'].includes(n) ? 'dim' : ''}">
      <small>${n}</small><b>${txt}</b></div>`;
  }).join('');
}

async function renderMonthly() {
  if (!el) return;
  const out = $('monthOut');
  if (!out) return;
  const seqNo = ++monthSeq;
  out.innerHTML = '<p class="muted">Menghitung awal bulan dari hisab…</p>';
  let start, length; try { start = localStart(mHy,mHm);
  const next = shiftHijriMonth(mHy,mHm,1);
  length = serial(localStart(next.y,next.m)) - serial(start); } catch {out.textContent="Hisab lokal tidak tersedia di lokasi ini.";return;}
  const md = {start,length,days:Array.from({length},(_,i)=>({d:i+1,greg:addDays(start,i)}))};
  const rows = md.days.map(({ d, greg }) => {
    const sch = computeSchedule(greg);
    const t = i => Number.isFinite(sch.epochs[i]) ? localClock(sch.epochs[i], state.loc, state.params.format !== 'hm') : '—';
    const dayLabel = `${d} ${HIJRI_MONTHS[mHm - 1]} ${mHy} H`;
    return [dayLabel, greg, t(0), t(1), t(3), t(4), t(5), t(6), t(7)];
  });
  out.innerHTML = `<p class="status">1 ${esc(HIJRI_MONTHS[mHm - 1])} ${mHy} H jatuh pada ${esc(md.start)} (${md.length} hari).</p>
    <div class="scroll"><table class="tbl"><thead><tr>
    <th>Hijriah</th><th>Masehi</th><th>Imsak</th><th>Subuh</th><th>Duha</th><th>Zuhur</th><th>Asar</th><th>Magrib</th><th>Isya</th>
    </tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td class="${i ? 'v' : 'k'}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  out.dataset.rows = JSON.stringify(rows);
}

function syncMonthControls() {
  if (mHy == null) { const h = gregToHijri(dayAt(Date.now(), state.loc)); mHy = h?.y ?? 1448; mHm = h?.m ?? 9; }
  const ms = $('mHMonth'), ys = $('mHYear');
  if (ms) ms.value = String(mHm);
  if (ys) ys.value = String(mHy);
}

function adzanCard() {
  const names = SALAT.map(n => `<label class="check"><input type="checkbox" data-adzan-name="${n}" ${adzan.names[n] ? 'checked' : ''}>${n}</label>`).join('');
  return `<section class="card" aria-labelledby="hAdz">
    <div class="row between" style="align-items:center"><h2 id="hAdz">Pengingat adzan</h2>
      <label class="check"><input type="checkbox" id="adzOn" ${adzan.on ? 'checked' : ''}>Aktif</label></div>
    <p class="muted" style="font-size:13.5px;margin:8px 0 0">Pengingat tetap berjalan saat Anda berpindah ke menu lain selama aplikasi terbuka di tab ini.</p>
    <div class="tagrow sp1">${names}</div>
    <div class="grid2 sp1">
      <label>Sumber audio
        <select id="adzSource">
          <option value="recording" ${adzan.source==='recording'?'selected':''}>Rekaman azan</option><option value="tone" ${adzan.source==='tone'?'selected':''}>Nada bawaan</option>
          <option value="file" ${adzan.source==='file'?'selected':''}>File lokal (unggahan)</option>
          <option value="url" ${adzan.source==='url'?'selected':''}>URL cadangan (https)</option>
        </select>
      </label>
      <label>Volume
        <input id="adzVol" type="range" min="0" max="1" step="0.05" value="${adzan.volume}">
      </label>
    </div>
    <div id="adzFileRow" class="row sp1" ${adzan.source === 'file' ? '' : 'hidden'}>
      <input id="adzFile" type="file" accept="audio/*" style="max-width:100%">
      <button class="btn sm" id="adzRemove" type="button">Hapus file</button>
    </div>
    <div id="adzUrlRow" class="sp1" ${adzan.source === 'url' ? '' : 'hidden'}>
      <label>Alamat audio (wajib https)<input id="adzUrl" type="url" placeholder="https://…/adzan.mp3" value="${esc(adzan.url)}"></label>
    </div>
    <div class="row sp1">
      <label class="check"><input type="checkbox" id="adzNotif" ${adzan.notify ? 'checked' : ''}>Tampilkan notifikasi</label>
      <button class="btn sm" id="adzTest" type="button">Tes suara dan notifikasi</button><button class="btn sm" type="button" id="adzStop">Hentikan suara</button>
    </div>
    <p class="status" id="adzStatus" role="status">${notifStatus()}</p>
  </section>`;
}

function notifStatus() {
  if (!('Notification' in window)) return 'Browser ini tidak mendukung notifikasi. Suara tetap berbunyi selama tab aktif.';
  const p = Notification.permission;
  return p === 'granted' ? 'Notifikasi diizinkan.' : p === 'denied' ? 'Notifikasi ditolak di browser. Suara tetap berbunyi.' : 'Izin notifikasi belum diberikan.';
}

function panelJadwal(s) {
  const hero = nextInfo
    ? `<div class="eb">Salat berikutnya</div><div class="big">${esc(nextInfo.name)} <em>${localClock(nextInfo.epoch, state.loc, state.params.format !== 'hm')}</em></div><div class="cnt" id="heroCount">${countdown(nextInfo.epoch - Date.now())}</div>`
    : '<div class="eb">Salat berikutnya</div><div class="big">—</div>';
  return `
    <section class="card hero" aria-labelledby="hHero2">${hero}
      <p style="margin:6px 0 0;font-weight:700">${esc(state.loc.label || 'Lokasi')} · ${esc(date)} · zona UTC${state.loc.tz >= 0 ? '+' : ''}${state.loc.tz}</p>
    </section>
    <section class="card">
      <h2 id="hHero2" class="sr">Jadwal hari ini</h2>
      <div class="times">${timesGrid(s)}</div>
      <small class="muted">Imsak = Subuh − 10 menit. Duha dan Terbit bukan waktu salat wajib; ditampilkan sebagai penanda.</small>
    </section>
    <section class="card" aria-labelledby="hArc"><h2 id="hArc">Lintasan Matahari</h2>${arcSvg(s)}</section>
    <section class="card" aria-labelledby="hBulan">
      <details id="monthBox">
        <summary>Jadwal bulanan (imsakiyah)</summary>
        <p class="muted" style="font-size:13.5px;margin:0 0 10px">Jadwal mengikuti bulan Hijriah. Awal bulan memakai kriteria yang dipilih di Hisab Hilal. Waktu salat dihitung untuk lokasi terpilih.</p>
        <div class="row sp1" style="margin:0 0 10px;align-items:flex-end">
          <label>Bulan Hijriah<select id="mHMonth">${HIJRI_MONTHS.map((n, i) => `<option value="${i + 1}">${i + 1}. ${esc(n)}</option>`).join('')}</select></label>
          <label>Tahun (H)<input id="mHYear" type="number" min="1300" max="1600" step="1" style="width:120px"></label>
          <button class="btn" id="mHPrev" type="button">‹</button>
          <button class="btn" id="mHNext" type="button">›</button>
          <button class="btn" id="monthShow" type="button">Hitung</button>
          <button class="btn cy" id="monthCsv" type="button">Ekspor CSV</button>
          <button class="btn no-print" id="monthPrint" type="button">Cetak</button>
        </div>
        <div id="monthOut"></div>
      </details>
    </section>
    ${adzanCard()}`;
}

/* ---------- Panel 2: tabel perhitungan ---------- */
function hisabRows(s) {
  return s.steps;
}
function tableAsText(steps) {
  return steps.flatMap(g => [g.t, ...g.r.map(([k, v, u]) => `${k}\t${typeof v === 'number' ? fmt(v, 8) : v}${u ? ' ' + u : ''}`)]).join('\n');
}
function tableAsCsv(steps) {
  const out = [['Grup', 'Parameter', 'Nilai', 'Satuan', 'DMS']];
  for (const g of steps) for (const [k, v, u] of g.r) {
    out.push([g.t, k, typeof v === 'number' ? fmt(v, 8) : v, u || '', typeof v === 'number' && u === '°' ? dms(v, 4) : '']);
  }
  return out;
}

function panelTabel(s) {
  return `
    <section class="card" aria-labelledby="hTab">
      <div class="row between" style="align-items:flex-end">
        <div><h2 id="hTab">Tabel perhitungan hisab</h2>
        <p class="muted" style="margin:4px 0 0;font-size:13.5px">Metode ${esc(METHODS[state.params.method]?.name || 'Kustom')} · tanggal ${esc(date)} · lintang ${fmt(state.loc.lat, 6)}° · bujur ${fmt(state.loc.lon, 6)}°</p></div>
      </div>
      <div class="row sp1">
        <button class="btn pri" id="copyTab" type="button">Salin tabel</button>
        <button class="btn cy" id="csvTab" type="button">Ekspor CSV</button>
        <button class="btn sun" id="skripsiTest" type="button">Uji contoh skripsi (Surabaya 4 Apr 2022)</button>
      </div>
      <p class="status">Kolom nilai desimal memakai koma. Format DMS/HMS ditampilkan di kolom samping bila berupa sudut.</p>
    </section>
    <section class="card">
      <p class="muted" style="font-size:13.5px;margin:0 0 6px">Tahapan berikut mengikuti rumus Irsyad al-Murid dengan sudut dan ikhtiyat yang aktif saat ini.</p>
      ${stepsHtml(hisabRows(s))}
    </section>`;
}

/* ---------- Render ---------- */
function ensureDate() { if (!date) date = dayAt(Date.now(), state.loc); }

function syncControls() {
  const p = state.params;
  $('method').value = p.method;
  $('methodChip').textContent = METHODS[p.method]?.name || 'Kustom';
  $('date').value = date;
  $('format').value = p.format;
  $('fajr').value = p.fajr;
  $('isha').value = p.isha;
  $('duha').value = p.duha;
  $('ikh').value = String(p.ikh);
  $('asar').value = String(p.asar);
  $('datum').value = p.datum;
  for (const id of ['tabJadwal', 'tabTabel']) {
    const on = (id === 'tabJadwal') === (tab === 'jadwal');
    $(id).setAttribute('aria-pressed', String(on));
  }
  $('panelJadwal').hidden = tab !== 'jadwal';
  $('panelTabel').hidden = tab !== 'tabel';
}

function render() {
  if (!el) return;
  ensureDate();
  nextInfo = nextSalat(Date.now());
  if (nextInfo) nextInfo.date = nextInfo.date || date;
  const s = computeSchedule(date);
  syncControls();
  const pj = $('panelJadwal');
  const openMonth = pj.querySelector('#monthBox')?.open;
  pj.innerHTML = panelJadwal(s);
  if (openMonth) pj.querySelector('#monthBox').open = true;
  syncMonthControls();
  renderMonthly();
  $('panelTabel').innerHTML = panelTabel(s);
}

function setParamsAndRerender(patch, custom = true) {
  setParams({ ...patch, ...(custom ? { method: 'custom' } : {}) });
  render();
}

function bind() {
  el.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'method') {
      applyMethod(t.value);
      return render();
    }
    if (t.id === 'date') {
      date = t.value || date; followDay=date===dayAt(Date.now(),state.loc);
      return render();
    }
    if (t.id === 'format') { setParams({ format: t.value }); return render(); }
    if (['fajr', 'isha', 'duha'].includes(t.id)) {
      const v = parseFloat(t.value);
      if (!Number.isFinite(v)) { toast('Masukkan angka derajat'); return render(); }
      return setParamsAndRerender({ [t.id]: v });
    }
    if (t.id === 'ikh') return setParamsAndRerender({ ikh: Number(t.value) });
    if (t.id === 'asar') return setParamsAndRerender({ asar: Number(t.value) });
    if (t.id === 'datum') return setParamsAndRerender({ datum: t.value });
    if (t.id === 'mHMonth') { mHm = Number(t.value); return renderMonthly(); }
    if (t.id === 'mHYear') {
      const y = Number(t.value);
      if (Number.isInteger(y) && y >= 1300 && y <= 1600) { mHy = y; return renderMonthly(); }
      toast('Tahun Hijriah harus antara 1300 dan 1600.');
      return;
    }
    if (t.dataset.adzanName) {
      adzan.names[t.dataset.adzanName] = t.checked;
      return saveAdzan({ names: { ...adzan.names } });
    }
    if (t.id === 'adzOn') return toggleAdzan(t.checked);
    if (t.id === 'adzSource') {
      saveAdzan({ source: t.value });
      $('adzFileRow').hidden = t.value !== 'file';
      $('adzUrlRow').hidden = t.value !== 'url';
      return;
    }
    if (t.id === 'adzVol') return saveAdzan({ volume: Number(t.value) });
    if (t.id === 'adzNotif') {
      saveAdzan({ notify: t.checked });
      if (t.checked) requestNotifPermission().then(() => { $('adzStatus').textContent = notifStatus(); });
      return;
    }
    if (t.id === 'adzUrl') {
      const v = t.value.trim();
      if (v && !/^https:\/\//.test(v)) { toast('Alamat audio harus https://'); return; }
      saveAdzan({ url: v });
      return;
    }
    if (t.id === 'adzFile') {
      uploadAdzanFile(t.files?.[0]).then(ok => { if (ok) toast('File adzan disimpan'); render(); });
    }
  });

  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const id = b.id;
    if (id === 'tabJadwal') { tab = 'jadwal'; return render(); }
    if (id === 'tabTabel') { tab = 'tabel'; return render(); }
    if (id === 'monthShow') return renderMonthly();
    if (id === 'mHPrev' || id === 'mHNext') {
      const n = shiftHijriMonth(mHy, mHm, id === 'mHNext' ? 1 : -1);
      mHy = n.y; mHm = n.m; syncMonthControls();
      return renderMonthly();
    }
    if (id === 'monthCsv') {
      const rows = JSON.parse($('monthOut').dataset.rows || '[]');
      downloadCsv(`imsakiyah-${mHy}-${mHm}.csv`,
        [['Hijriah', 'Masehi', 'Imsak', 'Subuh', 'Duha', 'Zuhur', 'Asar', 'Magrib', 'Isya'], ...rows]);
      return;
    }
    if (id === 'monthPrint') return window.print();
    if (id === 'copyTab') return copyText(tableAsText(hisabRows(computeSchedule(date))));
    if (id === 'csvTab') {
      downloadCsv(`hisab-salat-${date}.csv`, tableAsCsv(hisabRows(computeSchedule(date))));
      return;
    }
    if (id === 'skripsiTest') {
      date = SKRIPSI.date; followDay=false;
      setLoc({ lat: SKRIPSI.lat, lon: SKRIPSI.lon, elev: 10, tz: SKRIPSI.tz, iana: 'Asia/Jakarta', label: SKRIPSI.label, addr: SKRIPSI.label }, { silent: true });
      applyMethod('irsyad');
      toast('Diatur ke Surabaya, 4 April 2022, Irsyad al-Murid. Bandingkan dengan tabel skripsi Anda.', 5200);
      return render();
    }
    if(id==='adzStop') return stopAdzanSound();
    if (id === 'adzTest') {
      unlockAudio();
      playAdzanSound();
      requestNotifPermission().then(p => {
        if (p === 'granted') sendNotice('Tes pengingat azan','Pengingat Rumah Falak','rf-test').then(ok=>{if(!ok)toast('Notifikasi belum dapat ditampilkan. Gunakan HTTPS dan periksa izin browser.');});
        $('adzStatus').textContent = notifStatus();
      });
      return;
    }
    if (id === 'adzRemove') { removeAdzanFile().then(() => { toast('File dihapus'); render(); }); return; }
  });
}

async function toggleAdzan(on) {
  if (on) { unlockAudio(); await requestNotifPermission(); }
  saveAdzan({ on });
  toast(on ? 'Pengingat adzan aktif' : 'Pengingat adzan dinonaktifkan');
  const s = $('adzStatus');
  if (s) s.textContent = notifStatus();
}

export default {
  id: 'salat',
  title: 'Waktu Salat',
  mounted: false,
  mount(root) {
    el = root;
    root.innerHTML = template();
    bind();
    onChange(k => { if ((k === 'loc' || k === 'params') && el && !el.hidden) render(); });
  },
  enter() {
    if (!date) date = dayAt(Date.now(), state.loc);
    render();
  },
  onTick() {
    if (!el || el.hidden) return;
    const today=dayAt(Date.now(),state.loc);if(followDay && date!==today){date=today;render();return;}
    const c = document.getElementById('heroCount');
    if (c && nextInfo) {
      if (Date.now() >= nextInfo.epoch) { render(); return; }
      c.textContent = countdown(nextInfo.epoch - Date.now());
    }
  }
};
