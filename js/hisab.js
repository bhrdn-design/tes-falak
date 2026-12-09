import { localStart, evaluation } from './lunar-local.js';
/* Mesin hisab bersama.
   Alur awal bulan Hijriah:
   1. Perkiraan tabular untuk bulan Hijriah yang diminta (hijri.js).
   2. Cari ijtima (konjungsi) terdekat dengan efemeris astronomy-engine.
   3. Evaluasi pada magrib tanggal 29 dari awal bulan acuan.
   4. Hilal dievaluasi pada magrib rukyat. Jika memenuhi kriteria, 1 Hijriah = hari berikutnya;
      jika tidak, bulan digenapkan 30 hari (1 Hijriah = dua hari setelah rukyat).
   Hasil ditampilkan dalam Hijriah dan dikonversi ke Masehi. */
import { FM } from './falak.js';
import { state } from './state.js';
import { dayAt, addDays, noonOffset, stamp } from './util.js';
import { referenceStart, HIJRI_MONTHS, hijriToGregTab, hijriLabel } from './hijri.js';

const ASTRO_URL = 'js/vendor/astronomy.js';
const { mod, sin, cos, asin } = FM;

/* ---------- Efemeris (lazy) ---------- */
let engP = null;
export function engine() {
  if (window.Astronomy) return Promise.resolve(window.Astronomy);
  if (engP) return engP;
  engP = new Promise((ok, no) => {
    const s = document.createElement('script');
    const tm = setTimeout(() => no(new Error('timeout')), 10000);
    s.src = ASTRO_URL;
    s.onload = () => { clearTimeout(tm); window.Astronomy ? ok(window.Astronomy) : no(new Error('x')); };
    s.onerror = () => { clearTimeout(tm); no(new Error('e')); };
    document.head.append(s);
  }).catch(e => { engP = null; throw e; });
  return engP;
}

function skyAt(A, t, ob) {
  const body = n => {
    const eq = A.Equator(n, t, ob, true, true);
    const h = A.Horizon(t, ob, eq.ra, eq.dec);
    const g = A.GeoVector(n, t, true);
    const ge = A.EquatorFromVector(A.RotateVector(A.Rotation_EQJ_EQD(t), g));
    const gh = A.Horizon(t, ob, ge.ra, ge.dec);
    return { h, eq, g, gh };
  };
  const su = body('Sun'), mo = body('Moon');
  const el = A.AngleBetween(su.g, mo.g);
  const top = A.AngleBetween(su.eq.vec, mo.eq.vec);
  const sd = asin(1737.4 / (mo.eq.dist * 149597870.7)) * 60;
  return {
    su, mo, el, top,
    W: sd * (1 - cos(top)),
    arcv: mo.h.altitude - su.h.altitude,
    geoc: mo.gh.altitude - su.gh.altitude,
    daz: mod(mo.h.azimuth - su.h.azimuth + 180) - 180
  };
}

/* Waktu magrib (Date) pada tanggal lokal dateStr di lokasi state.loc, atau null. */
export function sunsetOf(A, dateStr, loc = state.loc) {
  const z = noonOffset(dateStr, loc);
  const ob = new A.Observer(loc.lat, loc.lon, loc.elev || 0);
  const start = new Date(Date.parse(dateStr + 'T00:00Z') - z * 36e5 + 3 * 36e5);
  const t = A.SearchRiseSet('Sun', ob, -1, start, 1.2);
  return t && dayAt(+t.date, loc) === dateStr ? { t, ob, date: new Date(+t.date) } : null;
}

/* ---------- Hitung hilal pada magrib tanggal tertentu ---------- */
export function yallopClass(q) {
  return q > 0.216 ? 'A mudah' : q > -0.014 ? 'B baik' : q > -0.160 ? 'C perlu optik' : q > -0.232 ? 'D optik' : q > -0.293 ? 'E batas optik' : 'F tidak terlihat';
}
export function odehClass(v, top) {
  if (top < 6.4) return 'elongasi < 6,4°';
  return v >= 5.65 ? 'A mata telanjang' : v >= 2 ? 'B mungkin mata telanjang' : v >= -0.96 ? 'C optik' : 'D tidak terlihat';
}

