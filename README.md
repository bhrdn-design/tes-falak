# Rumah Falak

Ekstrak seluruh berkas. Buka index.html untuk membaca kalender, mushaf dan doa. Untuk izin lokasi, pemasangan PWA, dan notifikasi Android, sajikan folder ini melalui HTTPS. Semua aset inti, termasuk rekaman azan dan 114 surah, tersedia dalam paket.

Pada Kalender, tombol Hari ini mengikuti lokasi dan berganti tanggal lunar saat matahari terbenam. Tanggal yang dipilih manual bertahan saat pengguna menelusuri kalender. Atur lokasi lewat Dashboard. Kriteria pada Hisab Hilal digunakan juga oleh kalender lokal dan imsakiyah. Tabel Kemenag/BMKG dan hisab urfi tersedia sebagai pembanding. Perhitungan lokal menggunakan ufuk ideal.

Pada tanggal 29, bulan digenapkan menjadi 30 hari jika kriteria pilihan belum terpenuhi. MABIMS memakai tinggi pusat Bulan toposentrik dan elongasi geosentrik. Opsi irtifa Nurul Anwar memakai tinggi hasil rumus kitab dengan data posisi modern dan syarat sesudah ijtimak. Ijtimak berasal dari Astronomy Engine. Mode lokal merupakan estimasi lokasi. Penetapan ibadah resmi mengikuti otoritas setempat.

Pada Waktu Salat, aktifkan pengingat dan tekan Tes. Biarkan aplikasi terbuka. Pengiriman tepat waktu bergantung pada tab yang tetap berjalan, izin suara, izin notifikasi dan pengaturan hemat daya perangkat. Pengingat tidak dijadwalkan oleh server saat browser ditutup.

## Sumber
- Nurul Anwar — https://eprints.walisongo.ac.id/id/eprint/12382/
- Irsyad al-Murid untuk awal waktu salat — https://digilib.uinsa.ac.id/id/eprint/54334/
- Mushaf Utsmani dan terjemahan Indonesia bersumber dari QuranEnc melalui quran-json (Risan Bagja Pradana, CC BY-SA 4.0). Data asli dan lisensi ada dalam assets.
- Rekaman azan — Beautiful adhan, Wikimedia Commons, CC0. Dikonversi dari Ogg ke MP3. https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg
- EQuran.id untuk audio, tafsir, dan koleksi doa tambahan. Quran-api-id sebagai cadangan, Al Quran Cloud untuk ayat acak.
- Kode modul ada di js. Bangun ulang app.js setelah mengubah modul dengan esbuild js/ui.js --bundle --format=iife --outfile=app.js.
