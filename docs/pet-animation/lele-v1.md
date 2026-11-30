# Animasi Lele V1.0

Lele berbagi renderer SVG, controller, jadwal perilaku, dan audio dengan Ayam Petelur. Paket `lele/v1` dipakai saat Pet aktif, kepemilikannya dikonfirmasi, dan ilustrasi normal katalog cocok dengan sumber yang disetujui. Satu Lele dianimasikan untuk Pet individual atau kelompok. Gambar cadangan dan thumbnail memakai ilustrasi statis.

## Ilustrasi sumber

Kedua aset berasal dari `public/assets/generated/`. PNG beresolusi tinggi menjadi sumber tekstur. WebP merupakan ilustrasi katalog dan fallback produksi. Keduanya RGBA, menghadap kiri, dengan pencahayaan dari atas dan sedikit ke depan. Kepala lebar, mata gelap, sungut tipis, sirip punggung dan anal panjang, serta ekor membulat mendefinisikan siluetnya. Sirip jauh dan kulit yang tertutup sirip dekat tidak terlihat lengkap pada gambar samping. PNG memiliki piksel alfa sangat tipis dan sedikit warna tepi di sekitar sungut.

| Aset | Dimensi | Ukuran | SHA-256 |
| --- | ---: | ---: | --- |
| `lele.png` | 2172 × 724 | 1.402.492 B | `c16fbb2b25372aac5574e31bf758c6ddddfc616117a589a6874a6b2a67a4cefe` |
| `lele.webp` | 512 × 171 | 19.102 B | `635fc29819bcfd66965656963e55c2bcf4410b74ee2a7290cbeccfc0794049f2` |

Ekstraktor menormalkan PNG ke ruang sumber 512 × 171 dan menggunakan masker berbentuk anatomi. Kulit di balik sirip dekat dan sambungan rahang direkonstruksi dari warna serta tekstur sekitar. Bagian dalam mulut memakai warna sumber yang lebih gelap. Posisi mata tetap pada tekstur kepala. Dua pose mulut terbuka dibuat dari bagian sumber tersebut. Pakan, gelembung, aliran air, dan sapuan pembersihan digambar sebagai properti terpisah. `scripts/lele-v1-layers.json` menyimpan ukuran, batas setiap tekstur, titik putar, dan hash sumber.

Pada pose netral, irisan siluet dibagi gabungannya mencapai 99,83% terhadap PNG yang dinormalkan pada ambang alfa yang sama. Selisih mutlak rata-rata di area depan adalah 3,068 dari 255 per kanal RGB. Dibandingkan dengan gambar sumber, pose ini mempertahankan mata, sungut, siluet sirip, dan tekstur utama.

## Lapisan dan titik putar

Kanvas 720 × 350 menyediakan ruang renang. Akar renang berpusat di `[256, 85]` dalam koordinat sumber dan pada pose netral menggeser gambar ke `[104, 92]` di kanvas. Semua lapisan ikan mengikuti akar orientasi. Pakan, gelembung, aliran air dan sapuan pembersihan berada di koordinat adegan.

| Bagian | Titik putar atau penanda sumber |
| --- | --- |
| Kepala, mata, dan titik kontak mulut | `[165, 86]`, `[112, 89]`, `[59, 98]` |
| Penutup insang | `[166, 73]` |
| Rahang bawah dan rongga mulut | `[96, 105]` |
| Pangkal dan ujung sungut atas | `[68, 82]`, `[37, 65]` |
| Pangkal dan ujung sungut bawah | `[60, 92]`, `[29, 98]` |
| Kelompok sungut dagu | `[63, 105]` |
| Sirip dada dan panggul dekat | `[171, 101]`, `[278, 105]` |
| Pangkal sirip ekor | `[456, 84]` |
| Enam penanda badan | `[155, 86]`, `[171, 101]`, `[228, 86]`, `[278, 105]`, `[366, 82]`, `[456, 84]` |

