import {list as mushafList,reading} from '../mushaf.js';
/* Al-Qur'an: daftar surah dan mode baca.
   Daftar dirender ulang setiap masuk halaman; data surah dan tafsir di-cache di IndexedDB.
   Preferensi font, ukuran, dan bookmark tersimpan di localStorage. */
import { $, esc, copyText, toast } from '../util.js';
import { prefs, cacheGet, cacheSet } from '../storage.js';
import { QARI, fetchSurahList, fetchSurah, fetchTafsir } from '../api.js';

const FONTS = {
  amiri: { label: 'Amiri Quran', stack: "'Amiri Quran', 'Amiri', serif" },
  scheherazade: { label: 'Scheherazade New', stack: "'Scheherazade New', 'Scheherazade', serif" },
  noto: { label: 'Noto Naskh Arabic', stack: "'Noto Naskh Arabic', serif" },
  lateef: { label: 'Lateef', stack: "'Lateef', serif" }
};
const DAY = 864e5;

let el = null;
let surahs = [];          // daftar 114 surah (dalam memori)
let listSource = '';      // sumber daftar
let view = 'list';        // 'list' | 'read'
let current = null;       // surah yang sedang dibaca
let tafsirMap = null;     // Map nomorAyat → teks, untuk surah saat ini
let playIdx = -1;         // indeks ayat yang sedang diputar
let rq = 0;               // sekuens permintaan untuk membatalkan respons usang
let player = null;
let loadingList = null;

/* ---------- Preferensi huruf Arab ---------- */
export function applyArabPrefs() {
  const f = FONTS[prefs.get('arabFont', 'amiri')] || FONTS.amiri;
  const root = document.documentElement.style;
  root.setProperty('--arab-font', f.stack);
  root.setProperty('--arab-size', (prefs.get('arabSize', 32)) + 'px');
  root.setProperty('--arab-lh', String(prefs.get('arabLH', 2.1)));
}

function template() {
  return `
  <header>
    <p class="eb" id="qSub">Sumber teks dan audio: EQuran.id (Kemenag RI)</p>
    <h1>Al-Qur’an</h1>
  </header>

  <div id="listView" class="stack">
    <section class="card" aria-labelledby="hList">
      <h2 id="hList">Daftar surah</h2>
      <div class="grid2 sp1">
        <label>Cari nama, arti, atau nomor<input id="findSurah" placeholder="Contoh: Al-Baqarah, 2, Rahmah" autocomplete="off" maxlength="60"></label>
        <label>Tempat turun
          <select id="filterTurun"><option value="">Semua</option><option value="Makkiyah">Makkiyah</option><option value="Madaniyah">Madaniyah</option></select>
        </label>
      </div>
      <div class="row sp1 between">
        <p class="status" id="listStatus" role="status"></p>
        <button class="btn sm" id="reloadList" type="button">Muat ulang daftar</button>
      </div>
    </section>
    <section class="card" id="bookmarkCard" hidden aria-labelledby="hBm">
      <h2 id="hBm">Penanda</h2>
      <div class="tagrow sp1" id="bmList"></div>
    </section>
    <div id="surahGrid" class="surah-grid" aria-live="polite"></div>
  </div>

  <div id="readView" class="stack" hidden>
    <section class="card" aria-labelledby="hSurah">
      <div class="row between" style="align-items:flex-start">
        <div style="min-width:0">
          <h2 id="hSurah">Memuat…</h2>
          <p class="muted" id="surahMeta" style="margin:4px 0 0;font-size:13.5px"></p>
        </div>
        <button class="btn sm" id="backList" type="button">← Daftar surah</button>
      </div>
      <p class="status" id="readStatus" role="status"></p>
    </section>

    <section class="card" aria-labelledby="hCtl">
      <h2 id="hCtl">Pengaturan baca</h2>
      <div class="grid2 sp1">
        <label>Qari
          <select id="qari">${QARI.map(q => `<option value="${q.id}">${esc(q.name)}</option>`).join('')}</select>
        </label>
        <label>Font Arab
          <select id="arabFont">${Object.entries(FONTS).map(([k, f]) => `<option value="${k}">${esc(f.label)}</option>`).join('')}</select>
        </label>
      </div>
      <div class="row sp1">
        <button class="btn" id="smaller" type="button" aria-label="Perkecil huruf Arab">A−</button>
        <button class="btn" id="larger" type="button" aria-label="Perbesar huruf Arab">A+</button>
        <label style="min-width:150px">Jarak baris
          <select id="arabLH"><option value="1.8">Rapat (1,8)</option><option value="2.1">Standar (2,1)</option><option value="2.5">Lega (2,5)</option></select>
        </label>
      </div>
      <div class="row sp1">
        <label class="check"><input type="checkbox" id="showLatin">Latin</label>
        <label class="check"><input type="checkbox" id="showId" checked>Terjemahan</label>
        <label class="check"><input type="checkbox" id="showTafsir">Tafsir Kemenag</label>
        <label class="check"><input type="checkbox" id="autoNext" checked>Lanjut ayat berikutnya otomatis</label>
      </div>
      <div class="row sp1">
        <button class="btn pri" id="playSurah" type="button">Putar surah penuh</button>
        <button class="btn" id="stopAudio" type="button">Hentikan</button>
      </div>
      <audio id="player" controls preload="none" style="margin-top:12px"></audio>
      <p class="status" id="nowPlaying" aria-live="polite"></p>
    </section>

    <section class="card" aria-labelledby="hFind">
      <label>Cari ayat (nomor atau teks)<input id="findAyat" placeholder="Contoh: 5, rahmat, sabar" autocomplete="off"></label>
      <details><summary>Tanda wakaf dalam mushaf</summary><p>ۘ berhenti wajib · ۙ teruskan bacaan · ۚ boleh berhenti · ۖ lebih utama lanjut · ۗ lebih utama berhenti · ۛ berhenti pada salah satu dari dua tanda berpasangan.</p><p>Teks Utsmani dan terjemahan Indonesia dari QuranEnc melalui quran-json (Risan Bagja Pradana, CC BY-SA 4.0).</p></details><p class="status" id="ayatCount"></p>
    </section>

    <section class="card" id="bmHere">
      <h2>Ayat</h2>
      <div id="verses" class="sp1"></div>
    </section>
  </div>`;
}

