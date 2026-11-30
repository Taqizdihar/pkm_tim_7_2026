# Animasi Nila V1.0

Nila adalah paket Layered 2D kedua untuk habitat kolam. Katalog memakai slug `nila`, kategori `ikan`, dan tipe frontend `koki`. Nila aktif dengan kepemilikan terkonfirmasi memakai paket `1.0.0` saat ilustrasi normal katalog cocok dengan `/assets/generated/nila.webp`. Satu Nila mewakili satu Pet, dengan jumlah `ekor` yang tercatat untuk kelompok.

## Ilustrasi dan koordinat

Kedua berkas sumber menampilkan profil kiri dengan badan dalam, mata alami, pola sisik keperakan, sirip punggung panjang, dan ekor lebar. Ekstraktor meresampel PNG ke 512 × 256 agar tekstur dan penanda memiliki sistem koordinat yang sama dengan WebP katalog. Posisi bertambah ke kanan dan ke bawah. Alfa di bawah 5 dibuang sesudah resampling, menghasilkan batas `[19, 5, 499, 251]`. Batas memakai tepi kanan dan bawah eksklusif.

| Sumber RGBA | Dimensi | Byte | Batas alfa > 0 | Batas alfa ≥ 5 | SHA-256 |
| --- | ---: | ---: | --- | --- | --- |
| `nila.png` | 1774 × 887 | 2.282.765 | `[0, 0, 1750, 887]` | `[65, 18, 1730, 871]` | `356c0130ddfb63eff5abbdb0b697d6f7b2cd0c2162269c44002d25a92daab107` |
| `nila.webp` | 512 × 256 | 34.988 | `[19, 0, 499, 252]` | `[19, 5, 499, 252]` | `66f57abfe79a60e8622e55a7f9fe91e92e8597786c803f2e7e294fbeb3d9a886` |

| Lapisan atau penanda | Koordinat | Induk |
| --- | --- | --- |
| Akar renang dan orientasi | `[259, 126]` | Adegan, lalu akar renang |
| Badan, termasuk dorsal dan anal | `[118, 137]` | Orientasi |
| Enam penanda deformasi | `[118, 137]`, `[149, 163]`, `[177, 144]`, `[245, 139]`, `[331, 138]`, `[394, 134]` | Orientasi |
| Kepala | `[122, 136]` | Orientasi |
| Pusat mata dan kontak mulut | `[77, 127]` dan `[23, 149]` | Kepala |
| Penutup insang | `[126, 103]` | Kepala |
| Rahang bawah dan rongga mulut | `[51, 156]` | Kepala |
| Sirip dada dekat | `[149, 163]` | Penanda bahu |
| Sirip perut dekat | `[154, 205]` | Penanda bahu |
| Pangkal dan ujung sirip ekor | `[394, 134]` dan `[497, 119]` | Pangkal mengikuti penanda pedunkel |

Paket mempunyai delapan tekstur anatomi dan tiga varian rongga mulut. Mata, sirip sisi dekat, pola jari sirip, dan warna berasal dari gambar yang sama. Sirip sisi jauh tetap tertutup sesuai sudut pandang sumber. Masker mengikuti kontur anatomi. Kulit yang tersingkap saat sirip dada, sirip perut, dan penutup insang bergerak memakai tekstur sekitarnya. Bagian bawah pipi dan rongga mulut mendapat rekonstruksi setempat agar gerakan rahang tetap menyatu. Dorsal dan anal berada dalam tekstur badan yang sama agar pangkal sirip mengikuti lengkung badan. Rincian batas setiap tekstur disimpan dalam `scripts/nila-v1-layers.json`.

Pose netral dari tekstur WebP terdekode memiliki irisan siluet terhadap gabungannya sebesar 99,9945% pada ambang alfa 5 dan 99,9470% pada ambang 128. Selisih mutlak rata-rata warna sebesar 1,6232 dari 255 per kanal RGB setelah kedua gambar ditempatkan pada latar hijau kebiruan yang sama.

## Renang dan urutan perilaku