Tiga belas tekstur anatomi mencakup badan dengan sirip dorsal dan anal, ekor, kepala dengan mata, penutup insang, rongga mulut, rahang, sirip dada dekat, sirip panggul dekat, pangkal dan ujung sungut atas, pangkal dan ujung sungut bawah, serta kelompok sungut dagu. Dada, panggul, dan ekor terikat pada penanda badan yang sesuai. Kepala menggerakkan insang, rongga mulut, rahang, dan sungut. Segmen ujung sungut mengikuti pangkal dengan perbedaan fase. Pergantian tekstur mulut menampilkan pose tertutup dan terbuka bertahap. Pembukaan insang tetap kecil.

Renderer membagi tekstur badan menjadi strip SVG yang berbagi perpindahan di tepi. Perpindahan vertikal diinterpolasi dari penanda yang sama dengan sirip dan ekor. Lapisan panjang mempertahankan tekstur sirip dan badan saat bergerak. Validator membatasi jumlah serta urutan penanda, besaran gelombang, dan referensi lapisan. Gerak ekor dan badan bertambah menuju bagian belakang, sedangkan kepala mengikuti lintasan dengan artikulasi yang lebih kecil.

## Renang dan perawatan

Lintasan memakai posisi dan putaran yang dihaluskan pada akar. Ukuran kanvas, arah tubuh, dan titik pulih menjaga ruang renang tanpa drift. `turn-around` memakai ancang-ancang dan profil yang memendek, berpindah arah dengan refleksi eksplisit, lalu berenang kembali ke pose yang cocok dengan segmen berikutnya. Nilai skala tetap positif. Efek air bebas dari refleksi ikan.

| Profil | Urutan |
| --- | --- |
| Normal | `idle` bergantian dengan `swim-up`, `mouth-gulp`, `swim-down`, `turn-around`, `barbel-sense`, `swim-burst`, `fin-flutter`, `explore-bottom`, dan `surface-gulp` |
| Perlu dirawat | `needs-care` bergantian dengan `needs-care-hover` dan `needs-care-swim` |
| Istirahat | `rest` dengan posisi lebih rendah serta gerak insang dan sirip yang pelan |

Setiap segmen otomatis memiliki lima detik waktu aktif termasuk transisi. Urutan normal berdurasi 90 detik, sedangkan urutan perlu dirawat berdurasi 20 detik. Animasi mengikuti state yang sudah diberikan aplikasi. Selama tab tersembunyi, adegan tidak terlihat, atau playback dijeda, waktu gerakan berhenti. Preferensi pengurangan gerak memakai pose netral.

| Pemicu | Klip dan cue |
| --- | --- |
| `beri_makan` | `feed` 3,54 detik. Lele mendekati dua titik pakan tetap, membuka rahang saat menyentuh pakan, dan memicu pop bertepatan dengan kontak. |
| `ganti_air` | `water-change` 3,7 detik. Aliran lateral dan gelembung muncul sementara, diikuti perubahan renang dan cue aliran. |
| `bersihkan_kolam` | `clean` 3,05 detik. Sapuan berada dekat dasar dan diikuti respons sirip dan ekor. |
| Elus | `petting` 1,9 detik. Lele mendekat, menggerakkan sungut dan sirip, lalu kembali berenang. Efek gelembung pendek mengikuti gerak. |

Audio Web Audio merupakan efek air stilisasi. Aksi eksplisit memakai konteks yang sama dengan Ayam Petelur, pengaturan suara anggota, dan pembatalan saat adegan berganti. Gerak otomatis senyap. Respons perawatan mengikuti hasil backend dan prioritas controller. Idempotensi, satu perwakilan Rawat Bersama, dan kepemilikan memakai alur yang sudah ada.

Beranda dan detail memakai visual anggota yang sama. Dialog Rawat memutar animasi setelah konfirmasi; Rawat Bersama dan penyelesaian jadwal hanya memicu respons untuk Pet yang termasuk dalam hasil. Jumlah yang tercatat tetap ditampilkan untuk kelompok. Pet Saya, pemilih Pet, dan formulir memakai ilustrasi katalog statis. Aset hilang atau manifest gagal divalidasi mengembalikan ilustrasi, dengan pengganti netral jika ilustrasi juga gagal. Integrasi Lele tidak memerlukan migrasi basis data.

## Simulasi dan pembuatan ulang

