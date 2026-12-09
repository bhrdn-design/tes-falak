import data from '../assets/quran-id.json';
export const list = data.map(s=>({nomor:s.id,nama:s.name,namaLatin:s.transliteration,arti:s.translation,
  jumlahAyat:s.total_verses,tempatTurun:s.type==='meccan'?'Makkiyah':'Madaniyah'}));
export function reading(n){
 const s=data[n-1];
 return {...list[n-1],source:'mushaf',ayat:s.verses.map(v=>({nomorAyat:v.id,teksArab:v.text,teksIndonesia:v.translation,teksLatin:'',audio:{}}))};
}
