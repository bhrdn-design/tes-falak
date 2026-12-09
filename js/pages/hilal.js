import { localDate, sunset } from '../lunar-local.js';
/* Hisab hilal berbasis bulan Hijriah.
   Pengguna memilih bulan dan tahun Hijriah. Aplikasi menghitung awal bulan dari hisab,
   lalu menampilkan hasilnya dalam Hijriah dengan konversi ke Masehi.
   Mode Masehi tetap tersedia untuk pemeriksaan satu tanggal. */
import { $, esc, fmt, dms, copyText, downloadCsv, dayAt, addDays, hariMasehi, masehi, pasaran, stepsHtml, tableHtml, toast } from '../util.js';
import { state, setParams, onChange } from '../state.js';
import { HIJRI_MONTHS, gregToHijri, hijriLabel, shiftHijriMonth, hijriOfGreg } from '../hijri.js';
import { engine, computeAt, findMonthStart } from '../hisab.js';

let el = null;
let tracked=true, lastDayKey='';
let mode = 'hijri';        // 'hijri' | 'masehi'
let hy = null, hm = null;  // bulan Hijriah yang dipilih
let seq = 0;
let lastDet = null;

/* Keterangan simbol yang muncul pada rumus Nurul Anwar. */
const SYMS = [
  ['φ', 'lintang tempat pengamat'], ['λ', 'bujur tempat pengamat'],
  ['Ts / Tq', 'bujur Matahari (Thul Syams) / bujur Bulan (Thul Qomar)'],
  ['Dk', 'dalil khamis: argumen lintang Bulan'],
  ['δs / δq', 'deklinasi Matahari / Bulan'],
  ['MK', 'mail a’dham ekliptika (23°26′40″)'],
  ['AQ', 'ardl Qomar kulli (5°)'],
  ['BQ', 'bu’dul Qomar: jarak sudut Bulan–Matahari'],
  ['FD', 'fadlud dair: nisfu Bulan dikurangi qausul muksi'],
  ['h', 'irtifa’: tinggi hilal di atas ufuk'],
  ['Si’atul', 'amplitudo terbenam Matahari dari titik barat'],
  ['Qausul muksi', 'busur antara ghurub Bulan dan ghurub Matahari'],
  ['Nurul hilal', 'lebar cahaya hilal (satuan kitab)']
];

const CRIT = {
  mabims: 'MABIMS (tinggi ≥ 3° dan elongasi ≥ 6,4°)',
  wujud: 'Wujudul hilal (tinggi > 0° saat magrib)'
};

function defaultHijri() {
  const day=dayAt(Date.now(),state.loc),ss=sunset(day);
  let h;try {h=localDate(ss!==null && Date.now()>=ss?addDays(day,1):day);} catch {h=gregToHijri(day);}
  return h ? { y: h.y, m: h.m } : { y: 1448, m: 9 };
}