/* opts: { manual, ang } untuk sudut kitab manual. Tanpa opts, sudut dari efemeris. */
export async function computeAt(dateStr, opts = {}) {
  const loc = state.loc;
  const { lat, lon } = loc;
  const z = noonOffset(dateStr, loc);
  let ang, t = null, ob = null, con = null, tUT = null, A = null;

  if (opts.manual) {
    ang = opts.ang;
    if (![ang.s, ang.q, ang.dal].every(Number.isFinite)) return { needInput: true };
  } else {
    try { A = await engine(); } catch { return { needEngine: true }; }
    const ss = sunsetOf(A, dateStr, loc);
    if (!ss) return { noSunset: true };
    ob = ss.ob; t = ss.t;
    ang = FM.angles(A, t);
    con = A.SearchMoonPhase(0, t, -32);
    tUT = +t.date;
  }

  const h = FM.haiah({ ...ang, lat });
  const y = +dateStr.slice(0, 4), mo = +dateStr.slice(5, 7), dd = +dateStr.slice(8, 10);
  const sw = FM.sun(FM.jd(y, mo, dd, 12)).eot;
  const wis = hour => hmStr(mod(hour / 36e5 + lon / 15 + sw, 24));
  const rows = [];
  if (!opts.manual) {
    const ijT = +con.date;
    rows.push(['Ijtima (geosentrik)', stamp(ijT, loc).slice(0, 19), '']);
    rows.push(['Ijtima istiwa’', wis(mod(ijT, 864e5)), 'WIS']);
    rows.push(['Matahari terbenam (efemeris)', stamp(tUT, loc).slice(11), '']);
    rows.push(['Magrib istiwa’ (kitab)', hmStr(12 + h.ns / 15), 'WIS']);
    rows.push(['Umur bulan saat magrib', ((tUT - ijT) / 36e5).toFixed(2).replace('.', ','), 'jam']);
  } else {
    rows.push(['Magrib istiwa’ (kitab)', hmStr(12 + h.ns / 15), 'WIS']);
  }
  rows.push(['Tinggi hilal (irtifa’)', dmsStr(h.h), '']);
  rows.push(['Lama hilal di atas ufuk', (h.dur * 60).toFixed(2).replace('.', ','), 'menit']);
  rows.push(['Hilal terbenam istiwa’', hmStr(12 + h.ns / 15 + h.dur), 'WIS']);
  if (!opts.manual) rows.push(['Hilal terbenam daerah', stamp(tUT + h.dur * 36e5, loc).slice(11), '']);
  rows.push(['Letak hilal', dmsStr(Math.abs(h.delta)) + (h.delta >= 0 ? ' utara' : ' selatan') + ' Matahari', '']);
  rows.push(['Keadaan hilal', Math.abs(h.delta) < 0.01 ? 'Terlentang' : h.delta > 0 ? 'Miring ke utara' : 'Miring ke selatan', '']);
  rows.push(['Nurul hilal (jari)', (h.nur).toFixed(2).replace('.', ','), 'jari']);
  rows.push(['Bu’dul mutlak', dmsStr(Math.abs(h.bm)), '']);

  const out = {
    d: dateStr, manual: !!opts.manual, h, ang, rows, steps: h.steps,
    tinggi: h.h, elong: null, mabims: false, wujud: false, modern: null, ijT: null, tUT
  };
  if (opts.manual) return out;

  out.ijT = +con.date;
  try {
    const p = skyAt(A, t, ob);
    const near = A.SearchRiseSet('Moon', ob, -1, new Date(+t.date - 12 * 36e5), 1.2);
    const lag = near ? (+near.date - +t.date) / 60000 : NaN;
    const geoAlt = (() => {
      const g = A.GeoVector('Moon', t, true);
      const e = A.EquatorFromVector(A.RotateVector(A.Rotation_EQJ_EQD(t), g));
      return A.Horizon(t, ob, e.ra, e.dec).altitude;
    })();
    const moonAlt = p.mo.h.altitude;
    out.elong = p.el;
    out.moonAlt = moonAlt;
    out.mabims = moonAlt >= 3 && p.el >= 6.4;
    out.wujud = moonAlt > 0;
    out.lag = lag;
    const modern = [
      ['Tinggi Bulan geosentrik (efemeris)', dmsStr(geoAlt), ''],
      ['Selisih kitab − efemeris', (h.h - geoAlt).toFixed(3).replace('.', ','), '°'],
      ['Tinggi Bulan toposentrik', dmsStr(moonAlt), ''],
      ['Elongasi geosentrik', p.el.toFixed(3).replace('.', ','), '°'],
      ['ARCV toposentrik', p.arcv.toFixed(3).replace('.', ','), '°'],
      ['DAZ', p.daz.toFixed(3).replace('.', ','), '°'],
      ['Lag time', lag.toFixed(2).replace('.', ','), 'menit'],
      ['Kriteria MABIMS (≥3° dan elongasi ≥6,4°)', out.mabims ? 'Terpenuhi' : 'Belum terpenuhi', ''],
      ['Wujudul hilal (tinggi > 0° saat magrib)', out.wujud ? 'Terpenuhi' : 'Belum', '']
    ];
    if (lag > 0 && (+t.date - +con.date) < 15 * 864e5) {
      const best = new Date(+t.date + lag * 60000 * 4 / 9);
      const b = skyAt(A, new A.AstroTime(best), ob);
      const w = b.W;
      const poly = -6.3226 * w + 0.7319 * w * w - 0.1018 * w * w * w;
      const Q = (b.geoc - 11.8371 - poly) / 10;
      const V = b.arcv - 7.1651 - poly;
      modern.push(
        ['Waktu terbaik', stamp(+best, loc).slice(11), ''],
        ['Lebar sabit W', w.toFixed(4).replace('.', ','), '′'],
        ['Yallop q', Q.toFixed(3).replace('.', ',') + ' · ' + yallopClass(Q), ''],
        ['Odeh V', V.toFixed(3).replace('.', ',') + ' · ' + odehClass(V, b.top), '']
      );
    }
    out.modern = modern;
  } catch { out.modern = null; }
  return out;
}

