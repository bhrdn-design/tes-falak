/* Doa & Dzikir: data dari EQuran.id (cache IndexedDB), cadangan 22 doa bawaan saat offline. */
import { $, esc, copyText, toast } from '../util.js';
import { prefs, cacheGet, cacheSet } from '../storage.js';
import { fetchDoaAll, normDoa } from '../api.js';
import { DOA_FALLBACK } from '../doa-fallback.js';
import { applyArabPrefs } from './quran.js';

const DAY = 864e5;
let el = null;
let doas = [], everyday=true;
let source = '';            // 'equran' | 'cache' | 'bawaan'
let loading = null;
let grupFilter = '', tagFilter = '';

const fallbackDoas = () => DOA_FALLBACK.map((d, i) => normDoa({ grup: d[0], judul: d[1], arab: d[2], latin: d[3], arti: d[4] }, i));

function template() {
  return `
  <header>
    <p class="eb">Sumber: EQuran.id · Doa &amp; Dzikir API</p>
    <h1>Doa sehari-hari</h1>
  </header>
  <section class="card" aria-labelledby="hDoaF">
    <label>Koleksi<select id="doaScope"><option value="daily">Doa sehari-hari</option><option value="all">Semua doa dan dzikir EQuran</option></select></label>
    <div class="grid2 sp1">
      <label>Judul, bacaan, atau arti<input id="findDoa" placeholder="Contoh: tidur, makan, masjid" autocomplete="off" maxlength="80"></label>
      <label>Grup / kategori<select id="grupSel"><option value="">Semua kategori</option></select></label>
    </div>
    <div class="row sp1 between">
      <label class="check"><input type="checkbox" id="onlyFav">Hanya favorit</label>
      <button class="btn sm" id="reloadDoa" type="button">Muat ulang</button>
    </div>
    <div class="grid3 sp1">
      <label>Font Arab<select id="doaFont">${['amiri:Amiri Quran', 'scheherazade:Scheherazade New', 'noto:Noto Naskh Arabic', 'lateef:Lateef'].map(x => { const [k, v] = x.split(':'); return `<option value="${k}">${v}</option>`; }).join('')}</select></label>
      <div class="row" style="align-items:flex-end"><button class="btn" id="doaSmaller" type="button" aria-label="Perkecil huruf Arab">A−</button><button class="btn" id="doaLarger" type="button" aria-label="Perbesar huruf Arab">A+</button></div>
      <label>Jarak baris<select id="doaLH"><option value="1.8">Rapat</option><option value="2.1">Standar</option><option value="2.5">Lega</option></select></label>
    </div>
    <div class="tagrow sp1" id="tagRow" aria-label="Filter tag"></div>
    <p class="status" id="doaStatus" role="status"></p>
  </section>
  <div id="doaList" class="stack" aria-live="polite"></div>`;
}

async function loadDoa(force = false) {
  if (doas.length && !force) return;
  if (loading) return loading;
  const status = $('doaStatus');
  if (!force) {
    const cached = await cacheGet('doa-all', 7 * DAY);
    if (cached?.length) { doas = cached.map((d, i) => normDoa(d, i)); source = 'cache'; render(); }
  }
  if (!doas.length) { doas = fallbackDoas(); source = 'bawaan'; render(); }
  status.textContent = 'Memuat koleksi doa…';
  loading = fetchDoaAll()
    .then(async list => {
      doas = list; source = 'equran';
      await cacheSet('doa-all', list);
      status.textContent = '';
    })
    .catch(err => {
      status.textContent = source === 'equran' || source === 'cache'
        ? 'Pembaruan gagal. Menampilkan data tersimpan.'
        : `Internet tidak tersedia. Menampilkan ${DOA_FALLBACK.length} doa bawaan. ${err.message || ''}`.trim();
    })
    .finally(() => { loading = null; render(); });
  return loading;
}

function daily(){return fallbackDoas().filter(d=>['Sebelum makan','Selesai makan','Sebelum tidur','Bangun tidur','Keluar rumah','Salam ketika masuk rumah','Masuk masjid','Keluar masjid'].includes(d.judul));}
function collection(){return everyday?daily():doas;}
function fillFilters() {
  const groups = [...new Set(collection().map(d => d.grup).filter(Boolean))].sort();
  const cur = grupFilter;
  $('grupSel').innerHTML = '<option value="">Semua kategori</option>' + groups.map(g => `<option ${g === cur ? 'selected' : ''}>${esc(g)}</option>`).join('');
  const tags = [...new Set(collection().flatMap(d => d.tag))].sort().slice(0, 40);
  $('tagRow').innerHTML = tags.length
    ? `<button class="chip ${!tagFilter ? 'lime' : 'ghost'}" type="button" data-tag="">Semua tag</button>` +
      tags.map(t => `<button class="chip ${tagFilter === t ? 'lime' : 'ghost'}" type="button" data-tag="${esc(t)}">${esc(t)}</button>`).join('')
    : '';
}

