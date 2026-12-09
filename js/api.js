/* Adapter API. Semua respons dinormalisasi ke bentuk internal aplikasi
   sehingga UI tidak bergantung pada bentuk JSON sumber tertentu.

   Sumber:
   - Al-Qur'an utama  : EQuran.id API v2  https://equran.id/api/v2
   - Tafsir           : EQuran.id API v2  /tafsir/{nomor}
   - Doa & dzikir     : EQuran.id          https://equran.id/api/doa
   - Ayat acak        : Al Quran Cloud     https://api.alquran.cloud/v1
   - Cadangan Qur'an  : quran-api-id       https://quran-api-id.vercel.app (URL dapat diubah di QFB_BASE)
*/

export const EQ_BASE = 'https://equran.id/api/v2';
export const EQ_DOA = 'https://equran.id/api/doa';
export const AQC_BASE = 'https://api.alquran.cloud/v1';
export const QFB_BASE = 'https://quran-api-id.vercel.app';

export const QARI = [
  { id: '01', name: 'Abdullah Al-Juhany' },
  { id: '02', name: 'Abdul Muhsin Al-Qasim' },
  { id: '03', name: 'Abdurrahman As-Sudais' },
  { id: '04', name: 'Ibrahim Al-Dossari' },
  { id: '05', name: 'Misyari Rasyid Al-Afasy' },
  { id: '06', name: 'Yasser Al-Dosari' }
];

export class ApiError extends Error {
  constructor(kind, message) { super(message); this.kind = kind; }
}

async function getJson(url, { ms = 9000, method = 'GET' } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  let res;
  try {
    res = await fetch(url, { signal: ctl.signal, method, headers: { Accept: 'application/json' } });
  } catch (e) {
    if (e.name === 'AbortError') throw new ApiError('timeout', 'Permintaan terlalu lama. Periksa koneksi internet.');
    throw new ApiError('network', 'Tidak dapat terhubung ke layanan. Periksa koneksi internet.');
  } finally { clearTimeout(timer); }
  if (!res.ok) throw new ApiError('http', `Layanan merespons ${res.status}.`);
  try { return await res.json(); }
  catch { throw new ApiError('shape', 'Format respons tidak dikenali.'); }
}

/* ---------- Lokasi ---------- */

/* Nominatim: accept-language=id agar nama daerah dan alamat berbahasa Indonesia. */
export async function geoSearch(q) {
  const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&accept-language=id&q=' + encodeURIComponent(q);
  const r = await getJson(url);
  if (!Array.isArray(r)) throw new ApiError('shape', 'Pencarian tidak menghasilkan data.');
  return r.map(x => ({ lat: +x.lat, lon: +x.lon, name: x.display_name, address: x.address || {} }));
}

export async function geoReverse(lat, lon) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1&accept-language=id&lat=${lat}&lon=${lon}`;
  const r = await getJson(url);
  return { name: r.display_name || '', address: r.address || {} };
}

export async function elevation(lat, lon) {
  const r = await getJson(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`);
  const e = r?.elevation?.[0];
  if (!Number.isFinite(e)) throw new ApiError('shape', 'Elevasi tidak tersedia.');
  return e;
}

/* timeapi.io → IANA. Bila gagal, pemanggil memakai cadangan lokal. */
export async function timeZoneOf(lat, lon) {
  const r = await getJson(`https://timeapi.io/api/TimeZone/coordinate?latitude=${lat}&longitude=${lon}`);
  if (!r?.timeZone) throw new ApiError('shape', 'Zona waktu tidak tersedia.');
  return r.timeZone;
}

/* Cadangan zona waktu Indonesia dari nama provinsi (Indonesia & Inggris).
   Mengembalikan { iana, tz } atau null bila tidak yakin. */