function template() {
  return `
  <header>
    <p class="eb">Nurul Anwar · data posisi dan ijtimak dari efemeris</p>
    <h1>Hisab Hilal</h1>
  </header>

  <section class="card" aria-labelledby="hHP">
    <div class="row between" style="align-items:flex-end">
      <h2 id="hHP">Pilih awal bulan</h2>
      <div class="seg" role="group" aria-label="Cara memilih tanggal">
        <button type="button" id="modeHijri" aria-pressed="true">Bulan Hijriah</button>
        <button type="button" id="modeMasehi" aria-pressed="false">Tanggal Masehi</button>
      </div>
    </div>

    <div id="hijriBox" class="sp1">
      <div class="grid2">
        <label>Bulan Hijriah
          <select id="hMonth">${HIJRI_MONTHS.map((n, i) => `<option value="${i + 1}">${i + 1}. ${esc(n)}</option>`).join('')}</select>
        </label>
        <label>Tahun Hijriah (H)
          <input id="hYear" type="number" min="1300" max="1600" step="1" inputmode="numeric">
        </label>
      </div>
      <div class="row sp1">
        <button class="btn" id="hLive" type="button">Bulan berjalan</button><button class="btn" id="hPrev" type="button">‹ Bulan sebelumnya</button>
        <button class="btn" id="hNext" type="button">Bulan berikutnya ›</button>
      </div>
      <label class="sp1">Kriteria penetapan
        <select id="criterion">
          <option value="mabims">${CRIT.mabims}</option>
          <option value="kitab">Nurul Anwar · irtifa kitab positif sesudah ijtimak</option><option value="wujud">${CRIT.wujud}</option>
        </select>
      </label>
    </div>

    <div id="masehiBox" class="sp1" hidden>
      <div class="row" style="align-items:flex-end">
        <label style="flex:1 1 180px">Tanggal rukyat (Masehi, sore hari)<input id="obsDate" type="date"></label>
        <button class="btn" id="dm" type="button">−1 hari</button>
        <button class="btn" id="dp" type="button">+1 hari</button>
        <button class="btn pri" id="nextNew" type="button">Ijtima berikutnya</button>
      </div>
      <div class="grid2 sp1">
        <label>Sumber sudut kitab
          <select id="src"><option value="eph">Efemeris (otomatis)</option><option value="man">Tabel kitab (manual)</option></select>
        </label>
        <div id="manual" class="grid3" hidden>
          <label>Thul Syams (°)<input id="m_s" type="number" step="any" min="0" max="360"></label>
          <label>Thul Qomar (°)<input id="m_q" type="number" step="any" min="0" max="360"></label>
          <label>Dalil Khamis (°)<input id="m_d" type="number" step="any" min="0" max="360"></label>
        </div>
      </div>
    </div>
    <p class="status" id="hStatus" role="status"></p>
  </section>

  <div id="resultBox" class="stack"></div>

  <div id="pVisual" class="stack"></div>
  <div id="pHitung" class="stack"></div>`;
}

/* ---------- Diagram posisi hilal ---------- */
function hilalSvg(h) {
  const W = 560, Hh = 230, cx = W / 2, gy = 190;
  const sc = Math.min(30, 140 / Math.max(1, Math.abs(h.h)), 200 / Math.max(1, Math.abs(h.delta)));
  const xM = cx + h.delta * sc, yM = gy - h.h * sc;
  const rot = Math.max(-30, Math.min(30, -h.delta));
  return `<svg class="arc" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Posisi hilal terhadap Matahari saat magrib">
    <rect x="0" y="${gy}" width="${W}" height="${Hh - gy}" fill="var(--soft)"/>
    <line x1="0" x2="${W}" y1="${gy}" y2="${gy}" stroke="currentColor"/>
    <line x1="${cx}" x2="${cx}" y1="${gy}" y2="${Math.min(gy, yM) - 8}" stroke="currentColor" stroke-dasharray="3 4" opacity=".4"/>
    <circle cx="${cx}" cy="${gy}" r="11" fill="var(--sun)" stroke="#0B0B0F" stroke-width="2"/>
    <text x="${cx}" y="${gy + 24}" text-anchor="middle">Matahari</text>
    <g transform="translate(${xM} ${Math.min(yM, gy + 12)}) rotate(${rot})"><path d="M-4 -12Q12 0 -4 12Q20 8 8 -8Z" fill="var(--lime)" stroke="#0B0B0F" stroke-width="2"/></g>
    <text x="${xM + 16}" y="${Math.min(yM, gy + 12) + 4}">Hilal</text>
    <text x="10" y="${Hh - 6}">Selatan</text><text x="${W - 10}" y="${Hh - 6}" text-anchor="end">Utara</text>
    <text x="10" y="18">Skala ${fmt(sc, 1)} px/°</text></svg>`;
}

const msg = html => `<section class="card">${html}</section>`;
const retryBtn = `<div class="row"><button class="btn pri" id="retryEng" type="button">Coba lagi</button></div>`;

