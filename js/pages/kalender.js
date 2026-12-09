import { localDate, sunset, criterionNow } from '../lunar-local.js';
import { gregToHijri, hijriLabel, HIJRI_MONTHS, hijriToGregTab, serial, jawa, JAVA_MONTHS } from '../hijri.js';
import { addDays, masehi, hariMasehi, pasaran, dayAt } from '../util.js';
import { state } from '../state.js';

let root, selected, mode = 'local', evening = false, live = true, phase = 'live', tickKey = '';
const today = () => dayAt(Date.now(), state.loc);
const min = '1800-01-01', max = '2200-12-31';
const monthTitle = new Intl.DateTimeFormat('id-ID', {month:'long', year:'numeric', timeZone:'UTC'});
const names = ['Sen','Sel','Rab','Kam','Jum','Sab','Min'];
const short = ['Muh','Saf','Raw','Rak','Jaw','Jak','Raj','Syb','Ram','Syw','Dkd','Dhj'];
const anchor = 'https://aceh.kemenag.go.id/informasi/kalender-hijriah-indonesia-tahun-2026';
const jawaRef = 'https://eprints.walisongo.ac.id/id/eprint/3751/5/102111087_Bab4.pdf';
const phaseDay = iso => evening ? addDays(iso,1) : iso;
const convert = (iso,mode) => mode==='local' ? localDate(iso) : gregToHijri(iso,mode);
function refresh(now=Date.now()) {
  if(live) selected=dayAt(now,state.loc);
  const ss=phase==='live' ? sunset(selected) : null;
  evening=phase==='eve' || (phase==='live' && selected===today() && ss!==null && now>=ss);
  const key=[selected,evening,mode,phase,live,criterionNow(),state.loc.lat,state.loc.lon,state.loc.tz].join('|');
  if(key!==tickKey){tickKey=key;render();}
}
function select(iso) {
  if (iso < min || iso > max || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
  selected = iso; live=false; refresh();
}
function moveMonth(n) {
  const date = new Date(selected.slice(0,7) + '-01T00:00Z');
  date.setUTCMonth(date.getUTCMonth() + n);
  const first = date.toISOString().slice(0,10);
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  select(addDays(first, Math.min(Number(selected.slice(-2)), date.getUTCDate()) - 1));
}
function render(){
  try { draw(); } catch(e) {
    root.innerHTML='<section class="card"><h1>Kalender Falak</h1><p>Hisab lokal belum tersedia karena waktu terbenam atau awal bulan tidak dapat ditentukan.</p><button class="btn" id="calFallback">Lihat kalender acuan</button></section>';
  }
}
function draw() {
  const first = selected.slice(0,7) + '-01';
  const date = new Date(first + 'T00:00Z');
  const offset = (date.getUTCDay() + 6) % 7;
  const title = monthTitle.format(date);
  const base = phaseDay(selected), h = convert(base,mode), j = jawa(base);
  let cells = '<span></span>'.repeat(offset);
  date.setUTCMonth(date.getUTCMonth()+1,0);
  for (let d = 1; d <= date.getUTCDate(); d++) {
    const iso = addDays(first,d-1), ref = phase==='eve' ? phaseDay(iso) : iso, lunar = convert(ref,mode);
    cells += `<button data-day="${iso}" aria-pressed="${iso===selected}" aria-label="${masehi(iso)}, ${hijriLabel(lunar)}, ${pasaran(ref)}"><b>${d}</b><small>${lunar.d} ${short[lunar.m-1]}</small><small>${pasaran(ref)}</small></button>`;
  }
  root.innerHTML = `<header><h1 id="h-kalender">Kalender Falak</h1></header>
  <div class="cal-layout"><section class="card cal-sheet"><div class="cal-head"><h2>${title}</h2><div class="row"><button class="btn sm" data-move="-1" aria-label="Bulan sebelumnya" ${first===min?'disabled':''}>‹</button><button class="btn sm" id="calNow">Hari ini</button><button class="btn sm" data-move="1" aria-label="Bulan berikutnya" ${selected.slice(0,7)==='2200-12'?'disabled':''}>›</button></div></div>
  <div class="cal-grid">${names.map(n=>'<strong>'+n+'</strong>').join('')}${cells}</div>
  <p class="cal-caption">Masehi · Hijriah · Pasaran · ${phase==='eve'?'malam':'siang'}</p></section>
  <aside class="cal-side"><section class="card cal-summary" aria-live="polite"><small>${hariMasehi(selected)}, ${masehi(selected)}</small><h2>${hijriLabel(h)}</h2><p>${live?'Sekarang · ':''}${h.source} · ${evening?'selepas magrib':'siang hari'}</p>${mode==='local'?'<p><b>'+ (h.length===30?'Istikmal · 30 hari':'Bulan berumur 29 hari')+'</b></p>':''}<hr><small>Penanggalan Jawa</small><h3>${j ? j.d+' '+JAVA_MONTHS[j.m-1]+' '+j.y+' '+j.windu : 'Di luar kurup Asapon'}</h3><p>${hariMasehi(base)} ${pasaran(base)}</p></section>
  <section class="card cal-fields"><label>Pilih tanggal Masehi<input id="calDate" type="date" min="${min}" max="${max}" value="${selected}"></label>
  <label>Acuan Hijriah<select id="calMethod"><option value="local" ${mode==='local'?'selected':''}>Hisab lokal · mengikuti menu Hilal</option><option value="auto" ${mode==='auto'?'selected':''}>Indonesia (Kemenag / BMKG)</option><option value="tab" ${mode==='tab'?'selected':''}>Hisab urfi (tabular)</option></select></label>
  <label>Bagian hari<select id="calPhase"><option value="live" ${phase==='live'?'selected':''}>Otomatis · magrib setempat</option><option value="day" ${phase==='day'?'selected':''}>Siang hari</option><option value="eve" ${phase==='eve'?'selected':''}>Selepas magrib</option></select></label></section></aside></div>
  <details class="card"><summary>Konversi Hijriah ke Masehi</summary><form id="calReverse" class="row sp1"><label>Tanggal<input type="number" min="1" max="30" required name="d" value="${h.d}"></label><label>Bulan<select name="m">${HIJRI_MONTHS.map((m,i)=>`<option value="${i+1}" ${h.m===i+1?'selected':''}>${m}</option>`).join('')}</select></label><label>Tahun H<input type="number" required min="1214" max="1625" name="y" value="${h.y}"></label><button class="btn">Cari tanggal</button></form><p role="status" id="calMsg"></p></details>
  <details class="card cal-method"><summary>Rumus dan sumber tanggal</summary><p>Tanggal Masehi mengikuti hari sipil. Pilihan selepas magrib memajukan tanggal Hijriah, tanggal Jawa, dan weton satu hari untuk malam yang dimulai pada tanggal Masehi terpilih.</p>
  <p><b>${h.source}.</b> Awal bulan ini ${masehi(h.start)}. Selisih ${serial(base)-serial(h.start)} hari + 1 = tanggal ${h.d}. Mode Indonesia memuat Kalender Kemenag 2026 mulai awal Rajab 1447 H (21 Desember 2025), dilanjutkan dengan Almanak BMKG untuk 1 Januari–7 Februari 2027. Di luar rentang ini, aplikasi memakai hisab urfi.</p>
  <p>Hisab urfi memakai siklus 30 tahun dengan 11 tahun kabisat. Untuk tahun Y, bulan M, tanggal D, hari Julian pada pukul 00.00 UTC adalah 1948439,5 + 354(Y−1) + ⌊(3+11Y)/30⌋ + ⌈29,5(M−1)⌉ + D−1.</p>
  <p>Pasaran memakai selisih hari dari Jumat Legi, 17 Agustus 1945, modulo 5. Urutannya Legi, Pahing, Pon, Wage, Kliwon. Kalender Jawa memakai kurup Asapon dengan acuan 1 Sura 1939 Alip pada 31 Januari 2006. Satu windu berisi 2.835 hari. Tahun Ehe, Dal, dan Jimakir mendapat tambahan satu hari di akhir tahun, dengan koreksi di akhir kurup.</p>
  <p><a href="${anchor}" target="_blank" rel="noopener">Kalender Hijriah Indonesia 2026</a> · <a href="https://content.bmkg.go.id/wp-content/uploads/Almanak_2027.pdf" target="_blank" rel="noopener">Almanak BMKG 2027</a> · <a href="${jawaRef}" target="_blank" rel="noopener">Kajian penanggalan Jawa Asapon</a></p></details>`;
}
export default {
  title:'Kalender', enter(){ selected ||= today();tickKey='';refresh(); }, onTick(now){refresh(now);},
  mount(el) {
    root = el;
    el.addEventListener('click',e=>{
      const b = e.target.closest('button');
      if(b?.dataset.day) { select(b.dataset.day); root.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true}); }
      else if(b?.dataset.move) moveMonth(Number(b.dataset.move));
      else if(b?.id==='calNow'){live=true;phase='live';refresh();}
      else if(b?.id==='calFallback'){mode='auto';refresh();}
    });
    el.addEventListener('change',e=>{
      if(e.target.id==='calDate' && e.target.validity.valid) select(e.target.value);
      if(e.target.id==='calMethod'){ mode=e.target.value; refresh(); }
      if(e.target.id==='calPhase'){ phase=e.target.value; refresh(); }
    });
    el.addEventListener('submit',e=>{
      e.preventDefault();
      const f = new FormData(e.target), y=Number(f.get('y')), m=Number(f.get('m')), d=Number(f.get('d'));
      const guess = hijriToGregTab(y,m,d);
      for(let offset=-4;offset<=4;offset++){
        const iso = addDays(guess,offset), h=convert(iso, mode);
        const civil = evening ? addDays(iso,-1) : iso;
        if(h.y===y && h.m===m && h.d===d && civil>=min && civil<=max){ select(civil); return; }
      }
      root.querySelector('#calMsg').textContent='Tanggal tersebut tidak tersedia dalam bulan atau rentang kalender yang dipilih.';
    });
  }
};
