/* Rumah Falak · pustaka hisab murni (tanpa DOM).
   Rumus Irsyad al-Murid, Haiah Nurul Anwar, arah kiblat, rashdul kiblat. */
'use strict';
export const FM=(()=>{
const R=Math.PI/180,mod=(x,n=360)=>((x%n)+n)%n,clamp=(v,a=-1,b=1)=>Math.min(b,Math.max(a,v));
const sin=x=>Math.sin(x*R),cos=x=>Math.cos(x*R),tan=x=>Math.tan(x*R);
const asin=x=>Math.asin(clamp(x))/R,acos=x=>Math.acos(clamp(x))/R,atan=x=>Math.atan(x)/R;
const KA={lat:21+25/60+21/3600,lon:39+49/60+34/3600};
const MK=23+26/60+40/3600, AQK=5, HORIZ=1+13/60; // kitab Nurul Anwar
const pad=n=>String(n).padStart(2,'0');
function hms(h,sec=true){if(!Number.isFinite(h))return '—';let t=Math.round(h*3600);if(!sec)t=Math.round(h*60)*60;t=mod(t,86400);return pad(Math.floor(t/3600))+':'+pad(Math.floor(t/60)%60)+(sec?':'+pad(t%60):'')}
function dms(x,dec=2){if(!Number.isFinite(x))return '—';const s=x<0?'−':'',n=Math.round(Math.abs(x)*3600*Math.pow(10,dec)),f=Math.pow(10,dec);let d=Math.floor(n/(3600*f)),m=Math.floor(n/(60*f))%60,sec=(n%(60*f))/f;return s+d+'° '+pad(m)+'′ '+sec.toFixed(dec).padStart(dec?3+dec:2,'0').replace('.',',')+'″'}
function jd(Y,M,D,H){if(M<=2){Y--;M+=12}const Aa=Math.floor(Y/100),A=Math.floor(Aa/4),B=2-Aa+A;return Math.floor(365.25*(Y+4716))+Math.floor(30.6001*(M+1))+D+H/24+B-1524.5}
/* Data Matahari · rumus Irsyad al-Murid */
function sun(JD){const T=(JD-2451545)/36525,S=mod(280.46645+36000.76983*T),m=mod(357.52910+35999.053*T),N=mod(125.04-1934.136*T);
const K1=(17.264*sin(N)+.206*sin(2*N))/3600,K2=-1.264*sin(2*S)/3600,R1=(9.23*cos(N)-.09*cos(2*N))/3600,R2=.548*cos(2*S)/3600;
const Q=23.43929111+R1+R2-46.815*T/3600,E=(6898.06*sin(m)+72.095*sin(2*m)+.966*sin(3*m))/3600,S1=S+E+K1+K2-20.47/3600;
const dek=asin(sin(S1)*sin(Q)),eot=(-1.915*sin(m)-.02*sin(2*m)+2.466*sin(2*S1)-.053*sin(4*S1))/15,sd=.267/(1-.017*cos(m));
return {T,S,m,N,K1,K2,R1,R2,Q,E,S1,dek,eot,sd}}
/* Waktu salat */
function prayer(o){const {date,lat,lon,elev,tz,asar=1,ikh=0,datum='ut',fajr=-20,isha=-18,duha=4.5}=o;
const [Y,M,D]=date.split('-').map(Number),H=datum==='ut'?12:12-tz,JD=jd(Y,M,D,H),s=sun(JD),dek=s.dek;
const F=-tan(lat)*tan(dek),G=cos(lat)*cos(dek),dip=1.76/60*Math.sqrt(Math.max(0,elev)),ref=34.5/60,hp=.0024,k=ikh/60;
const DZ=12-s.eot+tz-lon/15,hs=-(s.sd+ref+dip)-hp,Bz=Math.abs(lat-dek),ha=atan(1/(tan(Bz)+asar));
const arc=h=>{const x=(F+sin(h)/G);return Math.abs(G)<1e-12||Math.abs(x)>1+1e-12?NaN:acos(x)/15};
const aS=arc(fajr),aT=arc(hs),aD=arc(duha),aA=arc(ha),aI=arc(isha);
const subuh=DZ-aS+k,times=[subuh-1/6,subuh,DZ-aT-k,DZ-aD+k,DZ+k,Bz>=90?NaN:DZ+aA+k,DZ+aT+k,DZ+aI+k];
const f=(n,d=6)=>Number.isFinite(n)?+n.toFixed(d):NaN;
const steps=[
{t:'Julian Day',r:[['Y, M, D',`${Y}, ${M}, ${D}`,''],['Aa = INT(Y/100)',Math.floor((M<=2?Y-1:Y)/100),''],['A = INT(Aa/4)',Math.floor(Math.floor((M<=2?Y-1:Y)/100)/4),''],['B = 2 − Aa + A',2-Math.floor((M<=2?Y-1:Y)/100)+Math.floor(Math.floor((M<=2?Y-1:Y)/100)/4),''],['H (jam UT)',H,''],['JD = INT(365,25(Y+4716)) + INT(30,6001(M+1)) + D + H/24 + B − 1524,5',f(JD,5),'']]},
{t:'Data Matahari',r:[['T = (JD − 2451545) / 36525',f(s.T,9),''],['S = 280,46645 + 36000,76983·T',f(s.S),'°'],['m = 357,52910 + 35999,053·T',f(s.m),'°'],['N = 125,04 − 1934,136·T',f(s.N),'°'],["K′ = (17,264 sin N + 0,206 sin 2N)/3600",f(s.K1,8),'°'],['K″ = −1,264 sin 2S / 3600',f(s.K2,8),'°'],["R′ = (9,23 cos N − 0,09 cos 2N)/3600",f(s.R1,8),'°'],['R″ = 0,548 cos 2S / 3600',f(s.R2,8),'°'],["Q′ = 23,43929111 + R′ + R″ − 46,815·T/3600",f(s.Q,8),'°'],['E = (6898,06 sin m + 72,095 sin 2m + 0,966 sin 3m)/3600',f(s.E,8),'°'],["S′ = S + E + K′ + K″ − 20,47/3600",f(s.S1,8),'°'],['Deklinasi δ = arcsin(sin S′ · sin Q′)',f(dek,8),'°'],['Perata waktu e = (−1,915 sin m − 0,02 sin 2m + 2,466 sin 2S′ − 0,053 sin 4S′)/15',f(s.eot,8)+' jam ('+f(s.eot*60,4)+' menit)',''],['Semidiameter sd = 0,267 / (1 − 0,017 cos m)',f(s.sd,8),'°']]},
{t:'Zuhur',r:[['WIS = 12:00:00 · LMT = 12 − e',hms(12-s.eot),''],['Zuhur daerah = 12 − e + (TZ·15 − λ)/15',hms(DZ),''],...(k?[['Ikhtiyat',ikh+' menit','']]:[])]},
{t:'Besaran bantu',r:[['F = −tan φ · tan δ',f(F,8),''],['G = cos φ · cos δ',f(G,8),''],['Dip = 1,76/60 · √TT',f(dip,6),'°'],['Refraksi + parallax',f(ref,4)+' + '+hp,'°'],['h terbit/magrib = −(sd + 34,5′ + Dip) − 0,0024',f(hs,6),'°']]},
{t:'Asar',r:[['B = |φ − δ|',f(Bz,6),'°'],[asar===2?'h = arc cot(2 + tan B)':'h = arc cot(1 + tan B)',f(ha,6),'°'],['Sudut waktu t = arccos(F + sin h / G)',f(aA*15,6),'°'],['Asar = Zuhur + t/15',hms(times[5]),'']]},
{t:'Magrib · Isya · Terbit',r:[['t Magrib = arccos(F + sin h / G), h = h magrib',f(aT*15,6),'°'],['Magrib = Zuhur + t/15',hms(times[6]),''],['Isya · h = '+isha+'° → t',f(aI*15,6)+'°',''],['Isya = Zuhur + t/15',hms(times[7]),''],['Terbit = Zuhur − t Magrib/15'+(k?' − ikhtiyat':''),hms(times[2]),'']]},
{t:'Subuh · Imsak · Duha',r:[['Subuh · h = '+fajr+'° → t',f(aS*15,6)+'°',''],['Subuh = Zuhur − t/15'+(k?' + ikhtiyat':''),hms(times[1]),''],['Imsak = Subuh − 10 menit',hms(times[0]),''],['Duha · h = '+duha+'° → t',f(aD*15,6)+'°',''],['Duha = Zuhur − t/15'+(k?' + ikhtiyat':''),hms(times[3]),'']]}];
return {times,dek,eot:s.eot,steps,DZ,k,hs,ha,asar}}
/* Kiblat */
function qibla(lat,lon){const d=KA.lon-lon,y=sin(d)*cos(KA.lat),x=cos(lat)*sin(KA.lat)-sin(lat)*cos(KA.lat)*cos(d);
const az=Math.hypot(x,y)<1e-12?NaN:mod(Math.atan2(y,x)/R);
const dist=6371.0088*Math.acos(clamp(sin(lat)*sin(KA.lat)+cos(lat)*cos(KA.lat)*cos(d)));
return {az,dist,d,x,y,
 steps:[['Δλ = λ Ka’bah − λ lokasi',+d.toFixed(6)+'°'],['Q = arctan2( sin Δλ · cos φk , cos φ · sin φk − sin φ · cos φk · cos Δλ )',+az.toFixed(6)+'° dari Utara sejati'],['Jarak = R · arccos(sin φ sin φk + cos φ cos φk cos Δλ), R = 6371,0088 km',+dist.toFixed(2)+' km']]}}
function route(lat,lon,n=120){const q=qibla(lat,lon),a=q.az;if(!Number.isFinite(a))return [];const dd=q.dist/6371.0088/R,pts=[];
for(let j=0;j<=n;j++){const st=dd*j/n,p=asin(sin(lat)*cos(st)+cos(lat)*sin(st)*cos(a));let l=lon+Math.atan2(sin(a)*sin(st)*cos(lat),cos(st)-sin(lat)*sin(p))/R;if(pts.length)l=pts[pts.length-1][1]+mod(l-pts[pts.length-1][1]+180)-180;pts.push([p,l])}return pts}
function sunAz(lat,dek,H){const x=sin(dek)*cos(lat)-cos(dek)*sin(lat)*cos(H),y=-cos(dek)*sin(H);return mod(Math.atan2(y,x)/R)}
function sunAlt(lat,dek,H){return asin(sin(lat)*sin(dek)+cos(lat)*cos(dek)*cos(H))}
/* bayangan tongkat tegak searah / berlawanan kiblat pada hari tertentu (jam daerah) */
function shadowQibla(o){const {date,lat,lon,tz,elev=0}=o,az=qibla(lat,lon).az;if(!Number.isFinite(az))return [];
const r=prayer({date,lat,lon,elev,tz,asar:1,ikh:0}),dek=r.dek,out=[];
const rise=r.times[2]-r.DZ,set=r.times[6]-r.DZ; // jam relatif zuhur
if(!Number.isFinite(rise)||!Number.isFinite(set))return out;
// bayangan menunjuk ke kiblat bila azimut Matahari = az+180 ; menjauhi bila azimut = az
const goal=(H,target)=>((sunAz(lat,dek,H*15)-target+540)%360)-180;
for(const [label,target] of [['Bayangan menuju kiblat',mod(az+180)],['Bayangan membelakangi kiblat',az]]){let prev=goal(rise,target),pt=rise;
 for(let h=rise+1/120;h<=set;h+=1/120){const g=goal(h,target);if(prev*g<=0&&Math.abs(g-prev)<90){let a=pt,b=h;for(let i=0;i<40;i++){const m=(a+b)/2;(goal(a,target)*goal(m,target)<=0)?b=m:a=m}const H=(a+b)/2;if(sunAlt(lat,dek,H*15)>0)out.push([label,r.DZ+H])}prev=g;pt=h}}
return out.sort((a,b)=>a[1]-b[1])}
/* tanggal rashdul kiblat global: Matahari di zenit Ka'bah */
function rashdulKiblat(year){const res=[];for(const [m0,m1] of [[5,5],[7,7]]){let best=null;for(let d=1;d<=31;d++){const s=sun(jd(year,m0,d,12)),dd=Math.abs(s.dek-KA.lat);if(best===null||dd<best.dd)best={d,dd}}
 // cari menit transit Ka'bah (UT) pada hari terdekat dan hari sesudahnya
 for(const d of [best.d]){const s0=sun(jd(year,m0,d,12));let tUT=12-s0.eot-KA.lon/15;const s=sun(jd(year,m0,d,tUT));tUT=12-s.eot-KA.lon/15;res.push({y:year,m:m0,d,ut:tUT,dek:s.dek,dd:Math.abs(s.dek-KA.lat)})}}
return res}
/* Haiah Nurul Anwar */
function haiah(o){const {s,q,dal,lat}=o,p=lat;
const ds=asin(sin(s)*sin(MK)),mt=atan(sin(q)*tan(MK)),ar=asin(sin(dal)*sin(AQK)),am=ar+mt,dq=asin(cos(MK)*sin(am)/cos(mt)),mq=asin(sin(q)*sin(MK)),b2=Math.sign(dq)===Math.sign(mq)?(dq+mq)/2:(Math.abs(dq)+Math.abs(mq))/2;
const half=v=>{const a=-tan(p)*tan(v)+sin(-HORIZ)/(cos(p)*cos(v));return Math.abs(a)>1?NaN:acos(a)};
const ns=half(ds),nq=half(dq),ratio=cos(q)/cos(b2),corr=asin(ratio),quad=(x,a)=>x<180?180-a:mod(a);
const ms=quad(s,asin(cos(s)/cos(ds))),mm=quad(q,corr),gs=mod(ns+ms),gq=mod(nq+mm),arc=mod(gq-gs+180)-180,fd=mod(nq-arc),
h=asin(sin(p)*sin(dq)+cos(p)*cos(dq)*cos(fd)),dur=(arc+h)/30,si=asin(sin(ds)/cos(p)),sim=(dq<0?-1:1)*acos(sin(fd)*cos(dq)/cos(h)),delta=sim-si,bm=mod(q-s+180)-180;
const nur=Math.abs(bm/15)+Math.abs(ar/60);
const f=(n,d=6)=>Number.isFinite(n)?+n.toFixed(d):NaN;
const steps=[
{t:'Data masukan',d:'Tiga sudut kitab (Thul Syams, Thul Qomar, Dalil Khamis) diambil dari efemeris pada saat magrib, atau dari tabel kitab bila mode manual. Lintang tempat φ berasal dari lokasi pengamat.',r:[['Thul Syams (bujur Matahari)',f(s),'°'],['Thul Qomar (bujur Bulan)',f(q),'°'],['Dalil Khamis (argumen lintang)',f(dal),'°'],['Lintang tempat φ',f(p,6),'°'],['Mail a’dham MK',f(MK,6),'°'],['Ardl Qomar kulli',AQK,'°']]},
{t:'Mail & Bu’dul Qomar',d:'Mail (kemiringan) Matahari dan Bulan terhadap ekliptika, ardl Qomar, dan bu’dul Qomar: jarak sudut antara Bulan dan Matahari saat magrib.',r:[['Mail awal Matahari: sin δs = sin Ts · sin MK',f(ds),'°'],['Mail tsani Bulan: tan MQ₂ = sin Tq · tan MK',f(mt),'°'],['Ardl Qomar: sin AQ = sin Dalil Khamis · sin 5°',f(ar),'°'],['Ardl mu’addal AM = AQ + MQ₂',f(am),'°'],['Bu’dul Qomar I: sin BQ₁ = cos MK · sin AM / cos MQ₂',f(dq),'°'],['Mail awal Bulan: sin MQ₁ = sin Tq · sin MK',f(mq),'°'],['Bu’dul Qomar II = (MQ₁ + BQ₁) / 2',f(b2),'°']]},
{t:'Nisfu qausin nahar',d:'Setengah busur siang (nisfu qausin nahar) Matahari dan Bulan: sudut jam dari transit ke terbenam pada lintang tempat.',r:[['Matahari: cos N = −tan φ tan δs + sin(−1°13′)/(cos φ cos δs)',f(ns),'°'],['Bulan: cos N = −tan φ tan BQ₁ + sin(−1°13′)/(cos φ cos BQ₁)',f(nq),'°']]},
{t:'Matholi’ & Ghurub',d:'Matholi’ (titik terbit) dan ghurub (terbenam) Matahari dan Bulan, lalu qausul muksi (busur antara ghurub Bulan dan ghurub Matahari) dan fadlud dair.',r:[['Matholi’ Syams: sin M = cos Ts / cos δs (kuadran)',f(ms),'°'],['Ta’dil Matholi: sin M = cos Tq / cos BQ₂',f(corr),'°'],['Matholi’ Qomar (kuadran)',f(mm),'°'],['Ghurub Syams = Nisfu + Matholi’',f(gs),'°'],['Ghurub Qomar = Nisfu + Matholi’',f(gq),'°'],['Qausul Muksi = Ghurub Qomar − Ghurub Syams',f(arc),'°'],['Fadlud Dair = Nisfu Qomar − Qausul Muksi',f(fd),'°']]},
{t:'Irtifa’ & Simtu',d:'Irtifa’ hilal (tinggi di atas ufuk) saat magrib, lama hilal di atas ufuk, simtu irtifa’ (azimut), posisi hilal terhadap Matahari, dan nurul hilal.',r:[['Irtifa’ hilal: sin h = sin φ sin BQ₁ + cos φ cos BQ₁ cos FD',f(h)+' ('+dms(h,2)+')','°'],['Muktsul hilal = (Qausul Muksi + h) / 2 ÷ 15',f(dur*60,3)+' menit',''],['Si’atul Maghrib Syams: sin S = sin δs / cos φ',f(si),'°'],['Simtu irtifa: cos Si = sin FD · cos BQ₁ / cos h',f(sim),'°'],['Posisi hilal terhadap Matahari = Simtu − Si’atul',f(delta),'°'],['Bu’dul mutlak = Tq − Ts',f(bm),'°'],['Nurul hilal (jari) = |Bu’dul/15| + |AQ|/60',f(nur,3),'']]}];
return {ds,mt,ar,am,dq,mq,b2,ns,nq,gs,gq,qm:arc,fd,h,dur,si,sim,delta,bm,nur,steps}}
/* Efemeris → tiga sudut kitab (astronomy-engine) */
function angles(A,t){const sunLon=A.SunPosition(t).elon;const v=A.GeoMoon(t),e=A.RotateVector(A.Rotation_EQJ_ECT(t),v),sph=A.SphereFromVector(e);
const lon=sph.lon,lat=sph.lat,T=t.tt/36525;
const node=mod(125.04452-1934.136261*T),u0=mod(lon-node),x=clamp(sin(lat)/sin(AQK)),a=asin(x),dal=cos(u0)>=0?mod(a):mod(180-a);
return {s:sunLon,q:lon,dal,beta:lat}}
return {R,mod,sin,cos,tan,asin,acos,atan,hms,dms,jd,sun,prayer,qibla,route,shadowQibla,rashdulKiblat,haiah,angles,sunAz,sunAlt,KA,MK,HORIZ,pad}})();