/* ---------- Daftar surah ---------- */
async function loadSurahs(force = false) {
  if (surahs.length === 114 && !force) return;
  if (loadingList) return loadingList;
  surahs = mushafList; renderGrid();
  const status = $('listStatus');
  if (!force) {
    const cached = await cacheGet('surat-list', 7 * DAY);
    if (cached?.surahs?.length === 114) { surahs = cached.surahs; listSource = cached.source; renderGrid(); }
  }
  status.textContent = surahs.length ? '' : 'Memuat daftar surah…';
  loadingList = fetchSurahList()
    .then(async r => {
      surahs = r.surahs; listSource = r.source;
      await cacheSet('surat-list', r);
      status.textContent = r.source === 'quran-api-id' ? 'Memakai sumber cadangan (quran-api-id).' : '';
    })
    .catch(err => {
      status.textContent = surahs.length ? 'Pembaruan daftar gagal. Menampilkan data tersimpan.' : (err.message || 'Daftar belum tersedia. Sambungkan internet, lalu muat ulang.');
    })
    .finally(() => { loadingList = null; renderGrid(); });
  return loadingList;
}

function filtered() {
  const q = $('findSurah').value.toLowerCase().trim();
  const turun = $('filterTurun').value;
  return surahs.filter(s => (!turun || (s.tempatTurun || '').toLowerCase().includes(turun.toLowerCase())) &&
    [s.nomor, s.nama, s.namaLatin, s.arti].join(' ').toLowerCase().includes(q));
}

function renderGrid() {
  if (!el) return;
  const list = filtered();
  $('surahGrid').innerHTML = list.length
    ? list.map(s => `<a class="surah-card" href="#/quran/${s.nomor}" role="link" style="text-decoration:none">
        <span class="ar" lang="ar">${esc(s.nama)}</span>
        <span class="n">${s.nomor}. ${esc(s.namaLatin)}</span>
        <small>${esc(s.arti)} · ${s.jumlahAyat} ayat · ${esc(s.tempatTurun)}</small>
      </a>`).join('')
    : `<p class="muted">${surahs.length ? 'Surah tidak ditemukan.' : ''}</p>`;
  $('qSub').textContent = listSource === 'quran-api-id'
    ? 'Sumber cadangan: quran-api-id · audio dan tafsir terbatas'
    : 'Sumber teks dan audio: EQuran.id (Kemenag RI)';
  renderBookmarks();
}

