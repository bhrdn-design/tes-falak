// Mesin kalender berjalan dalam hari sipil lokal. Setiap batas bulan berasal
// dari tanggal 29 bulan sebelumnya, diikuti keputusan 29 atau 30 hari.
import { FM } from './falak.js';
import { state } from './state.js';
import { hijriToGregTab, gregToHijri, shiftHijriMonth, serial } from './hijri.js';
import { addDays, dayAt, noonOffset } from './util.js';

const starts = new Map(), observations = new Map(), sunsets = new Map();
const site = () => [state.loc.lat,state.loc.lon,state.loc.elev,state.loc.iana,state.loc.tz].join('/');
export const criterionNow = () => state.params.criterion || 'kitab';
export function sunset(iso) {
  const key = site() + iso;
  if (sunsets.has(key)) return sunsets.get(key);
  const A = window.Astronomy, loc = state.loc;
  const observer = new A.Observer(loc.lat, loc.lon, loc.elev || 0);
  const midnight = Date.parse(iso+'T00:00Z') - noonOffset(iso,loc)*36e5;
  const t = A.SearchRiseSet('Sun',observer,-1,new Date(midnight),1.2);
  const result = t && dayAt(+t.date,loc)===iso ? +t.date : null;
  sunsets.set(key,result);
  return result;
}
export function evaluation(iso) {
  const key=site()+iso;
  if (observations.has(key)) return observations.get(key);
  const ms=sunset(iso);
  if(ms===null) throw new Error('Matahari terbenam tidak tersedia pada lokasi dan tanggal evaluasi.');
  const A=window.Astronomy, t=new A.AstroTime(new Date(ms)), loc=state.loc;
  const ob=new A.Observer(loc.lat,loc.lon,loc.elev||0);
  const moon=A.Equator('Moon',t,ob,true,true);
  const alt=A.Horizon(t,ob,moon.ra,moon.dec).altitude;
  const elong=A.AngleBetween(A.GeoVector('Sun',t,true),A.GeoVector('Moon',t,true));
  const kitab=FM.haiah({...FM.angles(A,t),lat:loc.lat}).h;
  const waxing=A.MoonPhase(t)<90;
  const result={mabims:waxing && alt>=3 && elong>=6.4,wujud:waxing && alt>0,kitab:waxing && kitab>0,alt,elong};
  observations.set(key,result);
  return result;
}
function nextStart(start,c) {
  const day29=addDays(start,28);
  return addDays(day29,evaluation(day29)[c]?1:2);
}
export function localStart(y,m,c=criterionNow()) {
  const k=y*12+m-1, prefix=site()+'|'+c+'|';
  if(starts.has(prefix+k)) return starts.get(prefix+k);
  // Uji batas bawah dan atas dari perkiraan tabular. Awal bulan diterima
  // ketika kedua rangkaian tanggal 29/30 menghasilkan tanggal yang sama.
  for(const span of [12,24,48]){
    const seed=shiftHijriMonth(y,m,-span);
    const anchor=hijriToGregTab(seed.y,seed.m,1);
    let lo=addDays(anchor,-3), hi=addDays(anchor,3);
    for(let i=k-span+1;i<=k;i++){
      if(starts.has(prefix+i)){lo=hi=starts.get(prefix+i);continue;}
      lo=nextStart(lo,c);hi=nextStart(hi,c);
      if(lo===hi) starts.set(prefix+i,lo);
    }
    if(lo===hi) return lo;
  }
  throw new Error('Awal bulan lokal belum dapat ditentukan dari rangkaian magrib di lokasi ini.');
}
export function localDate(iso,c=criterionNow()) {
  let {y,m}=gregToHijri(iso,'tab');
  if(iso<localStart(y,m,c)) ({y,m}=shiftHijriMonth(y,m,-1));
  let n=shiftHijriMonth(y,m,1);
  if(iso>=localStart(n.y,n.m,c)){y=n.y;m=n.m;n=shiftHijriMonth(y,m,1);}
  const start=localStart(y,m,c), end=localStart(n.y,n.m,c);
  return {y,m,d:serial(iso)-serial(start)+1,start,length:serial(end)-serial(start),
    source:'Hisab lokal · '+({mabims:'MABIMS',wujud:'Wujudul hilal',kitab:'Irtifa Nurul Anwar'}[c])};
}
