# Semangka V1.0

Semangka memakai gerak tanaman merambat yang rendah. Pangkal sulur dan penyangga buah tetap di atas media tanam. Angin bergerak dari pangkal menuju helaian, bunga, dan sulur tipis. Kategori katalog tetap `buah`.

## Sumber dan alfa

| Berkas di `public/assets/generated/` | Dimensi | Byte | SHA-256 |
| --- | --- | ---: | --- |
| `semangka.png` | 1774 × 887 | 2.487.825 | `af6cb191106c56235c2cf4366b9a159fa6a9c60c568859e65bea9414dbf457b7` |
| `semangka.webp` | 512 × 256 | 55.908 | `28b04bf4d05a9ba71ae91006280efc64eeb12e17f2902c21724f1e4fb1c32274` |

Sumber PNG dinormalisasi ke koordinat 512 × 256. WebP dan PNG ternormalisasi memiliki IoU siluet 0,988249 pada alfa ≥5 dan 0,999655 pada alfa ≥128. Warna hijau tepi daun, kuning bunga, dan ujung sulur dapat ditelusuri ke piksel PNG. Enkode WebP menggeser sebagian nilai RGB. Ekstraktor menghapus 7.095 piksel alfa 1–4 dari turunan dan mempertahankan detail dengan alfa yang lebih tinggi. Histogram, batas alfa, dan sampel RGBA tercatat dalam geometri. [Geometri Semangka](../../scripts/semangka-v1-layers.json)

## Anatomi dan sambungan

Kanvas logis 704 × 400 menempatkan sumber pada `[96,69]`. Paket berisi transformasi asal, 20 tekstur anatomi, enam lapisan layu yang mewarisi matriks daun, dan lima prop perawatan. Tekstur anatomi mencakup tanah dan akar, dua bagian batang tetap, empat cabang lentur, tujuh kelompok daun, dua bunga, dua sulur, buah, dan tangkai buah. Bagian yang tertutup dilengkapi dengan warna dan tekstur dari piksel di sekitarnya. Peta rekonstruksi mencatat perluasan tanah di bawah buah serta perpanjangan batang, tangkai, bunga, dan sulur di sambungan yang terbuka saat bergerak.

| Sambungan | Koordinat sumber |
| --- | --- |
| Pijakan kiri dan pangkal batang | `[40,227]`, `[208,218]` |
| Pangkal penyangga buah | `[240,205]` |
| Cabang kiri, kiri atas, atas, dan kanan | `[59,213]`, `[189,175]`, `[260,118]`, `[378,204]` |
| Tangkai bertemu penyangga | `[302,94]` |
| Tangkai bertemu buah | `[329,111]` |
| Pusat dan pijakan buah | `[322,166]`, `[322,225]` |
| Sasaran media tanam | `[203,226]` |

Ayunan Semangka menyusuri cabang yang lebih mendatar daripada Melon. Buah, tangkai, dan bagian sulur penyangga berbagi pose tetap dengan media tanam. Kulit buah bergaris memakai tekstur yang utuh sepanjang perawatan hingga pulih. Daun layu memakai perubahan warna dan rotasi kecil dengan pivot serta batas tekstur yang sama. Inventaris lengkap memuat pivot, titik ujung, jalur urat, kontak akar, dan kepemilikan lapisan. [Geometri Semangka](../../scripts/semangka-v1-layers.json)

## Pemutaran

Urutan normal 70 detik menyisipkan `idle` selama lima detik sebelum setiap variasi. Variasinya berurutan `breeze-left`, `breeze-right`, `wind-gust`, `leaf-flutter`, `sway-wave`, `vine-sway`, dan `settle`. Cabang kiri memulai `vine-sway` dan gerak susulan menjalar ke kanan. Puncak gerak helaian atas dari sampel pose mencapai sekitar 14 px saat hembusan kuat, sementara helaian di dekat media tanam bergerak sekitar 2 px. Urutan layu 20 detik bergantian antara `needs-care`, `wilted-breeze`, `needs-care`, dan `wilted-leaf-sway`.

`siram`, `beri_pupuk`, dan `cek_cahaya` memilih `water`, `fertilize`, dan `sunlight`. Masing-masing memiliki varian normal, layu, dan pulih. Pemulihan dijalankan saat backend mengembalikan kondisi normal. Elus memakai `petting` atau `petting-wilted`. Prop dan isyarat suara memakai pustaka tanaman bersama. Pemutaran otomatis dan konfigurasi pengurangan gerak tetap hening.

Pratinjau admin `/admin/pet-animation-preview?species=semangka` menampilkan **Ayunan sulur dan batang**, kedua ujung tangkai buah, dan pijakan buah. Pemilih titik kontak memfokuskan label di adegan. Gambar layu adalah rekonstruksi dari ilustrasi sumber.

## Reproduksi dan pemeriksaan

```sh
python scripts/extract-semangka-v1.py
node scripts/build-semangka-v1.mjs
npm run test:browser -- --grep semangka
```

Lembar perbandingan sumber, keadaan layu, sambungan, dan rekaman renderer ditempatkan di `.artifacts/pet-animation/semangka-v1/`. Data uji integritas memakai alfa tekstur dan matriks rig aktual pada klip, ekstrem gelombang, rangkaian otomatis, dan transisi perawatan. Hasil regresi dan keterbatasan perangkat dirangkum dalam [cakupan katalog](catalog-coverage.md).

Paket memuat 38 berkas dengan total 409.355 byte. Pemeriksaan authoring mengulang pembangunan manifest dan membandingkan hash seluruh berkas. Sebanyak 5.041 pose sampel mempertahankan matriks tanah, pangkal sulur, penyangga buah, tangkai, dan buah. Dua titik ujung tangkai memakai koordinat sumber yang sama pada tekstur yang saling bersambungan.

Pemeriksaan alfa di Chromium lulus untuk 6.129 pose, 21 sambungan, tujuh jalur urat, dan sembilan sampel di bawah kulit buah. Media tanam, penyangga, tangkai, dan buah tetap berpijak. Uji juga memeriksa bahwa sasaran air dan pupuk berada pada media tanam di luar kontur buah.