function renderBookmarks() {
  const bms = prefs.get('bookmarks', []) || [];
  $('bookmarkCard').hidden = bms.length === 0;
  $('bmList').innerHTML = bms.map((b, i) => `
    <span class="row" style="gap:4px">
      <a class="chip lime" href="#/quran/${b.s}/${b.a}" style="text-decoration:none">${esc(b.name)} · ${b.a}</a>
      <button class="btn sm warn" type="button" data-bmdel="${i}" aria-label="Hapus penanda ${esc(b.name)} ayat ${b.a}">×</button>
    </span>`).join('');
}

/* ---------- Mode baca ---------- */
async function openSurah(n, ayat = 0) {
  const tk = ++rq;
  current = null; tafsirMap = null; playIdx = -1;
  $('hSurah').textContent = 'Memuat…';
  $('surahMeta').textContent = '';
  $('verses').innerHTML = '';
  $('readStatus').textContent = '';
  if (player) player.pause();

  const native=reading(n);
  current=native;
  $('hSurah').textContent=native.nomor+'. '+native.namaLatin+' · '+native.nama;
  $('surahMeta').textContent=native.arti+' · '+native.jumlahAyat+' ayat';
  renderVerses(); rememberRead(n,ayat||1);
  if(ayat) requestAnimationFrame(()=>document.getElementById('ayah-'+ayat)?.scrollIntoView());
  let data = await cacheGet('surah:' + n, 30 * DAY);
  if (!data) {
    try {
      data = await fetchSurah(n);
      await cacheSet('surah:' + n, data);
    } catch (err) {
      if (tk !== rq) return;
      $('readStatus').textContent='Mushaf offline · audio dan tafsir memerlukan internet.';
      return;
    }
  }
  if (tk !== rq) return;
  if(data.ayat.length!==native.ayat.length) return;
  data={...data,ayat:data.ayat.map(a=>({...a,teksArab:native.ayat[a.nomorAyat-1].teksArab}))};
  current = data;
  $('hSurah').textContent = `${data.nomor}. ${data.namaLatin} · ${data.nama}`;
  $('surahMeta').textContent = `${data.arti} · ${data.jumlahAyat} ayat · ${data.tempatTurun || ''}`;
  if (data.source === 'quran-api-id') $('readStatus').textContent = 'Memakai sumber cadangan. Audio per ayat mungkin tidak tersedia.';
  renderVerses();
  rememberRead(n, ayat || 1);
  if (ayat) requestAnimationFrame(() => document.getElementById('ayah-' + ayat)?.scrollIntoView({ block: 'start' }));
  if ($('showTafsir').checked) loadTafsir(n, tk);
}

function rememberRead(n, a) {
  const name = current?.namaLatin || surahs.find(s => s.nomor === n)?.namaLatin || `Surah ${n}`;
  prefs.set('lastRead', { s: n, a, name, at: Date.now() });
}

async function loadTafsir(n, tk) {
  if (tafsirMap) return renderVerses();
  const cached = await cacheGet('tafsir:' + n, 30 * DAY);
  if (cached) { tafsirMap = new Map(cached); return renderVerses(); }
  $('readStatus').textContent = 'Memuat tafsir…';
  try {
    const m = await fetchTafsir(n);
    if (tk !== rq) return;
    tafsirMap = m;
    await cacheSet('tafsir:' + n, [...m.entries()]);
    $('readStatus').textContent = '';
    renderVerses();
  } catch (err) {
    if (tk !== rq) return;
    $('readStatus').textContent = err.message || 'Tafsir belum tersedia.';
    $('showTafsir').checked = false;
    renderVerses();
  }
}