Kanvas 704 × 400 memberi ruang untuk renang vertikal. Pose netral menempatkan sumber pada `[93, 72]` di kanvas. Renderer SVG dan pengontrol segmen berasal dari paket Lele. Strip badan membagi perpindahan antartepi dari enam penanda yang sama dengan sirip dan ekor. Pada `idle`, amplitudo vertikal dari bahu ke pedunkel adalah 0,45, 1,35, 2,8, 5,8, dan 8,7 px. Ekor berputar dengan amplitudo 16,5°. Fase bergerak dari −10° di bahu hingga −158° di ekor. Kepala menjaga bentuk dan bergerak dengan putaran kecil pada manuver. Sirip dada dan perut bergerak dengan fase berbeda, penutup insang berayun ringan, dan bukaan mulut memakai varian tekstur serta putaran rahang.

| Kondisi | Urutan |
| --- | --- |
| Normal | `idle` bergantian dengan `swim-up`, `mouth-gulp`, `swim-down`, `turn-around`, `hover-fin`, `swim-burst`, `fin-flutter`, `glide`, dan `surface-approach` |
| Perlu dirawat | `needs-care` bergantian dengan `needs-care-hover` dan `needs-care-swim` |
| Istirahat | `rest` dengan sedikit perpindahan, gerak insang dan penyesuaian sirip |

Segmen otomatis berlangsung lima detik waktu aktif termasuk transisi. Kesembilan variasi normal berulang setiap 90 detik. Kedua variasi perlu dirawat berulang setiap 20 detik dengan perpindahan lebih pendek dan kayuhan lebih tenang. Keadaan mengikuti indikator aplikasi. Waktu gerak berhenti jika adegan berada di luar layar atau tab tersembunyi. Preferensi pengurangan gerak memakai pose netral.

Lintasan akar renang mengikuti kurva halus yang mengatur posisi dan sudut tubuh. Saat berenang di tempat, badan hampir menetap dan sirip dada bekerja lebih cepat. Saat meluncur, amplitudo kayuhan berkurang setelah dorongan awal, dengan stabilisasi sirip dan aktivitas insang yang berlanjut. Saat berbalik, seluruh ikan memendek secara horizontal sebelum orientasi beralih melalui `flipX`, lalu pulih ke lebar penuh. Arah kembali berubah sebelum segmen selesai. Gerakan ini mengandalkan proyeksi dari gambar dua dimensi, sehingga pencahayaan dan sisi yang terlihat ikut tercermin.

## Respons perawatan

| Pemicu | Klip dan respons |
| --- | --- |
| `beri_makan` | `feed`, 3,65 detik. Pembangun menyelaraskan posisi mulut dengan pelet tetap di `[66, 201]` pada 1.330 ms dan `[56, 165]` pada 2.260 ms. Cue `lele-feed-bite` bertepatan dengan pelet menghilang. |
| `ganti_air` | `water-change`, 3,81 detik. Aliran melintas dan gelembung naik saat Nila menyesuaikan arah dan sirip. Cue `lele-water-flow` diikuti `lele-water-settle`. |
| `bersihkan_kolam` | `clean`, 3,12 detik. Sapuan dekat dasar muncul saat Nila menanjak, dengan cue `lele-clean`. |
| **Elus** | `petting`, 1,95 detik. Nila mendekat dengan sirip dada aktif dan cue `lele-pet`. Respons dekoratif ini berjalan lokal tanpa pencatatan. |

Audio memakai cue air dan konteks Web Audio yang sudah dipakai Lele. Gerak otomatis senyap. Pengaturan suara, pembatalan saat berganti adegan, dan pembatasan isyarat Rawat Bersama mengikuti alur bersama. Respons perawatan hanya diputar setelah konfirmasi backend bagi ID Pet yang terkena tindakan, lalu kembali ke kondisi persisten terbaru. Grafik pelet, aliran dan pembersihan menggambarkan umpan balik aplikasi.

## Integrasi dan pembuatan ulang

Beranda, detail, dialog Rawat, umpan balik Rawat Bersama, dan penyelesaian Jadwal memakai `PetVisual` bersama. Daftar Pet, pemilih Pet, dan pratinjau formulir memakai gambar statis. Penggantian gambar katalog yang inkompatibel menampilkan gambar katalog tersebut secara statis. Paket yang gagal divalidasi atau dimuat memakai WebP cadangan. Produksi memuat dan mendekode paket hanya ketika Pet yang layak tampil.

