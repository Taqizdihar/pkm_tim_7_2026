# Animasi Ikan Mas V1.0

Ikan Mas memakai slug katalog `mas`, kategori `ikan`, habitat `kolam`, dan tipe frontend `koki`. Paket Layered 2D `1.0.0` dipilih bila Pet aktif, kepemilikannya sudah dikonfirmasi, dan gambar normal katalog cocok dengan `/assets/generated/ikan-mas.webp`. Ikan Mas, Nila, dan Lele mempunyai paket berversi tersendiri untuk ketiga spesies ikan yang tersedia saat ini.

## Ilustrasi dan anatomi

Ilustrasi sumber menampilkan profil kiri dengan sisik keemasan, sirip jingga keemasan, dua sungut pendek, dan ekor bercagak. Sorotan pada sisik dan punggung memberi kesan cahaya dari atas. Sisi jauh badan dan bagian di balik sirip tertutup. Tekstur PNG diresampel ke ruang 512 × 256 agar penanda berbagi koordinat dengan gambar katalog. Penghapusan alfa di bawah 5 membersihkan jejak piksel di luar siluet dan menghasilkan batas `[13, 12, 505, 242]`. Koordinat bertambah ke kanan dan ke bawah, dengan tepi kanan dan bawah eksklusif.

| Sumber RGBA | Dimensi | Byte | Batas alfa > 0 | Batas alfa ≥ 5 | SHA-256 |
| --- | ---: | ---: | --- | --- | --- |
| `public/assets/generated/ikan-mas.png` | 1774 × 887 | 1.796.052 | `[0, 9, 1758, 887]` | `[46, 42, 1751, 840]` | `d711a4869d656e3aca16a0bb1d4d74a913d465dc1300cb5e18a27ad3ef065a22` |
| `public/assets/generated/ikan-mas.webp` | 512 × 256 | 30.350 | `[13, 10, 507, 251]` | `[13, 12, 505, 242]` | `c81c3eb36710c04b233a1127a6132c851a26884f32a85b8fb82b8fee2dcfe243` |

| Titik putar atau penanda | Koordinat sumber | Induk |
| --- | --- | --- |
| Akar renang dan orientasi | `[256, 130]` | Adegan, lalu akar renang |
| Badan | `[133, 131]` | Orientasi |
| Kepala | `[135, 138]` | Orientasi |
| Mata dan kontak mulut | `[69, 136]` dan `[17, 163]` | Kepala |
| Penutup insang | `[110, 103]` | Kepala |
| Rahang bawah dan rongga mulut | `[46, 173]` | Kepala |
| Sungut dekat | `[41, 170]` | Kepala |
| Sungut jauh | `[23, 176]` | Rahang bawah |
| Sirip dada | `[142, 163]` | Penanda bahu |
| Sirip perut | `[219, 199]` | Penanda badan depan |
| Pangkal ekor | `[416, 132]` | Penanda pedunkel |
| Ujung lobus atas, bawah, dan lekukan cagak | `[503, 59]`, `[498, 204]`, `[465, 129]` | Ekor |
| Enam penanda deformasi | `[133, 131]`, `[142, 163]`, `[219, 199]`, `[285, 126]`, `[359, 132]`, `[416, 132]` | Orientasi |

Sepuluh tekstur anatomi mencakup badan, ekor, kepala, penutup insang, rahang bawah, rongga mulut, dua sungut, serta sirip dada dan perut sisi dekat. Dorsal, anal, dan bagian sirip jauh yang terlihat mengikuti tekstur badan. Satu tekstur ekor menyimpan kedua lobus dan pola jari sirip. Kepala membawa mata asli. Sungut digerakkan dari pangkal yang terlihat dengan putaran kecil dan beda fase. Sungut yang terikat pada rahang ikut turun saat mulut membuka.

Sisik di balik sirip dada dan perut direkonstruksi dari tekstur badan di sekitarnya. Penutup insang dan bibir bawah memakai sampel pipi dan bibir setempat. Rongga mulut memakai tiga varian dari tekstur gelap asli yang bertumpang tindih di bawah bibir atas. Pangkal ekor bertumpang tindih dengan badan pada x 394–436, sementara tepi kepala dan badan bertemu mengikuti batas insang. Pose netral dari WebP terdekode mempertahankan irisan terhadap gabungan siluet sebesar 99,9854% pada alfa 5 dan 99,9572% pada alfa 128. Selisih mutlak rata-rata warna sebesar 2,0297 dari 255 per kanal RGB pada latar hijau kebiruan yang sama. Masker, batas tekstur, dan koordinat tersimpan di `scripts/mas-v1-layers.json`.