function renderVerses() {
  if (!current) return;
  const q = $('findAyat').value.toLowerCase().trim();
  const showLat = $('showLatin').checked, showId = $('showId').checked, showT = $('showTafsir').checked;
  const bms = prefs.get('bookmarks', []) || [];
  const list = current.ayat.filter(a => !q || String(a.nomorAyat) === q ||
    [a.teksArab, a.teksIndonesia, a.teksLatin].some(t => (t || '').toLowerCase().includes(q)));
  $('ayatCount').textContent = q ? `${list.length} dari ${current.ayat.length} ayat cocok` : `${current.ayat.length} ayat`;
  const basmalah = ![1, 9].includes(current.nomor) && !q
    ? `<p class="arab" lang="ar" style="font-size:calc(var(--arab-size) * .95)">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>` : '';
  $('verses').innerHTML = basmalah + (list.map(a => {
    const isBm = bms.some(b => b.s === current.nomor && b.a === a.nomorAyat);
    const t = tafsirMap?.get(a.nomorAyat);
    const playing = a.nomorAyat === (playIdx >= 0 ? current.ayat[playIdx]?.nomorAyat : -1);
    return `<article class="ayah ${playing ? 'now' : ''}" id="ayah-${a.nomorAyat}">
      <div class="row between" style="align-items:flex-start">
        <span class="no">${a.nomorAyat}</span>
        <div class="tools" style="margin:0">
          <button class="btn sm" type="button" data-play="${a.nomorAyat}">Dengar</button>
          <button class="btn sm ${isBm ? 'on' : ''}" type="button" data-mark="${a.nomorAyat}" aria-pressed="${isBm}">${isBm ? 'Ditandai' : 'Tandai'}</button>
          <button class="btn sm" type="button" data-copy="${a.nomorAyat}">Salin</button>
        </div>
      </div>
      <p class="arab" lang="ar">${esc(a.teksArab)}</p>
      ${showLat && a.teksLatin ? `<p><i>${esc(a.teksLatin)}</i></p>` : ''}
      ${showId ? `<p>${esc(a.teksIndonesia)}</p>` : ''}
      ${showT && t ? `<div class="tafsir"><b>Tafsir:</b> ${esc(t)}</div>` : ''}
    </article>`;
  }).join('') || '<p class="muted">Ayat tidak ditemukan.</p>');
}

/* ---------- Audio ---------- */
function audioUrl(a) {
  const q = $('qari').value;
  const url = a.audio?.[q] || Object.values(a.audio || {}).find(Boolean);
  return url && /^https:\/\//.test(url) ? url : null;
}