/* ---------- Ringkasan bulan Hijriah ---------- */
function heroHijri(res) {
  const monthLabel = hijriLabel({ y: hy, m: hm, d: 1 });
  const warn = res.borderline
    ? '<p class="bad" style="margin:10px 0 0">Kasus batas: ijtima sangat dekat magrib atau kedua kriteria berbeda hasilnya. Cocokkan dengan keputusan sidang isbat Kemenag RI.</p>'
    : '';
  const rows = [
    ['Jika memakai MABIMS pada magrib ini', `${esc(hariMasehi(res.startMabims))}, ${esc(masehi(res.startMabims))}`, ''],
    ['Jika memakai wujudul hilal pada magrib ini', `${esc(hariMasehi(res.startWujud))}, ${esc(masehi(res.startWujud))}`, ''],
    ['Ijtima (konjungsi)', esc(res.ijtimaStamp), 'waktu lokal'],
    ['Evaluasi pada magrib tanggal 29', `${esc(res.rukyatLabel)} · ${esc(hariMasehi(res.rukyat))}, ${esc(masehi(res.rukyat))}`, ''],
    ['Irtifa menurut Nurul Anwar', esc(dms(res.det.h.h,2)), ''],
    ['Tinggi toposentrik efemeris', esc(dms(res.moonAlt, 2)), ''],
    ['Elongasi geosentrik', res.elong != null ? esc(fmt(res.elong, 2)) + '°' : '—', ''],
    ['Keputusan kriteria terpilih', res.visible ? '<span class="ok">Bulan sebelumnya 29 hari · kriteria terpenuhi</span>' : '<span class="bad">Istikmal · bulan sebelumnya digenapkan 30 hari</span>', '']
  ];
  return `
    <section class="card hero" aria-labelledby="hAwal">
      <div class="eb" id="hAwal">Estimasi awal bulan · lokasi pengamat</div>
      <div class="big"><em style="font-style:normal">${esc(monthLabel)}</em></div>
      <div class="cnt">= ${esc(hariMasehi(res.start))}, ${esc(masehi(res.start))} · ${esc(pasaran(res.start))}</div>
      <p style="margin:8px 0 0;font-weight:700">Rukyat malam ${esc(hariMasehi(res.rukyat))}, ${esc(masehi(res.rukyat))} (${esc(res.rukyatLabel)}).</p>
      ${warn}
    </section>
    <section class="card"><h2>Ringkasan hisab</h2>${tableHtml(rows)}</section>`;
}

/* ---------- Ringkasan tanggal Masehi ---------- */
function heroMasehi(det, d) {
  let h;try {h=localDate(d);} catch {h=gregToHijri(d);}
  return `
    <section class="card hero" aria-labelledby="hMas">
      <div class="eb" id="hMas">Tanggal rukyat</div>
      <div class="big"><em style="font-style:normal">${esc(hariMasehi(d))}, ${esc(masehi(d))}</em></div>
      <div class="cnt">Bertepatan dengan ${esc(hijriLabel(h))} · ${esc(pasaran(d))}</div>
      <p class="muted" style="margin:8px 0 0;font-size:13px">Padanan siang mengikuti ${esc(h.source)}. Mode Bulan Hijriah menampilkan estimasi untuk lokasi pengamat.</p>
    </section>
    <section class="card"><h2>Hasil ringkas</h2>${tableHtml(det.rows)}</section>`;
}

/* ---------- Visual & tabel ---------- */
function renderVisual(det) {
  const box = $('pVisual');
  if (det.needInput) return box.innerHTML = msg('<h2>Masukkan tiga sudut</h2><p class="muted">Isi Thul Syams, Thul Qomar, dan Dalil Khamis hasil ta’dil dari tabel kitab untuk magrib di lokasi ini.</p>');
  if (det.needEngine) return box.innerHTML = msg('<h2>Efemeris belum termuat</h2><p class="muted">Sambungkan internet, atau pilih sumber manual pada mode Masehi.</p>' + retryBtn);
  if (det.noSunset) return box.innerHTML = msg('Matahari tidak terbenam pada tanggal ini di lokasi ini.');
  const h = det.h;
  const up = h.h > 0;
  const modern = det.modern
    ? `<details class="card"><summary>Pembanding efemeris modern</summary>${tableHtml(det.modern)}<small class="muted">Kitab memakai pendekatan matholi’ dan kemiringan ekliptika tetap 23°26′40″, sehingga selisih beberapa persepuluh derajat terhadap efemeris wajar.</small></details>`
    : '';
  box.innerHTML = `
    <section class="card hero" aria-labelledby="hIrt">
      <div class="eb" id="hIrt">Irtifa’ hilal saat magrib rukyat</div>
      <div class="big">${up ? '' : '−'}<em style="font-style:normal">${esc(dms(Math.abs(h.h), 2))}</em></div>
      <div class="cnt">${up ? 'Di atas ufuk' : 'Di bawah ufuk'} · ${Math.abs(h.delta) < 0.01 ? 'terlentang' : h.delta > 0 ? 'miring ke utara' : 'miring ke selatan'}</div>
      ${hilalSvg(h)}
    </section>
    ${modern}
    <p class="muted" style="font-size:12.5px">Rujukan: Alfiarista Putri Andreani, <i>Haiah Nurul Anwar</i> (Walisongo). Hasil hisab tidak menggantikan sidang isbat.</p>`;
}

