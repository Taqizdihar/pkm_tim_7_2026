# Phase 11A · Tutorial Budidaya

Katalog menyediakan jenis terbit dan panduan tertulis dari MySQL. Phase 9F menyediakan panduan penggunaan aplikasi dan riwayatnya sendiri. Phase 11A menambahkan tutorial budidaya dan penyimpanan kemajuan belajar dengan identitas spesies dari katalog.

## Alur anggota

- Dari Beranda, pilih **Tutorial Budidaya** di **Panduan & catatan**. Tombol **Panduan** di dekat pengingat membuka Panduan Aplikasi.
- **Informasi Pet → Pelajari cara budidaya** membuka materi spesies. Semua Pet dari spesies yang sama berbagi tutorial. Anggota tanpa Pet bisa memulai dari daftar.
- Daftar menampilkan kemajuan terbaru yang belum selesai, jenis milik anggota, tanaman yang tersedia, dan panduan tertulis. Pencarian mengenali nama seperti *caisim*, *cabe*, *karper*, dan *tilapia*.
- Tautan `/?screen=tutorial_budidaya&species=sorgum` membuka Sorgum. Parameter `step=sorgum.bibit` membuka langkah tertentu. Pemilihan langkah memperbarui URL saat ini. Tombol Back browser tetap dapat kembali ke halaman sebelum membuka tutorial.
- Semua langkah perlu dibuka sebelum anggota memilih **Selesaikan tutorial**. Pemutaran boleh dijeda, diulang, atau dilewati. **Tambah Pet** membuka formulir terisi jenis dengan konfirmasi kepemilikan biasa. **Tanya Tani** mengisi draf pertanyaan yang bisa diedit sebelum dikirim.

## Cakupan

| Jenis dan metode | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- |
| **Sorgum**, tanam langsung | Siapkan lahan | Tanam benih | Amati bibit | Periksa kelembapan dan kebutuhan hara | Amati batang dan malai | Panen dan tangani biji |
| **Kangkung**, kangkung darat | Siapkan media | Sebar dan tutup benih | Amati tunas | Periksa kelembapan dan siram | Periksa daun dan batang | Potong pucuk |
| **Sawi**, caisim di tanah | Siapkan persemaian | Semai dan pindahkan bibit | Siram sesuai kondisi | Amati pembentukan daun | Periksa hama dan daun | Potong rumpun |
| **Selada**, selada daun di pot tanah | Siapkan media dan persemaian | Pindahkan bibit | Jaga kelembapan | Periksa cahaya dan panas | Amati rumpun | Petik daun luar |
| **Melon**, buah kecil di rambatan | Semai benih | Pindahkan bibit | Pasang rambatan dan ikatan | Amati bunga dan penyerbukan | Topang buah dengan ayunan kain | Periksa kematangan dan panen |
| **Semangka**, sulur di bedengan | Siapkan lahan | Tanam benih atau bibit | Arahkan sulur | Amati bunga dan penyerbukan | Amati buah di tanah dan beri alas | Periksa kematangan dan panen |
| **Cabai**, pot atau polybag | Siapkan persemaian | Pindahkan bibit | Periksa media dan siram bila perlu | Amati bunga | Amati buah | Panen bertahap |

Lele, Nila, Ikan Mas (slug `mas`), dan Ayam Petelur (slug `petelur`) memiliki panduan tertulis. Panduan terbit dari CMS tampil apa adanya dan diprioritaskan di atas panduan tertulis bawaan. Panduan CMS pada spesies tanaman juga dapat dibuka di bawah pemutar. Publikasi jenis dan keaktifan kategori mengikuti katalog.

## Animasi dan aset

`backend/src/content/cultivation.ts` memetakan langkah ke klip, durasi, waktu cuplikan diam, dan ID sumber. Setiap klip berlangsung 5,9 sampai 8,8 detik dan berhenti pada pose terakhir. Ilustrasi pertumbuhan berlabel waktu dipercepat. Pemutar menggunakan `LayeredPetRenderer`, `AnimationController`, rig berinduk, interpolasi keyframe, dan validator manifest produksi. Animasi tutorial bersifat senyap dan memiliki paket adegan sendiri.

Thumb daftar berasal dari gambar katalog yang sudah disetujui. Paket Pet produksi tetap utuh, termasuk Sorgum V1.1, Kangkung V1.1, dan kelima paket tanaman V1.0. Aset tutorial dibuat dengan gambar vektor prosedural yang diraster ke WebP melalui Sharp. Adegan berbagi media tanam, baki semai, gembor, air, alat panen, dan keranjang. Daun, benih, malai, bunga, dan buah memiliki bentuk per spesies. Induk transformasi menjaga bola akar mengikuti bibit dan aliran air mengikuti mulut gembor.