const ZONE_RULES = [
  { re: /papua|maluku|irian|jayapura|papua barat|west papua|maluku utara|north maluku/i, iana: 'Asia/Jayapura', tz: 9, label: 'WIT' },
  { re: /nusa tenggara timur|east nusa tenggara|ntt|nusa tenggara barat|west nusa tenggara|ntb|bali|sulawesi|kalimantan (tengah|selatan|timur|utara)|central kalimantan|south kalimantan|east kalimantan|north kalimantan|central sulawesi|south sulawesi|southeast sulawesi|north sulawesi|gorontalo|sulawesi barat|west sulawesi/i, iana: 'Asia/Makassar', tz: 8, label: 'WITA' },
  { re: /jawa timur|east java|jawa tengah|central java|jawa barat|west java|yogyakarta|di yogyakarta|dki jakarta|jakarta|banten|lampung|sumatera|sumatra|riau|jambi|bengkulu|bangka|belitung|kepulauan riau|riau islands|aceh|sumatera utara|north sumatra|sumatera barat|west sumatra|sumatera selatan|south sumatra/i, iana: 'Asia/Jakarta', tz: 7, label: 'WIB' }
];
export function zoneFromAdminArea(stateName = '', countryCode = '') {
  if (countryCode && countryCode.toLowerCase() !== 'id') return null;
  const rule = ZONE_RULES.find(r => r.re.test(stateName));
  return rule ? { iana: rule.iana, tz: rule.tz, label: rule.label } : null;
}
/* Cadangan dari bujur saja (estimasi kasar, hanya untuk Indonesia). */
export function zoneFromLongitude(lon) {
  if (lon >= 130) return { iana: 'Asia/Jayapura', tz: 9, label: 'WIT' };
  if (lon >= 115) return { iana: 'Asia/Makassar', tz: 8, label: 'WITA' };
  return { iana: 'Asia/Jakarta', tz: 7, label: 'WIB' };
}

/* ---------- Al-Qur'an ---------- */

function unwrap(r) { return r && typeof r === 'object' && 'data' in r ? r.data : r; }

function normSurah(s) {
  return {
    nomor: Number(s.nomor ?? s.number ?? s.id),
    nama: s.nama ?? s.name?.short ?? s.name ?? '',
    namaLatin: s.namaLatin ?? s.name?.transliteration?.id ?? s.name?.transliteration?.en ?? s.englishName ?? '',
    arti: s.arti ?? s.name?.translation?.id ?? s.englishNameTranslation ?? '',
    jumlahAyat: Number(s.jumlahAyat ?? s.numberOfVerses ?? s.totalVerses ?? 0),
    tempatTurun: s.tempatTurun ?? s.revelation?.id ?? s.revelationPlace ?? '',
    audioFull: s.audioFull ?? {}
  };
}

function normAyat(a) {
  return {
    nomorAyat: Number(a.nomorAyat ?? a.number?.inSurah ?? a.nomor),
    teksArab: a.teksArab ?? a.text?.arab ?? a.arab ?? '',
    teksLatin: a.teksLatin ?? a.text?.transliteration?.en ?? a.latin ?? '',
    teksIndonesia: a.teksIndonesia ?? a.translation?.id ?? a.idn ?? '',
    audio: (a.audio && typeof a.audio === 'object') ? a.audio : {}
  };
}

/* Daftar 114 surah. Utama: EQuran.id. Cadangan: quran-api-id. */
export async function fetchSurahList() {
  try {
    const r = await getJson(EQ_BASE + '/surat');
    const list = unwrap(r);
    if (!Array.isArray(list) || list.length !== 114) throw new ApiError('shape', 'Daftar surah tidak lengkap.');
    return { source: 'equran', surahs: list.map(normSurah) };
  } catch (primary) {
    try {
      const list = unwrap(await getJson(QFB_BASE + '/surahs'));
      if (!Array.isArray(list) || list.length < 114) throw new ApiError('shape', 'Cadangan tidak lengkap.');
      return { source: 'quran-api-id', surahs: list.map(normSurah) };
    } catch {
      throw primary;
    }
  }
}