function renderTable(det) {
  const box = $('pHitung');
  if (!det || det.needInput || det.needEngine || det.noSunset) return box.innerHTML = msg('<span class="muted">Tabel muncul setelah perhitungan berhasil.</span>');
  const groups = det.steps.slice();
  if (det.modern) groups.push({ t: 'Pembanding efemeris modern', r: det.modern.map(([k, v, u]) => [k, v.replace(/<[^>]+>/g, ''), u]) });
  box.innerHTML = `
    <section class="card">
      <h2>🧮 Rumus &amp; perhitungan lengkap · Nurul Anwar</h2>
      <p class="muted" style="margin:4px 0 0;font-size:13.5px">Tanggal rukyat ${esc(det.d)} · sudut kitab ${det.manual ? 'manual' : 'dari efemeris'}</p>
      <div class="row sp1">
        <button class="btn pri" id="copyH" type="button">Salin tabel</button>
        <button class="btn cy" id="csvH" type="button">Ekspor CSV</button>
      </div>
      <p class="status">Thul Syams ${fmt(det.ang.s, 6)}°, Thul Qomar ${fmt(det.ang.q, 6)}°, Dalil Khamis ${fmt(det.ang.dal, 6)}°.</p>
    </section>
    <section class="card"><h3>📘 Keterangan simbol</h3><div class="sym-grid">${SYMS.map(([a, b]) => `<div class="sym"><b>${a}</b> ${b}</div>`).join('')}</div></section>
    <section class="card">${stepsHtml(groups)}</section>`;
  box.dataset.groups = JSON.stringify(groups);
}

/* ---------- Alur utama ---------- */
function syncMode() {
  $('modeHijri').setAttribute('aria-pressed', String(mode === 'hijri'));
  $('modeMasehi').setAttribute('aria-pressed', String(mode === 'masehi'));
  $('hijriBox').hidden = mode !== 'hijri';
  $('masehiBox').hidden = mode !== 'masehi';
  $('manual').hidden = mode !== 'masehi' || $('src').value !== 'man';
}

async function runHijri() {
  const tk = ++seq;
  const crit = $('criterion').value;
  setParams({ criterion: crit });
  $('resultBox').innerHTML = msg('<p class="muted">Menghitung awal bulan dari hisab…</p>');
  const res = await findMonthStart(hy, hm, crit);
  if (tk !== seq) return;
  if (!res) {
    lastDet = null;
    $('resultBox').innerHTML = msg('<h2>Hisab belum tersedia</h2><p class="muted">Periksa koordinat dan ketersediaan matahari terbenam pada tanggal ini.</p>' + retryBtn);
    $('pVisual').innerHTML = ''; $('pHitung').innerHTML = '';
    return;
  }
  lastDet = res.det;
  $('resultBox').innerHTML = heroHijri(res);
  renderVisual(res.det);
  renderTable(res.det);
  $('hStatus').textContent = `Lokasi ${state.loc.label || ''} · lintang ${fmt(state.loc.lat, 4)}° · bujur ${fmt(state.loc.lon, 4)}°`;
}

async function runMasehi() {
  const tk = ++seq;
  const d = $('obsDate').value || dayAt(Date.now(), state.loc);
  const manual = $('src').value === 'man';
  const ang = manual ? { s: parseFloat($('m_s').value), q: parseFloat($('m_q').value), dal: parseFloat($('m_d').value) } : null;
  $('resultBox').innerHTML = msg('<p class="muted">Menghitung…</p>');
  const det = await computeAt(d, { manual, ang });
  if (tk !== seq) return;
  lastDet = det;
  const ok = !(det.needInput || det.needEngine || det.noSunset);
  $('resultBox').innerHTML = ok ? heroMasehi(det, d) : msg(det.needEngine ? '<p class="muted">Efemeris belum termuat.</p>' + retryBtn : '<p class="muted">Lengkapi data perhitungan.</p>');
  renderVisual(det);
  renderTable(det);
  $('hStatus').textContent = `Lokasi ${state.loc.label || ''} · ${d}`;
}