function filtered() {
  const q = $('findDoa').value.toLowerCase().trim();
  const favs = prefs.get('doaFav', []) || [];
  const onlyFav = $('onlyFav').checked;
  return collection().filter(d =>
    (!grupFilter || d.grup === grupFilter) &&
    (!tagFilter || d.tag.includes(tagFilter)) &&
    (!onlyFav || favs.includes(d.id)) &&
    [d.judul, d.arab, d.latin, d.arti, d.grup, d.tag.join(' ')].join(' ').toLowerCase().includes(q)
  );
}

function render() {
  if (!el) return;
  fillFilters();
  const favs = prefs.get('doaFav', []) || [];
  const list = filtered();
  $('doaList').innerHTML = list.length
    ? list.map(d => {
        const fav = favs.includes(d.id);
        return `<article class="card" id="doa-${esc(d.id)}">
          <div class="row between" style="align-items:flex-start">
            <span class="chip sun">${esc(d.grup)}</span>
            <div class="row" style="gap:6px">
              <button class="btn sm ${fav ? 'on' : ''}" type="button" data-fav="${esc(d.id)}" aria-pressed="${fav}">${fav ? '★ Favorit' : '☆ Favorit'}</button>
              <button class="btn sm" type="button" data-copy="${esc(d.id)}">Salin doa</button>
            </div>
          </div>
          <h3 style="margin-top:10px">${esc(d.judul)}</h3>
          <p class="arab" lang="ar">${esc(d.arab)}</p>
          ${d.latin ? `<p><i>${esc(d.latin)}</i></p>` : ''}
          ${d.arti ? `<p>${esc(d.arti)}</p>` : ''}
          ${d.ref ? `<small class="muted">Sumber: ${esc(d.ref)}</small>` : ''}
          ${d.tag.length ? `<div class="tagrow sp1">${d.tag.map(t => `<button class="chip ghost" type="button" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
        </article>`;
      }).join('')
    : '<p class="muted">Doa tidak ditemukan. Ubah kata kunci atau filter.</p>';
  if(everyday) $('doaStatus').textContent=''; else if (source === 'bawaan') $('doaStatus').textContent = `Menampilkan ${DOA_FALLBACK.length} doa bawaan (offline).`;
}

function docText(d) {
  return `${d.judul}\n${d.arab}\n${d.latin}\n${d.arti}${d.ref ? '\n(' + d.ref + ')' : ''}`;
}

function bind() {
  el.addEventListener('input', e => { if (e.target.id === 'findDoa') render(); });
  el.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'grupSel') { grupFilter = t.value; render(); }
    if(t.id==='doaScope'){everyday=t.value==='daily';grupFilter=tagFilter='';render();if(!everyday)loadDoa();}
    if (t.id === 'onlyFav') render();
    if (t.id === 'doaFont') { prefs.set('arabFont', t.value); applyArabPrefs(); }
    if (t.id === 'doaLH') { prefs.set('arabLH', Number(t.value)); applyArabPrefs(); }
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'reloadDoa') return loadDoa(true);
    if (b.id === 'doaLarger' || b.id === 'doaSmaller') {
      const cur = prefs.get('arabSize', 32);
      prefs.set('arabSize', Math.max(22, Math.min(60, cur + (b.id === 'doaLarger' ? 2 : -2))));
      return applyArabPrefs();
    }
    if (b.dataset.tag !== undefined) {
      tagFilter = b.dataset.tag;
      return render();
    }
    if (b.dataset.fav !== undefined) {
      const favs = prefs.get('doaFav', []) || [];
      const i = favs.indexOf(b.dataset.fav);
      if (i >= 0) favs.splice(i, 1); else favs.push(b.dataset.fav);
      prefs.set('doaFav', favs);
      return render();
    }
    if (b.dataset.copy !== undefined) {
      const d = collection().find(x => x.id === b.dataset.copy);
      if (d) copyText(docText(d));
    }
  });
}

export default {
  id: 'doa',
  title: 'Doa & Dzikir',
  mounted: false,
  mount(root) {
    el = root;
    root.innerHTML = template();
    $('doaFont').value = prefs.get('arabFont', 'amiri');
    $('doaLH').value = String(prefs.get('arabLH', 2.1));
    bind();
  },
  enter() {
    applyArabPrefs();
    $('doaFont').value = prefs.get('arabFont', 'amiri');
    render();
    if(!everyday)loadDoa();
  }
};