Jalankan generator dari akar repositori setelah memasang dependensi frontend serta backend.

```powershell
npx tsx scripts/generate-cultivation-scenes.ts
npx tsx scripts/generate-cultivation-scenes.ts --review
```

Opsi `--review` juga membuat lembar tinjauan di `.artifacts/phase-11a/frames/`. Kolom berturut-turut mewakili 0%, 25%, 50%, 75%, dan 100% durasi. Baris mengikuti urutan langkah. Cuplikan diam langkah dirender dari rig dan klip yang sama. Jika paket gagal dimuat, pemain beralih ke cuplikan diam, lalu ke thumbnail spesies bila cuplikan ikut gagal. Petunjuk tetap tersedia.

## CMS

Buka **Panduan Budidaya → Tutorial animasi** di `/admin/guides/tutorials`. Admin memilih jenis dan langkah, menjeda atau mengulang klip, memeriksa versi, melihat status aset, dan membaca rujukan. Tombol lebar ponsel membatasi pratinjau ke 390 px. Pratinjau menggunakan komponen yang sama dengan anggota dan hanya memerlukan sesi admin yang sudah ada. Tab **Panduan tertulis** tetap memakai CRUD CMS dan audit yang ada.

## API dan data

`GET/PATCH /api/v1/member/cultivation-tutorial/progress` memakai sesi anggota, proteksi CSRF yang sama dengan mutasi anggota, dan respons privat `no-store`. Badan PATCH memuat `tutorialId`, `contentVersion`, `stepId`, `operation` (`visit`, `complete`, `restart`), dan `expectedUpdatedAt`.

Server memvalidasi versi, langkah, urutan penyelesaian, dan jenis terbit. Mutasi mengikuti transaksi dengan kunci akun dan memperbarui `user_preferences.preferences_json.cultivationTutorialProgress` lewat `JSON_SET`. Stempel waktu berfungsi sebagai penanda revisi. Perubahan dari tab lain memicu pembacaan ulang supaya sesi lama tidak menimpa kemajuan. Ketika versi berubah, server mempertahankan langkah yang ID-nya masih valid dan meminta penyelesaian untuk versi baru.

**SQL Phase 11A tidak diperlukan.** Sesi dan skema preferensi anggota yang sudah ada tetap menjadi prasyarat. Namespace `guidedTutorial`, preferensi cuaca, dan data perawatan tetap terpisah. Pemutaran adegan dan penyelesaian tutorial tidak menulis Pet, perawatan, jadwal, poin, notifikasi, atau percakapan.

## Sumber dan tinjauan

Rujukan yang ditinjau mencakup budidaya sorgum, kangkung darat, pekarangan, caisim, dan cabai dari Kementerian Pertanian serta BRMP. Rujukan University of Minnesota Extension mencakup selada di tanah, melon dan semangka, rambatan, penyerbukan, dan kematangan. Panduan ikan memakai KKP dan FAO. Panduan ayam memakai rujukan Kementerian Pertanian. Judul, pranala, dan keterkaitan langkah tersimpan di `cultivationSources` dan tampil di **Sumber panduan**.