## Renang di kolam

Paket memakai deformasi strip SVG, pengontrol segmen Nila, dan artikulasi pangkal sungut yang sebelumnya dipakai untuk Lele. Kanvas 708 × 416 menempatkan sumber pada `[96, 75]` pada pose netral. Pada `idle`, amplitudo vertikal dari bahu ke pedunkel adalah 0,65, 1,9, 3,9, 7, dan 10 px. Bagian depan relatif stabil, sementara gelombang menguat dan tertinggal secara bertahap ke pedunkel. Ekor menambah putaran 17,8° saat kayuhan dasar. Pada gerakan yang sama, amplitudo sirip dada 6,8°, sirip perut 4,5°, insang 1,35°, dan kedua sungut 3,7° serta 3°. Rongga mulut berganti sesuai putaran rahang.

| Kondisi | Urutan |
| --- | --- |
| Normal | `idle` bergantian dengan `swim-up`, `mouth-gulp`, `swim-down`, `turn-around`, `barbel-sense`, `swim-burst`, `tail-sweep`, `glide`, dan `bottom-forage` |
| Perlu dirawat | `needs-care` bergantian dengan `needs-care-hover` dan `needs-care-swim` |
| Istirahat | `rest` dengan perpindahan kecil, gerak insang, dan penyesuaian sirip serta ekor |

Segmen lima detik mencakup transisi. Urutan normal berulang setiap 90 detik, sementara kondisi perlu dirawat berulang setiap 20 detik dengan jalur lebih pendek dan dorongan lebih ringan. `tail-sweep` menonjolkan ayunan ekor hingga 27° dan memendekkan proyeksi ekor. `swim-burst` mengutamakan percepatan pada lintasan. Saat `glide`, dorongan berkurang sementara ikan terus melaju. `bottom-forage` memiringkan ikan ke bagian bawah habitat, menggerakkan mulut dan sungut, lalu kembali ke jalur renang. Eksplorasi ini senyap dan berjalan lokal. `turn-around` mengikuti lintasan melengkung, memendekkan lebar proyeksi hingga skala 0,40, menukar arah melalui `flipX`, lalu memulihkan lebar. Pencahayaan ikut tercermin saat profil berbalik.

## Respons perawatan dan integrasi

| Pemicu | Klip dan respons |
| --- | --- |
| `beri_makan` | `feed`, 3,86 detik. Pelet tetap pada `[65, 215]` dan `[46, 164]` di kanvas. Pelet hilang saat mulut menyentuhnya pada 1.390 ms dan 2.380 ms, bertepatan dengan `lele-feed-bite`. |
| `ganti_air` | `water-change`, 3,73 detik. Aliran dan gelembung bergerak saat tubuh dan sirip mengubah arah, diiringi `lele-water-flow` dan `lele-water-settle`. |
| `bersihkan_kolam` | `clean`, 3,15 detik. Sapuan di bagian bawah habitat terlihat saat ikan meninggalkan area tersebut, diiringi `lele-clean`. |
| **Elus** | `petting`, 1,93 detik. Ikan mendekat sedikit dengan respons sirip, sungut, dan cue `lele-pet`. Aksi dekoratif berjalan lokal. |

Cue Web Audio air yang dipakai Lele dimainkan saat aksi eksplisit sesuai preferensi suara. Pakan dan respons perawatan hanya berjalan setelah konfirmasi backend bagi Pet yang terkena tindakan. Pengontrol kembali ke keadaan persisten terakhir saat klip sementara selesai. Satu Ikan Mas mewakili satu Pet individual atau kelompok, dan jumlah `ekor` tetap berasal dari catatan anggota.

Beranda, detail, Rawat, Rawat Bersama, dan penyelesaian Jadwal memakai `PetVisual` bersama. Daftar Pet, pemilih Pet, dan formulir memakai ilustrasi statis. Jika paket gagal dimuat, WebP katalog berfungsi sebagai cadangan. Jika sumber katalog diganti, gambar yang dipilih katalog tampil secara statis. Adegan dijeda ketika tertutup dialog, di luar layar, atau saat tab tersembunyi. Preferensi pengurangan gerak memakai pose netral.