async function run() {
  if (!el) return;
  syncMode();
  return mode === 'hijri' ? runHijri() : runMasehi();
}

function setHijri(y, m) {
  hy = y; hm = m;
  $('hMonth').value = String(m);
  $('hYear').value = String(y);
}

async function nextNew() {
  try {
    const A = await engine();
    const start = new Date(Date.parse(($('obsDate').value || dayAt(Date.now(), state.loc)) + 'T00:00Z'));
    const c = A.SearchMoonPhase(0, start, 40);
    $('obsDate').value = dayAt(+c.date, state.loc);
    toast(`Ijtima berikutnya: ${$('obsDate').value}`);
    run();
  } catch { toast('Efemeris belum termuat. Periksa internet.'); }
}

function bind() {
  el.addEventListener('change', e => {
    if(['hMonth','hYear','obsDate'].includes(e.target.id)) tracked=false;
    const t = e.target;
    if (t.id === 'hMonth') { hm = Number(t.value); return run(); }
    if (t.id === 'hYear') {
      const y = Number(t.value);
      if (Number.isInteger(y) && y >= 1300 && y <= 1600) { hy = y; return run(); }
      toast('Tahun Hijriah harus antara 1300 dan 1600.');
      return;
    }
    if (t.id === 'criterion' || t.id === 'obsDate' || t.id === 'src') { if (t.id === 'src') syncMode(); return run(); }
    if (['m_s', 'm_q', 'm_d'].includes(t.id)) return run();
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const id = b.id;
    if (id === 'modeHijri') { mode = 'hijri'; return run(); }
    if (id === 'modeMasehi') { mode = 'masehi'; return run(); }
    if(['hPrev','hNext','dm','dp','nextNew'].includes(id))tracked=false;
    if (id === 'hLive'){tracked=true;lastDayKey='';const h=defaultHijri();setHijri(h.y,h.m);return run();}
    if (id === 'hPrev' || id === 'hNext') {
      const n = shiftHijriMonth(hy, hm, id === 'hNext' ? 1 : -1);
      setHijri(n.y, n.m);
      return run();
    }
    if (id === 'dm' || id === 'dp') {
      $('obsDate').value = addDays($('obsDate').value || dayAt(Date.now(), state.loc), id === 'dp' ? 1 : -1);
      return run();
    }
    if (id === 'nextNew') return nextNew();
    if (id === 'retryEng') return run();
    if (id === 'copyH' && lastDet) {
      const groups = JSON.parse($('pHitung').dataset.groups || '[]');
      copyText(groups.flatMap(g => [g.t, ...g.r.map(([k, v, u]) => `${k}\t${typeof v === 'number' ? fmt(v, 8) : v}${u ? ' ' + u : ''}`)]).join('\n'));
    }
    if (id === 'csvH') {
      const groups = JSON.parse($('pHitung').dataset.groups || '[]');
      const out = [['Grup', 'Parameter', 'Nilai', 'Satuan']];
      for (const g of groups) for (const [k, v, u] of g.r) out.push([g.t, k, typeof v === 'number' ? fmt(v, 8) : v, u || '']);
      downloadCsv(`hisab-hilal-${mode === 'hijri' ? `${hy}-${hm}` : $('obsDate').value}.csv`, out);
    }
  });
}

export default {
  id: 'hilal',
  title: 'Hisab Hilal',
  mounted: false,
  mount(root) {
    el = root;
    root.innerHTML = template();
    bind();
    const d = defaultHijri();
    setHijri(d.y, d.m);
    $('criterion').value = state.params.criterion || 'kitab';
    $('obsDate').value = dayAt(Date.now(), state.loc);
    onChange(k => { if (k === 'loc' && el && !el.hidden) run(); });
  },
  onTick(now){
    if(!tracked) return;
    const d=dayAt(now,state.loc), ss=sunset(d), key=d+'|'+(ss!==null && now>=ss)+'|'+state.loc.lat+'|'+state.loc.lon+'|'+state.params.criterion;
    if(key===lastDayKey)return;
    lastDayKey=key;
    const h=defaultHijri(); setHijri(h.y,h.m); $('obsDate').value=d; run();
  },
  enter() {
    syncMode();
    run();
  }
};