Administrator memilih spesies di `/admin/pet-animation-preview`. Simulasi anggota memakai `PetVisual` produksi, dan inspeksi menyediakan pemilih klip, scrubbing, kecepatan, panduan kontak, titik putar dan panduan badan. Lele menyediakan V1.0 dan Ayam Petelur menyediakan tiga versi. Panel katalog memeriksa sumber sebelum menampilkan versi terpasang. Penggantian gambar katalog menampilkan ilustrasi statis yang dipilih. Simulasi aksi memakai data contoh tanpa mencatat perawatan.

```sh
python scripts/extract-lele-v1.py
node scripts/build-lele-v1.mjs
```

Ekstraksi membutuhkan Pillow. Skrip membangun aset WebP dengan alpha dari gambar lokal dan metadata terukur. `scripts/lele-v1-motion.mjs` memuat kurva gerak dan konfigurasi segmen. Manifest menyimpan data untuk divalidasi sebelum tekstur dimuat.

## Pemeriksaan dan batasan

Kebutuhan runtime Lele berjumlah 140.253 byte mentah, termasuk manifest 80.255 byte, 19 tekstur paket, dan fallback katalog 19.102 byte. Direktori paket berukuran 142.429 byte dengan pratinjau WebP, sementara fallback tetap berada di direktori aset bersama.

Rekaman produksi memakai Edge pada Windows dengan viewport 390 × 844. Dalam 92,5 detik pengamatan aktif, kesembilan variasi normal muncul dan urutan kembali ke `idle`. Segmen lengkap yang terukur berada di 4,95–5,07 detik. Dari 5.165 interval `requestAnimationFrame`, median 16,7 ms dan persentil ke-95 17,7 ms. Sesi mencatat dua tugas utama di atas 50 ms, masing-masing 111 dan 184 ms. Pengukuran tersebut dilakukan pada desktop dengan perekaman aktif.

Sampel lintas versi mencocokkan 4.646 pose dan matriks Ayam Petelur terhadap commit sebelum Lele, termasuk 1.818 pose V1.2. Uji browser menyandingkan transformasi lapisan dan strip Lele antara Beranda, detail, dan Production Playback. Member dan pratinjau administrator juga memakai pose `water-change` yang sama pada waktu sampel yang setara.

`npm run lint`, `npm test` (56 uji), dan `npm run build` lulus pada salinan kode yang disiapkan untuk commit. Sebanyak 77 uji browser lulus untuk animasi Lele dan Ayam Petelur, alur Multi-Pet, fallback, dan pratinjau administrator. Putaran terakhir meluluskan 36 uji, termasuk lima pengujian ulang Lele, autentikasi anggota dan CMS, serta konsultasi AI tiruan. Delapan ukuran dari 320 × 568 hingga 1440 × 900 mencakup tata letak habitat Lele. Uji perawatan memakai respons backend tiruan dan memeriksa kontak pakan, percobaan ulang, Rawat Bersama, penyelesaian jadwal, serta aksi yang tidak mencatat perawatan.

Artefak lokal ada di `.artifacts/pet-animation/lele-v1/`. `browser-anatomy-review.png` menyandingkan sumber, masker, titik putar, lapisan dan pose netral. `production-ambient-390x844.webm` berisi siklus penuh di Beranda, `production-*.jpg` menunjukkan sampel renang dan perawatan dari renderer anggota, `normal-vs-needs-care.jpg` membandingkan dua profil, dan `admin-production-parity.png` menunjukkan pembanding administrator. `asset-size-report.json`, `production-timing.json`, dan `hen-baseline-parity.json` memuat angka pendukung.

Visual putar memakai proyeksi dua dimensi lalu refleksi pada saat tubuh memendek. Pencahayaan pada arah kanan ikut direfleksikan dan sirip sisi jauh tetap tertutup sesuai informasi dari sumber. Bunyi pendek menggambarkan respons aplikasi. Pengukuran performa, penilaian suara lewat speaker, dan kelancaran sentuhan pada telepon fisik masih perlu diperiksa. Untuk Nila dan Ikan Mas, renderer, controller dan skema manifest dapat digunakan kembali. Ukur ulang anatomi setiap sumber dan buat lintasan yang sesuai letak sirip, bentuk ekor, dan gaya renangnya.