Pratinjau admin di `/admin/pet-animation-preview?species=mas` memakai rig produksi dalam **Simulasi Tampilan Anggota**. **Inspeksi Animasi** menyediakan 18 klip dan panduan kontak, pivot, garis deformasi, lintasan, serta batas kanvas. Penanda ujung ekor mengikuti lobus atas. Titik sirip, pangkal sungut, dan target pelet berasal dari rig aktif. Editor katalog melaporkan kompatibilitas sumber dan menautkan paket produksi.

## Pembuatan ulang

Jalankan dari root dengan Python, Pillow, dan dependensi Node yang terpasang.

```sh
python scripts/extract-mas-v1.py
node scripts/build-mas-v1.mjs
```

Ekstraktor menulis tekstur dan metadata dari sumber katalog lokal. Pembangun merakit klip, menempatkan pelet dengan perhitungan posisi mulut, menyalin properti kolam yang dipakai ulang, dan memvalidasi manifest.

## Pemeriksaan dan batasan

Paket berisi 19 berkas dengan total 218.989 byte termasuk pratinjau. Runtime memuat 211.987 byte mentah termasuk gambar cadangan katalog. Manifest berukuran 114.131 byte mentah atau sekitar 20.084 byte setelah gzip.

Pemeriksaan 19.532 pose mencakup sampel setiap 10 ms, keyframe, dan peralihan dalam kedua urutan otomatis. Batas tekstur dan properti yang tampak berada pada x 31,314–650,944 dan y 30,483–403,066 pada kanvas 708 × 416. Kedua lobus, sirip, dan sungut tetap mengikuti pangkalnya. Selisih titik mulut dan pelet pada kedua cue kurang dari 0,000001 px logis.

Rekaman Beranda pada Edge Windows memakai viewport 390 × 844 dan area SVG 344 × 230 px. Rekaman berjalan 91,4 detik normal dan 21,3 detik perlu dirawat, mencakup semua variasi. Interval segmen terukur 4,998–5,025 detik. Median interval frame pada kedua rekaman 16,7 ms dan persentil ke-95 sebesar 17,0 ms. Interval terpanjang 128,1 ms dan 233,1 ms pada desktop yang juga menjalankan pengujian. Transformasi ekor berubah pada seluruh frame yang disampel dan adegan tetap aktif selama pengukuran.

Pada waktu yang dikendalikan, matriks, opasitas, tekstur, dan strip SVG cocok antara simulasi admin, Beranda, dan detail saat renang, belokan, serta eksplorasi dasar. Sampel `feed` cocok dengan dialog Rawat. Web Audio di kedua tampilan memainkan isyarat gigitan pertama pada kontak 1.390 ms. Delapan viewport dari 320 × 568 hingga 1440 × 900 mencakup habitat, dialog Rawat, serta pratinjau admin. Data anggota dan konsultasi menggunakan respons tiruan.

Sebanyak 9.630 sampel pose dan cue Ayam Petelur, Lele, serta Nila cocok dengan baseline. Sampel gambar Lele dan Nila setara piksel demi piksel. Sampel Ayam Petelur memiliki transformasi yang sama dan selisih maksimum satu tingkat warna pada 112 piksel dari 79.464 piksel.

`npm run lint`, `npm test` dengan 69 uji, dan `npm run build` lulus pada salinan rilis. Sebanyak 156 uji browser lulus, termasuk 16 skenario Ikan Mas, regresi tiga paket yang telah disetujui, autentikasi, CMS, Multi-Pet, dan konsultasi AI dengan respons tiruan. Pembuatan ulang menghasilkan 19 berkas paket dan metadata geometri yang sama pada Pillow 12.3.0.

Artefak setempat di `.artifacts/pet-animation/mas-v1/` mencakup sumber, masker, pivot, pose netral, rekaman lengkap kedua kondisi, sampel perawatan, dan belokan diperlambat. `motion-inspection/` menunjukkan kontak, sungut, ekor, dan foraging pada pose yang dipilih. `parity/` menyimpan sampel anggota dan administrator. Angka batas, ukuran, dan waktu tersedia di `rig-bounds-and-asset-sizes.json` dan `production-*-timing.json`.

Pengujian ukuran dan gerak berlangsung pada emulasi desktop. Kelancaran, sentuhan, dan audio pada telepon fisik masih memerlukan pengujian perangkat.