- Sorgum, kangkung, sawi, dan cabai. [Teknologi Budi Daya Sorgum](https://repository.pertanian.go.id/server/api/core/bitstreams/98345eb6-1dde-4dda-9732-2d4f355c2e71/content), [SOP Kangkung Darat](https://repository.pertanian.go.id/bitstream/handle/123456789/14304/Standar%20Operasional%20Prosedur%20%28SOP%29%20Budidaya%20Kangkung%20Darat.pdf), [Caisin di pekarangan](https://pustaka.bppsdmp.pertanian.go.id/info-literasi/informasi-literasi-optimasi-lahan-pekarangan-solusi-pangan-bergizi-tambahan-penghasilan), [BRMP Budidaya Cabai](https://jateng.brmp.pertanian.go.id/storage/assets/uploads/file/YofDApy2NEN2Z2ahp3ldva6VR0Q3kW0AmznoDplX.pdf)
- Selada dan tanaman buah. [Selada](https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-lettuce-endive-and-radicchio), [Melon dan semangka](https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-melons-in-the-home-garden), [Cara panen](https://extension.umn.edu/agriculture/specialty-crops/commercial-fruit-production/harvesting-and-storing-melons-squash-and-pumpkins)
- Panduan tertulis. [Nila dan Lele](https://kkp.go.id/unit-kerja/djpb/publikasi/materi/panduan-budi-daya-ikan-nilalele-di-bak-bulat-bioflok6982e9ada5a67.html), [Ikan Mas](https://www.fao.org/fishery/docs/CDrom/aquaculture/I1129m/file/en/en_commoncarp.htm), [Ayam Petelur](https://pustaka.bppsdmp.pertanian.go.id/info-literasi/info-literasi-rahasia-sukses-beternak-ayam-petelur/)

Isi merupakan ringkasan editorial bersumber. Adegan menggambarkan proses, dan ukuran serta laju pertumbuhan adalah ilustrasi. Materi masih menunggu tinjauan penyuluh dan KWT, terutama kecocokan varietas dan metode di pekarangan setempat. Dokumen TXT Knowledge Base Phase 10F yang diaudit tidak ditemukan di repositori yang diperiksa.

## Pemakaian untuk pengetahuan lokal

Paket kanonis dapat diimpor dari backend. Gunakan ID dokumen seperti `budidaya.sorgum` atau `panduan.lele`, ID langkah atau bagian seperti `sorgum.bibit`, versi, metode, dan ID sumber untuk membangun indeks lokal. Gabungkan dokumen Phase 10F hanya setelah versi dan izin pakainya dikonfirmasi. Simpan asal dokumen dan tingkat tinjauan bersama setiap cuplikan. Fase berikutnya dapat memilih cuplikan relevan untuk dikirim ke Gemini ketika Aiones tidak tersedia. `GROW_GUIDES` lama tetap menjadi sumber fallback yang dipakai saat ini.

## Verifikasi dan ukuran

Produksi memuat materi edukasi dan pemutar saat diperlukan. Daftar memuat thumbnail statis. Pemutar meminta satu manifest dan tekstur untuk adegan yang sedang dibuka, membatalkan permintaan saat berpindah, dan membatasi cache paket di memori ke delapan. Worker PWA tidak memasukkan paket adegan ke precache. Kemajuan akun memerlukan koneksi ke backend.

Paket adegan berukuran **736.955 byte** di disk, terdiri dari 42 manifest (71.111 byte), 42 cuplikan diam (315.974 byte), dan 115 tekstur (349.870 byte). Build produksi menghasilkan sekitar 15,3 kB gzip untuk modul anggota, isi, pemutar, dan CSS yang dimuat ketika diperlukan. Pada pratinjau build produksi lokal di Edge dengan lebar 390 px, adegan pertama Sorgum siap dalam **325 ms** setelah klik dan meminta **27.587 byte** badan respons. Saat pengembangan, dua pengukuran padanannya mencatat 365–507 ms dan 29.168 byte. Daftar meminta nol aset adegan.

Pengujian mencakup integritas 42 manifest, lima sampel fase per klip, sambungan bola akar dan aliran air, sesi dan persaingan pembaruan MySQL 8.0.30, serta pemutaran di browser. Uji browser memakai katalog dan sesi simulasi dengan penyedia eksternal tidak aktif. Lebar 320, 360, 390, 430, 768, 1024, dan 1440 px digunakan untuk memeriksa ukuran kontrol, overflow, dan akses keyboard.

Lint TypeScript dan build frontend serta backend lulus. Suite unit frontend mencatat 138 lulus. Suite backend mencatat 144 lulus dan 9 dilewati karena konfigurasi pengujian opsional. Uji MySQL terisolasi Phase 11A dan Phase 9F lulus. Suite browser pengembangan mencatat 111 lulus dan 8 uji Phase 9G yang memerlukan build produksi dilewati. Pada pratinjau build produksi, seluruh 17 uji fitur dan PWA lulus, termasuk kedelapan uji Phase 9G tersebut.

## Daftar tangkapan layar untuk panduan hosted

1. Daftar Tutorial Budidaya dengan pencarian dan kemajuan.
2. Pembuka satu tutorial tanaman.
3. Benih terlihat sesaat sebelum ditutup.
4. Penyiraman dengan gembor dan aliran sampai media.
5. Pertumbuhan yang berlabel ilustrasi.
6. Alat panen dan hasil masuk keranjang.
7. Layar selesai dengan tindakan berikutnya.

Untuk validasi lapangan, mintalah anggota membuka tutorial dari akun tanpa Pet, menyelesaikan satu tutorial di ponsel, lalu masuk kembali. Periksa pilihan varietas, kecocokan bahasa panen, dan perbedaan rambatan melon dengan sulur semangka bersama penyuluh. Gunakan tangkapan layar dari aplikasi hosted saat menyusun materi presentasi akhir.