/* Format derajat ringkas (DMS) dan jam istiwa' tanpa bergantung pada util saat dipanggil di luar DOM. */
function dmsStr(x) {
  const s = x < 0 ? '−' : '';
  const n = Math.round(Math.abs(x) * 3600 * 100);
  const d = Math.floor(n / 360000), m = Math.floor(n / 6000) % 60, sec = (n % 6000) / 100;
  return `${s}${d}° ${String(m).padStart(2, '0')}′ ${sec.toFixed(2).padStart(5, '0').replace('.', ',')}″`;
}
function hmStr(h) {
  const t = Math.round(((h % 24) + 24) % 24 * 3600);
  const p = n => String(n).padStart(2, '0');
  return `${p(Math.floor(t / 3600))}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}`;
}

/* ---------- Awal bulan Hijriah ---------- */
const startCache = new Map();

/* Awal bulan Hijriah (y, m) menurut hisab.
   criterion: 'mabims' (default) atau 'wujud'. Mengembalikan null bila efemeris tidak tersedia. */
export async function findMonthStart(hy, hm, criterion = 'mabims') {
  const loc = state.loc;
  const key = [hy, hm, criterion, loc.lat, loc.lon, loc.elev, loc.iana || loc.tz].join('|');
  if (startCache.has(key)) return startCache.get(key);

  const p = (async () => {
    let A;
    try { A = await engine(); } catch { return null; }
    const g1 = hijriToGregTab(hy, hm, 1);
    const rEst = addDays(g1, -1);
    // Ijtima pertama setelah 6 hari sebelum perkiraan rukyat.
    const con = A.SearchMoonPhase(0, new Date(Date.parse(addDays(rEst, -6) + 'T00:00Z')), 25);
    const ijT = +con.date;
    const ijDay = dayAt(ijT, loc);
    const ss = sunsetOf(A, ijDay, loc);
    const pm = hm === 1 ? 12 : hm - 1, py = hm === 1 ? hy - 1 : hy;
    // Uji saat magrib tanggal 29, dihitung dari awal bulan acuan.
    const prev = localStart(py,pm,criterion);
    const R = addDays(prev, 28);
    const det = await computeAt(R);
    if (det.needEngine || det.noSunset || !det.modern) return null;
    const afterConjunction = det.tUT > ijT;
    det.mabims = afterConjunction && det.mabims;
    det.wujud = afterConjunction && det.wujud;
    const startMabims = addDays(R, det.mabims ? 1 : 2);
    const startWujud = addDays(R, det.wujud ? 1 : 2);
    const visible = evaluation(R)[criterion];
    // Kasus batas: ijtima sangat dekat magrib, atau kriteria kedua kriteria berbeda hasilnya.
    const gapH = Math.abs(ijT - (ss ? +ss.date : ijT)) / 36e5;
    const borderline = startMabims !== startWujud || gapH < 3;
    return {
      hy, hm, criterion,
      ijtimaStamp: stamp(ijT, loc),
      rukyat: R,
      rukyatLabel: `29 ${HIJRI_MONTHS[pm-1]} ${py} H · awal bulan acuan ${prev}`,
      visible,
      start: localStart(hy,hm,criterion),
      startMabims, startWujud,
      startLabel: hijriLabel({ y: hy, m: hm, d: 1 }),
      borderline,
      det,
      mabims: det.mabims, wujud: det.wujud, tinggi: det.tinggi, elong: det.elong, moonAlt: det.moonAlt
    };
  })();
  const safe = p.catch(() => null);
  startCache.set(key, safe);
  p.catch(() => startCache.delete(key));
  const res = await safe;
  if (res === null) startCache.delete(key);
  return res;
}

/* Daftar hari satu bulan Hijriah dengan tanggal Masehi (dari hisab). */
export async function monthDays(hy, hm, criterion = 'mabims') {
  const cur = await findMonthStart(hy, hm, criterion);
  if (!cur) return null;
  const nxtM = hm === 12 ? 1 : hm + 1, nxtY = hm === 12 ? hy + 1 : hy;
  const nxt = await findMonthStart(nxtY, nxtM, criterion);
  if (!nxt) return null;
  const len = Math.round((Date.parse(nxt.start + 'T00:00Z') - Date.parse(cur.start + 'T00:00Z')) / 864e5);
  if (len !== 29 && len !== 30) return null;
  const days = [];
  for (let i = 0; i < len; i++) days.push({ d: i + 1, greg: addDays(cur.start, i) });
  return { start: cur.start, length: len, days, info: cur, next: nxt };
}
