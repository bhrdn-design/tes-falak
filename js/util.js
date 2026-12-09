/* Fungsi bantu murni: format angka, zona waktu, tanggal, CSV, salin, toast. */

export const $ = id => document.getElementById(id);
export const pad = n => String(n).padStart(2, '0');

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* Angka desimal dengan koma (format Indonesia). */
export function fmt(x, d = 4) {
  return Number.isFinite(x) ? String(+x.toFixed(d)).replace('.', ',') : '—';
}

/* Jam desimal → "HH:MM:SS" atau "HH:MM". Jam melingkar 0–24. */
export function hm(h, sec = true) {
  if (!Number.isFinite(h)) return '—';
  let t = Math.round(h * 3600);
  t = ((t % 86400) + 86400) % 86400;
  const hh = pad(Math.floor(t / 3600)), mm = pad(Math.floor(t / 60) % 60), ss = pad(t % 60);
  return sec ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
}

/* Derajat → DMS "12° 34′ 56,78″" */
export function dms(x, dec = 2) {
  if (!Number.isFinite(x)) return '—';
  const sign = x < 0 ? '−' : '';
  const n = Math.round(Math.abs(x) * 3600 * 10 ** dec);
  const f = 10 ** dec;
  const d = Math.floor(n / (3600 * f));
  const m = Math.floor(n / (60 * f)) % 60;
  const s = (n % (60 * f)) / f;
  return `${sign}${d}° ${pad(m)}′ ${s.toFixed(dec).padStart(dec ? 3 + dec : 2, '0').replace('.', ',')}″`;
}

/* Offset zona (jam). Prioritas: zona IANA bila ada, lalu nilai UTC manual. */
export function offsetOf(ms, zone) {
  if (zone?.iana) {
    try {
      const s = new Intl.DateTimeFormat('en-US', { timeZone: zone.iana, timeZoneName: 'longOffset' })
        .formatToParts(ms).find(p => p.type === 'timeZoneName')?.value || '';
      const m = s.match(/([+-])(\d+):(\d+)/);
      return m ? (m[1] === '-' ? -1 : 1) * (+m[2] + m[3] / 60) : 0;
    } catch { /* jatuh ke nilai manual */ }
  }
  return Number.isFinite(zone?.tz) ? zone.tz : 7;
}

/* Tanggal lokal "YYYY-MM-DD" pada waktu epoch tertentu. */
export const dayAt = (ms, zone) => new Date(ms + offsetOf(ms, zone) * 36e5).toISOString().slice(0, 10);

/* Offset pada tengah hari tanggal tersebut (dipakai sebagai z untuk hisab). */
export function noonOffset(dateStr, zone) {
  const t = Date.parse(dateStr + 'T12:00Z');
  return offsetOf(t - offsetOf(t, zone) * 36e5, zone);
}

/* Epoch → "YYYY-MM-DD HH:MM:SS" lokal */
export const stamp = (ms, zone) => new Date(ms + offsetOf(ms, zone) * 36e5).toISOString().slice(0, 19).replace('T', ' ');

const PASARAN = ['Legi', 'Pahing', 'Pon', 'Wage', 'Kliwon'];
/* Pasaran Jawa: 17 Agustus 1945 = Legi (indeks 0). */
export function pasaran(dateStr) {
  const ms = Date.parse(dateStr + 'T00:00Z');
  const n = Math.round((ms - Date.UTC(1945, 7, 17)) / 864e5);
  return PASARAN[((n % 5) + 5) % 5];
}
export function hariMasehi(dateStr) {
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'UTC' }).format(Date.parse(dateStr + 'T12:00Z'));
}
export function masehi(dateStr) {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(Date.parse(dateStr + 'T12:00Z'));
}
export function hijri(dateStr) {
  try {
    return new Intl.DateTimeFormat('id-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(Date.parse(dateStr + 'T12:00Z'));
  } catch { return '—'; }
}

export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/* Unduh CSV dengan BOM UTF-8 agar Excel membaca huruf Indonesia dengan benar. */
export function downloadCsv(filename, rows) {
  const body = rows.map(r => r.map(c => {
    const s = String(c ?? '');
    return /[";\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(';')).join('\r\n');
  const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let toastTimer;
export function toast(text, ms = 3200) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Tersalin ke papan klip');
    return true;
  } catch {
    toast('Gagal menyalin otomatis. Pilih teks lalu salin manual.');
    return false;
  }
}

/* Tabel HTML dari baris [label, nilai, satuan]. Nilai sudah berupa string aman. */
export function tableHtml(rows) {
  return '<div class="scroll"><table class="tbl"><tbody>' + rows.map(([k, v, u]) =>
    `<tr><td class="f">${k}</td><td class="v">${v}${u ? ' ' + esc(u) : ''}</td></tr>`).join('') + '</tbody></table></div>';
}

/* Tabel langkah hisab: judul grup + baris [parameter, rumus/nilai, satuan]. */
export function stepsHtml(groups) {
  return groups.map((g, i) => `<div class="step-title c${i % 6}">${esc(g.t)}</div>` +
    (g.d ? `<p class="step-desc">${esc(g.d)}</p>` : '') +
    '<div class="scroll"><table class="tbl"><thead><tr><th>Parameter</th><th>Nilai desimal</th><th>Format</th></tr></thead><tbody>' +
    g.r.map(([k, v, u]) => {
      const dec = typeof v === 'number' ? fmt(v, 8) : esc(v);
      return `<tr><td class="f">${esc(k)}</td><td class="v">${dec}${u ? ' ' + esc(u) : ''}</td><td class="f">${typeof v === 'number' && u === '°' ? esc(dmsSafe(v)) : ''}</td></tr>`;
    }).join('') + '</tbody></table></div>').join('');
}
function dmsSafe(v) { return Number.isFinite(v) ? dms(v, 2) : ''; }

export function debounce(fn, ms = 250) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