`/admin/pet-animation-preview?species=nila` membuka simulasi produksi anggota dan inspeksi 18 klip. Inspeksi memakai penanda mulut dan ujung ekor dari data ekstraksi, titik putar sirip dari manifest, serta penanda badan, lintasan renang, batas kanvas, dan target pakan dari rig aktif. Profil Lele menyimpan ukurannya sendiri. Panel **Visual dan Animasi** di editor katalog memakai pemeriksaan kompatibilitas yang sama.

Jalankan dari root dengan Python dan Pillow serta dependensi Node yang terpasang.

```sh
python scripts/extract-nila-v1.py
node scripts/build-nila-v1.mjs
```

Skrip ekstraksi membuat WebP beralfa, data geometri, dan materi tinjauan anatomi. Skrip pembangunan menyusun koreografi, memakai kembali tekstur properti air, menghitung kontak pakan dengan rig, dan memvalidasi manifest produksi. Renderer, pengontrol, format manifest, dan properti air juga dapat dipakai untuk Ikan Mas setelah anatomi dan geraknya diukur dari gambar spesies tersebut.

## Pemeriksaan dan batasan

Direktori produksi berisi 17 berkas dengan total 213.703 byte, termasuk pratinjau. Runtime memerlukan 205.915 byte mentah termasuk gambar cadangan katalog 34.988 byte. Manifest berukuran 93.894 byte mentah atau sekitar 16.561 byte setelah gzip. Pembuatan ulang menghasilkan kembali 17 berkas paket beserta metadata geometri.

Pengujian 19.330 pose mencakup sampel setiap 10 ms, keyframe, dan peralihan antarsegmen dalam urutan normal dan perlu dirawat. Batas luar konservatif tekstur dan properti tampak berada pada x 42,58–641,06 dan y 17,87–383,05 di kanvas 704 × 400. Kedua pelet menetap di posisinya, dan jarak pusat pelet ke mulut pada kedua waktu cue kurang dari 0,000001 px logis.

Rekaman Beranda di Edge Windows menggunakan viewport 390 × 844 dengan area SVG 344 × 230 px. Semua variasi normal dan perlu dirawat terlihat dalam rekaman. Segmen penuh yang diukur berkisar 4,999–5,016 detik. Pada 91,8 detik pengamatan normal, median interval frame 16,7 ms dan persentil ke-95 sebesar 17,0 ms. Pada 21,5 detik pengamatan perlu dirawat, angkanya 16,7 ms dan 17,1 ms. Keduanya direkam pada desktop saat menjalankan pekerjaan pengujian lain. Pengamatan video dimulai sebelum adegan dimuat dan penghitung interval dimulai saat SVG sudah tersedia.

Uji Nila di Edge mencakup delapan ukuran dari 320 × 568 hingga 1440 × 900. Sampel dengan waktu yang dikendalikan mencocokkan matriks lapisan, deformasi strip, opasitas, dan tekstur antara simulasi admin, Beranda, dan detail. Sampel `feed` juga cocok dengan dialog Rawat, dan pengujian Web Audio menangkap cue gigitan pertama pada kontak 1.330 ms di kedua tampilan. Katalog, gambar cadangan, jeda, pengurangan gerak, dan alur perawatan diuji dengan respons API tiruan.

`npm run lint`, `npm test` dengan 62 uji, dan `npm run build` lulus pada salinan commit. Sebanyak 100 uji browser lulus pada build rilis, termasuk 16 skenario Nila, regresi Ayam Petelur dan Lele, formulir Pet, serta alur Multi-Pet. Pemeriksaan objek Git mengonfirmasi aset Ayam Petelur dan Lele, renderer, pengontrol, dan audio bersama cocok dengan baseline.

Artefak setempat ada di `.artifacts/pet-animation/nila-v1/`. `neutral-comparison.png`, `pivot-map.png`, `alpha-mask-contact-sheet.png`, dan `exploded-layers.png` menunjukkan ekstraksi. `production-normal-390x844.webm`, `production-sick-390x844.webm`, dan `production-turn-slow.webm` menunjukkan pemutaran Beranda. `motion-inspection/` berisi sampel belokan dan kontak pakan di admin. `parity/` memuat perbandingan pose dan audio. Angka performa dan ukuran berkas tercatat di `production-*-timing.json`, `asset-size-report.json`, dan `rig-bounds-and-asset-sizes.json`.

Emulasi desktop memverifikasi ukuran dan perilaku runtime. Kelancaran, interaksi sentuh, dan bunyi pada speaker telepon fisik masih memerlukan pengujian perangkat.