function playAyah(i) {
  if (!current || !current.ayat[i]) return;
  const url = audioUrl(current.ayat[i]);
  if (!url) { toast('Audio ayat ini belum tersedia untuk qari yang dipilih.'); return; }
  playIdx = i;
  player.src = url;
  player.play().catch(() => toast('Pemutaran diblokir browser. Tekan tombol putar pada pemutar.'));
  $('nowPlaying').textContent = `Memutar ayat ${current.ayat[i].nomorAyat} · ${QARI.find(q => q.id === $('qari').value)?.name || ''}`;
  renderVerses();
  document.getElementById('ayah-' + current.ayat[i].nomorAyat)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function playSurahFull() {
  if (!current) return;
  const url = current.audioFull?.[$('qari').value] || Object.values(current.audioFull || {}).find(Boolean);
  if (!url || !/^https:\/\//.test(url)) return toast('Audio surah penuh belum tersedia untuk qari ini.');
  playIdx = -1;
  player.src = url;
  player.play().catch(() => toast('Pemutaran diblokir browser. Tekan tombol putar pada pemutar.'));
  $('nowPlaying').textContent = `Memutar surah penuh · ${QARI.find(q => q.id === $('qari').value)?.name || ''}`;
}

/* ---------- Bookmark ---------- */
function toggleBookmark(a) {
  if (!current) return;
  const bms = prefs.get('bookmarks', []) || [];
  const i = bms.findIndex(b => b.s === current.nomor && b.a === a);
  if (i >= 0) bms.splice(i, 1);
  else bms.unshift({ s: current.nomor, a, name: current.namaLatin, at: Date.now() });
  prefs.set('bookmarks', bms.slice(0, 50));
  rememberRead(current.nomor, a);
  renderVerses();
  toast(i >= 0 ? 'Penanda dihapus' : 'Penanda tersimpan');
}

/* ---------- Tampilan ---------- */
function showView(v) {
  view = v;
  $('listView').hidden = v !== 'list';
  $('readView').hidden = v !== 'read';
}

function bind() {
  el.addEventListener('input', e => {
    if (e.target.id === 'findSurah') renderGrid();
    if (e.target.id === 'findAyat') renderVerses();
  });
  el.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'filterTurun') renderGrid();
    if (t.id === 'showLatin' || t.id === 'showId') renderVerses();
    if (t.id === 'showTafsir') {
      if (t.checked && current) loadTafsir(current.nomor, rq);
      else renderVerses();
    }
    if (t.id === 'arabFont') { prefs.set('arabFont', t.value); applyArabPrefs(); }
    if (t.id === 'arabLH') { prefs.set('arabLH', Number(t.value)); applyArabPrefs(); }
    if (t.id === 'qari' && current && playIdx >= 0) playAyah(playIdx);
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const id = b.id;
    if (id === 'reloadList') return loadSurahs(true);
    if (id === 'backList') { location.hash = '#/quran'; return; }
    if (id === 'larger' || id === 'smaller') {
      const cur = prefs.get('arabSize', 32);
      prefs.set('arabSize', Math.max(22, Math.min(60, cur + (id === 'larger' ? 2 : -2))));
      return applyArabPrefs();
    }
    if (id === 'playSurah') return playSurahFull();
    if (id === 'stopAudio') { player.pause(); playIdx = -1; $('nowPlaying').textContent = ''; return renderVerses(); }
    if (b.dataset.bmdel !== undefined) {
      const bms = prefs.get('bookmarks', []) || [];
      bms.splice(+b.dataset.bmdel, 1);
      prefs.set('bookmarks', bms);
      return renderBookmarks();
    }
    if (b.dataset.play) return playAyah(current.ayat.findIndex(a => a.nomorAyat === +b.dataset.play));
    if (b.dataset.mark) return toggleBookmark(+b.dataset.mark);
    if (b.dataset.copy) {
      const a = current.ayat.find(x => x.nomorAyat === +b.dataset.copy);
      if (a) copyText(`${a.teksArab}\n${a.teksIndonesia}\n(QS. ${current.namaLatin} ${a.nomorAyat})`);
    }
  });

  // Audio berlanjut otomatis ke ayat berikutnya.
  player.addEventListener('ended', () => {
    if (!current || playIdx < 0) return;
    if ($('autoNext').checked && playIdx + 1 < current.ayat.length) playAyah(playIdx + 1);
    else { playIdx = -1; $('nowPlaying').textContent = 'Selesai.'; renderVerses(); }
  });
}

function syncPrefsToControls() {
  $('arabFont').value = prefs.get('arabFont', 'amiri');
  $('arabLH').value = String(prefs.get('arabLH', 2.1));
  $('qari').value = prefs.get('qari', '05');
  $('qari').addEventListener('change', () => prefs.set('qari', $('qari').value));
}

export default {
  id: 'quran',
  title: 'Al-Qur’an',
  mounted: false,
  mount(root) {
    el = root;
    root.innerHTML = template();
    player = $('player');
    applyArabPrefs();
    bind();
    syncPrefsToControls();
  },
  enter(args) {
    applyArabPrefs();
    const n = Number(args[0]);
    if (Number.isInteger(n) && n >= 1 && n <= 114) {
      showView('read');
      const ayat = Number(args[1]) || 0;
      if (!current || current.nomor !== n) openSurah(n, ayat);
      else if (ayat) requestAnimationFrame(() => document.getElementById('ayah-' + ayat)?.scrollIntoView({ block: 'start' }));
      if (!surahs.length) loadSurahs();
      return;
    }
    // Mode daftar: selalu render ulang dari memori/cache, meski data sudah ada.
    showView('list');
    renderGrid();
    loadSurahs();
  },
  leave() {
    if (player) player.pause();
    playIdx = -1;
  }
};
