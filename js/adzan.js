/* Mesin pengingat adzan global.
   - Berjalan di level aplikasi (bukan per halaman), jadi tetap aktif saat pindah ke Hilal, Kiblat, Al-Qur'an, atau Doa.
   - Pengaturan disimpan di localStorage (rf:adzan). File audio unggahan disimpan di IndexedDB.
   - Sumber audio: nada bawaan (Web Audio), file lokal (unggah), atau URL cadangan (https). */
import { prefs, idbGet, idbSet, idbDel } from './storage.js';
import { state } from './state.js';
import { computeSchedule, SALAT, NAMES, localClock } from './schedule.js';
import { dayAt, toast } from './util.js';

const DEFAULTS = { on: false, source: 'recording', url: '', volume: 0.8, notify: true, names: { Subuh: true, Zuhur: true, Asar: true, Magrib: true, Isya: true } };
export const adzan = { ...DEFAULTS, ...(prefs.get('adzan', {}) || {}), names: { ...DEFAULTS.names, ...((prefs.get('adzan', {}) || {}).names || {}) } };
let fired = new Set();          // kunci "YYYY-MM-DD|Nama" agar tidak berbunyi dua kali
let player = null;
let ctx = null;                 // AudioContext, dibuka setelah interaksi pengguna
let azanBuffer=null, activeSource=null;
function prepareRecording(){
  if(!ctx || azanBuffer) return;
  azanBuffer=fetch('assets/azan.mp3').then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).catch(()=>{azanBuffer=null;return null;});
}
let fileUrl = null;             // object URL dari blob unggahan
let timer = null;
let onFire = null;

export function saveAdzan(patch) {
  Object.assign(adzan, patch);
  const { on, source, url, volume, notify, names } = adzan;
  prefs.set('adzan', { on, source, url, volume, notify, names });
}

/* Dipanggil dari tombol (gesture) agar AudioContext diizinkan browser. */
export function unlockAudio() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    prepareRecording();
  } catch { /* perangkat tanpa Web Audio */ }
}

/* Nada bawaan: tiga nada menurun, lembut, tanpa file eksternal. */
function playTone(volume) {
  unlockAudio();
  if (!ctx) return false;
  const t0 = ctx.currentTime;
  [[659.25, 0], [587.33, 0.7], [523.25, 1.4]].forEach(([f, dt]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + dt);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, volume * 0.5), t0 + dt + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.9);
    o.connect(g).connect(ctx.destination);
    o.start(t0 + dt); o.stop(t0 + dt + 1);
  });
  return true;
}

/* Sumber file: unggahan (IndexedDB) lalu URL cadangan. Bila gagal, jatuh ke nada bawaan. */
async function playFile(volume) {
  let src = null;
  if(adzan.source==='recording') src='assets/azan.mp3';
  else if (adzan.source === 'file') {
    const blob = await idbGet('blobs', 'adzan');
    if (blob) { if (!fileUrl) fileUrl = URL.createObjectURL(blob); src = fileUrl; }
  } else if (adzan.source === 'url' && /^https:\/\//.test(adzan.url)) {
    src = adzan.url;
  }
  if (!src) return playTone(volume);
  try {
    const a = player ||= new Audio(); a.pause(); a.src=src;
    a.volume = volume;
    await a.play();
    return true;
  } catch {
    toast('Sumber audio gagal diputar. Memakai nada bawaan.');
    return playTone(volume);
  }
}

export function stopAdzanSound(){
  if(activeSource){try{activeSource.stop();}catch{} activeSource=null;}
  player?.pause();
}
export async function playAdzanSound() {
  if(adzan.source==='recording' && ctx && azanBuffer){
    const buffer=await azanBuffer;
    if(buffer && ctx.state==='running'){
      if(activeSource){try{activeSource.stop();}catch{}}
      const source=ctx.createBufferSource(), gain=ctx.createGain();
      source.buffer=buffer;gain.gain.value=adzan.volume;source.connect(gain).connect(ctx.destination);
      source.start();activeSource=source;return true;
    }
  }
  if (adzan.source === 'tone') return playTone(adzan.volume);
  return playFile(adzan.volume);
}

export async function requestNotifPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try { return await Notification.requestPermission(); } catch { return 'denied'; }
}

export async function sendNotice(title,body,tag){
  if(!('Notification' in window)||Notification.permission!=='granted') return false;
  const options={body,tag,icon:'icons/icon.svg'};
  try{
    const reg=await navigator.serviceWorker?.getRegistration();
    if(reg) await reg.showNotification(title,options);
    else new Notification(title,options);
    return true;
  }catch{return false;}
}
function notify(name,time){
  if(adzan.notify) sendNotice('Waktunya '+name,time+' · '+(state.loc.label||'lokasi Anda'),'rf-'+name);
}

/* Cek setiap 15 detik. Peristiwa dianggap "tepat waktu" bila terjadi dalam 2 menit terakhir,
   sehingga tab yang sempat tertidur tetap membunyikan pengingat saat aktif kembali. */
export function checkAdzan(now = Date.now()) {
  if (!adzan.on) return;
  const loc = state.loc, p = state.params;
  const today = dayAt(now, loc);
  const sch = computeSchedule(today, loc, p);
  for (const name of SALAT) {
    if (!adzan.names[name]) continue;
    const e = sch.epochs[NAMES.indexOf(name)];
    if (!Number.isFinite(e)) continue;
    const key = today + '|' + name;
    if (fired.has(key)) continue;
    if (now >= e && now - e <= 120000) {
      fired.add(key);
      const time = localClock(e, loc, false);
      notify(name, time);
      playAdzanSound();
      if (onFire) onFire(name, time);
    }
  }
  // bersihkan kunci hari lalu
  if (fired.size > 40) fired = new Set([...fired].filter(k => k.startsWith(today)));
}

export function startAdzanEngine(callback) {
  onFire = callback || null;
  if (timer) clearInterval(timer);
  checkAdzan();
  timer = setInterval(() => checkAdzan(), 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkAdzan(); });
}

export async function uploadAdzanFile(file) {
  if (!file) return false;
  if (file.size > 8 * 1024 * 1024) { toast('File terlalu besar (maks 8 MB).'); return false; }
  await idbSet('blobs', 'adzan', file);
  if (fileUrl) { URL.revokeObjectURL(fileUrl); fileUrl = null; }
  saveAdzan({ source: 'file' });
  return true;
}

export async function removeAdzanFile() {
  await idbDel('blobs', 'adzan');
  if (fileUrl) { URL.revokeObjectURL(fileUrl); fileUrl = null; }
  if (adzan.source === 'file') saveAdzan({ source: 'tone' });
}