/* Detail satu surah beserta ayat dan audio. */
export async function fetchSurah(n) {
  try {
    const d = unwrap(await getJson(`${EQ_BASE}/surat/${n}`));
    if (!d?.ayat?.length) throw new ApiError('shape', 'Ayat tidak ditemukan.');
    return { ...normSurah(d), ayat: d.ayat.map(normAyat), source: 'equran' };
  } catch (primary) {
    try {
      const s = unwrap(await getJson(`${QFB_BASE}/surahs/${n}`));
      const a = unwrap(await getJson(`${QFB_BASE}/surahs/${n}/ayahs`));
      const list = Array.isArray(a) ? a : (a?.ayahs ?? []);
      if (!list.length) throw new ApiError('shape', 'Ayat cadangan kosong.');
      return { ...normSurah(s), ayat: list.map(normAyat), source: 'quran-api-id' };
    } catch {
      throw primary;
    }
  }
}

/* Tafsir Kemenag per ayat. Mengembalikan Map nomorAyat → teks. */
export async function fetchTafsir(n) {
  const d = unwrap(await getJson(`${EQ_BASE}/tafsir/${n}`));
  const list = Array.isArray(d) ? d : (d?.tafsir ?? d?.ayat ?? d?.items ?? []);
  const map = new Map();
  if (Array.isArray(list)) {
    for (const t of list) {
      const no = Number(t.nomorAyat ?? t.ayat ?? t.nomor);
      const txt = t.teks ?? t.teksTafsir ?? t.tafsir ?? t.text ?? '';
      if (Number.isFinite(no) && txt) map.set(no, String(txt));
    }
  }
  if (!map.size) throw new ApiError('shape', 'Tafsir belum tersedia untuk surat ini.');
  return map;
}

/* Ayat acak dengan teks Arab Utsmani dan terjemahan Indonesia. */
export async function fetchRandomAyah() {
  const r = await getJson(`${AQC_BASE}/ayah/random/editions/quran-uthmani,id.indonesian`);
  const arr = Array.isArray(r?.data) ? r.data : [r?.data].filter(Boolean);
  const ar = arr.find(e => e.edition?.identifier === 'quran-uthmani') ?? arr[0];
  const id = arr.find(e => e.edition?.identifier === 'id.indonesian') ?? arr[1];
  if (!ar) throw new ApiError('shape', 'Ayat acak tidak tersedia.');
  return {
    arab: ar.text,
    terjemahan: id?.text ?? '',
    surah: ar.surah?.number, namaSurah: ar.surah?.englishName ?? '',
    namaLatin: ar.surah?.englishName ?? '',
    ayat: ar.numberInSurah, juz: ar.juz, halaman: ar.page
  };
}

/* ---------- Doa & Dzikir ---------- */

export function normDoa(d, i = 0) {
  const tagRaw = d.tag ?? d.tags ?? [];
  return {
    id: String(d.id ?? d.doaId ?? d.nomor ?? `fb-${i}`),
    judul: d.judul ?? d.nama ?? d.title ?? 'Doa',
    arab: d.arab ?? d.ar ?? d.teksArab ?? '',
    latin: d.latin ?? d.tr ?? d.teksLatin ?? '',
    arti: d.arti ?? d.idn ?? d.teksIndonesia ?? '',
    ref: d.riwayat ?? d.sumber ?? d.referensi ?? d.source ?? '',
    grup: d.grup ?? d.group ?? d.kategori ?? 'Lainnya',
    tag: Array.isArray(tagRaw) ? tagRaw.map(String) : String(tagRaw).split(',').map(s => s.trim()).filter(Boolean)
  };
}

export async function fetchDoaAll() {
  const r = await getJson(EQ_DOA);
  const list = Array.isArray(r) ? r : (r?.data ?? r?.doa ?? []);
  if (!Array.isArray(list) || !list.length) throw new ApiError('shape', 'Daftar doa kosong.');
  return list.map((d, i) => normDoa(d, i));
}

