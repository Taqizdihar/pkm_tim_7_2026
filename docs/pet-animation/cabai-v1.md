# Cabai V1.0

Cabai memakai batang beruas, empat cabang samping, dan enam lapisan buah merah. Gerak cabang mendahului ayunan lokal buah. Jumlah buah dalam ilustrasi tidak memengaruhi jumlah tanaman milik anggota. Kategori katalog tetap `sayuran` dengan catatan `Sayuran buah`.

## Sumber dan alfa

| Berkas di `public/assets/generated/` | Dimensi | Byte | SHA-256 |
| --- | --- | ---: | --- |
| `cabai.png` | 1199 × 1312 | 1.678.945 | `2441c6f34c199b7006e86b86849e3e6e78df649a3363251217ddb2416f08655c` |
| `cabai.webp` | 512 × 560 | 98.174 | `3b82daf83807852c56674ece92115a7c64831973f13f88f355472f76120acb29` |

Piksel hijau terang di tepi diperiksa pada RGBA. Pada PNG ternormalisasi, 4.911 piksel yang memenuhi ambang hijau terang memiliki alfa 1–4 dan 28 memiliki alfa 5–63. WebP memiliki 2.083 piksel hijau terang tersembunyi pada alfa 0 dan 22 pada alfa ≥64. Ekstraktor mengecilkan PNG dengan Lanczos dan alfa premultiplied, kemudian membuang alfa di bawah 5 hanya pada hasil turunan. Perbandingan pada latar putih, gelap, dan hijau habitat memperlihatkan akar halus dan bunga putih. Histogram dan batas alfa mengikuti geometri paket. [Geometri Cabai](../../scripts/cabai-v1-layers.json)

## Anatomi dan titik putar

Kanvas 704 × 680 menempatkan ilustrasi sumber pada `[96,53]`. Paket memuat transformasi asal, tanah dan akar, tiga bagian batang, empat cabang, tujuh kelompok helaian, enam lapisan buah, lima lapisan layu, dan lima prop. Bunga, tunas, dan buah kecil hijau yang terlihat pada sumber ikut bersama jaringan cabang atau tajuk yang mendukungnya. Bagian cabang dan helaian yang tertutup menggunakan sampel lokal untuk mempertahankan sambungan saat bergerak. Setiap buah merah membawa tangkai dan kelopaknya dalam satu tekstur.

Batang bawah, tengah, dan atas berputar pada `[249,454]`, `[245,394]`, dan `[247,272]`. Titik putar cabang kiri atas, kiri bawah, kanan atas, dan kanan bawah adalah `[242,281]`, `[239,386]`, `[250,262]`, dan `[248,341]`. Tiga kontak akar tercatat pada `[247,455]`, `[251,459]`, dan `[257,455]`. Sasaran media tanam ada di `[227,471]`.

| Buah | Cabang penyangga | Pivot | Kelopak | Ujung |
| --- | --- | --- | --- | --- |
| Kiri atas | `branch-left-upper` | `[140,151]` | `[136,173]` | `[152,231]` |
| Kiri tengah | `branch-left-upper` | `[205,217]` | `[183,241]` | `[179,333]` |
| Kiri bawah | `branch-left-lower` | `[151,263]` | `[137,286]` | `[146,362]` |
| Kanan tengah | `branch-right-upper` | `[302,238]` | `[300,263]` | `[281,337]` |
| Kanan atas | `branch-right-upper` | `[353,179]` | `[376,201]` | `[406,275]` |
| Kanan bawah | `branch-right-lower` | `[325,291]` | `[342,325]` | `[321,408]` |

Setiap buah punya pivot di ujung atas tangkai. Kehadiran tangkai di lapisan buah memungkinkan seluruh buah dan tangkai mempertahankan bentuknya saat mengayun. Metadata `fruits` mencatat ruang sumber setiap sambungan, pusat, dan ujung. Pemilih **Buah yang diperiksa** menampilkan satu set penanda dan lintasan dalam **Inspeksi Animasi** di `/admin/pet-animation-preview?species=cabai`. [Geometri Cabai termasuk pivot keenam buah](../../scripts/cabai-v1-layers.json)

## Pemutaran

Urutan 70 detik menyisipkan `idle` sebelum tiap variasi lima detik yaitu `breeze-left`, `breeze-right`, `wind-gust`, `leaf-flutter`, `sway-wave`, `fruit-sway`, dan `settle`. Pada **Ayunan buah cabai**, cabang memulai ayunan, lalu enam buah bergerak dengan jeda dan amplitudo pembeda. Ayunan meluruh setelah cabang kembali. Profil buah hanya ada dalam authoring dan dibangun menjadi track rotasi yang divalidasi oleh format manifest saat ini.

Urutan layu 20 detik memainkan `needs-care`, `wilted-breeze`, `needs-care`, dan `wilted-leaf-sway`. Helaian tua merendah dan kehilangan kejenuhan warna. Buah tetap merah, dengan sudut yang mengikuti cabang. `siram`, `beri_pupuk`, dan `cek_cahaya` menjalankan `water`, `fertilize`, dan `sunlight` menurut keadaan sebelum dan sesudah konfirmasi backend. Elus memakai `petting` atau `petting-wilted`. Kelima prop dan suara memakai sistem tanaman bersama.

## Reproduksi dan pemeriksaan

```sh
python scripts/extract-cabai-v1.py
node scripts/build-cabai-v1.mjs
npm run test:browser -- --grep cabai
```

Artefak di `.artifacts/pet-animation/cabai-v1/` memuat kepemilikan tekstur, enam sambungan kelopak, lintasan relatif terhadap cabang, pose angin kuat, dan pemutaran. Uji integritas mengukur alfa sambungan, distorsi, sudut, gerak ujung dan jeda buah terhadap cabang. Hasil regresi dan keterbatasan perangkat dirangkum dalam [cakupan katalog](catalog-coverage.md).

Paket memuat 38 berkas dengan total 534.980 byte. Pembangunan ulang mempertahankan hash seluruh berkas. Dari 4.847 pose sampel authoring, penyimpangan posisi sambungan berada di bawah 0,001 px. Pada `fruit-sway`, rotasi lokal puncak keenam buah berturut-turut 2,81°, 3,74°, 3,61°, 4,61°, 3,93°, dan 4,94°. Puncaknya terjadi pada 2.169–2.300 ms dengan jarak tempuh ujung 3,97–10,09 px relatif terhadap cabang. Posisi tersebut tercatat di `fruit-sway-timing.json`.

Pemeriksaan alfa di Chromium lulus untuk 6.003 pose, 20 sambungan, tujuh jalur urat, dan keenam buah. Uji menelusuri bagian ujung daun tengah yang melintas di depan daun bawah, memastikan matriks pangkal batang tetap, dan memeriksa sambungan serta skala buah sampai akhir gerak.
