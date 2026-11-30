# Audit animasi tanaman V1.0

Audit memakai paket pada commit `2cbbe68`. Inspektor SVG di Edge 158 merender 271 pose Kangkung dan 266 pose Sorgum pada ukuran kanvas asli. Masing-masing paket memiliki 23 klip. Sampel meliputi 11 posisi merata pada setiap klip dan tambahan di sekitar ekstrem ayunan tajuk, gelombang, serta hembusan. Matriks akar sama di seluruh sampel. Lembar pose, gambar pada waktu yang tepat, dan perhitungan mask tersimpan lokal di `.artifacts/pet-animation/botanical-refinement/baseline/`.

Pemeriksaan dimulai dari keluhan pemilik tentang daun Kangkung yang terlihat terbelah pada **Gerakan rimbun daun** dan **Ayunan bergelombang**. Gambar produksi diperiksa bersama masker WEBP dan matriks SVG yang tercatat. Komponen terlihat dihitung dengan konektivitas delapan arah dan ambang selisih kanal warna 28 dari latar. Butir pupuk, efek cahaya, dan tepian tanah terlepas dinilai menurut fungsinya. Ambang ini menentukan angka komponen, sementara klasifikasi di bawah memakai inspeksi gambar dan kepemilikan tekstur.

## Temuan utama

- Kangkung `canopy-sway` pada 2.390 ms membuka celah tajuk yang memanjang dari daun atas ke batang tengah. Ada tiga bagian terlepas berukuran 112, 60, dan 33 piksel. Bagian dari `shoot-center-upper` mencakup titik kanvas `[350,62]` dan `leaf-top-left` mencakup `[307,45]`. Rotasi dunia `shoot-left-rear` sekitar −4,10° dan `shoot-center-upper` +5,96° pada pose itu. Bagian yang sebelumnya berimpit bergerak menjauh.
- Kangkung `sway-wave` pada 1.000 ms memisahkan bagian `shoot-left-rear` berukuran 1.085 piksel di kiri atas, termasuk `[234,133]`, serta memunculkan fragmen `shoot-center-upper` dan `leaf-top-left`. Struktur kanan-tengah juga terbuka. Rotasi dunia daun atas kiri dan tengah masing-masing +5,36° dan −6,97°. Pada 1.000 ms di `wind-gust`, tiga kepemilikan fragmen yang sama muncul kembali. Pertahankan ayunan antartunas dengan daun lengkap dan tutupan lokal di persilangan.
- Ekstraksi Kangkung V1.0 membagi tunas dengan batas kiri, tengah, dan kanan menurut posisi pada gambar. Poligon `leaf-top-center` juga mencakup bagian dari beberapa daun. Metode baris masker menyalin piksel buram yang terlihat hingga enam piksel di tepi potongan. Piksel yang tertutup daun depan tetap memerlukan tekstur pengganti. Masker `shoot-center-upper`, `shoot-right`, dan `leaf-top-left` masing-masing memuat empat, tiga, dan tiga komponen pada alfa ≥120, dengan minimum enam piksel. Metode ini menjelaskan kecocokan pose netral sekaligus fragmen pada pose bergerak.
- Sorgum `wind-gust` pada 2.000 ms menampilkan serpihan hijau 46 piksel di antara malai dan daun kanan atas, dengan kotak kanvas `[440,247,456,254]`. Invers matriks malai membawa tengah serpihan ke sekitar `[280,198]` dalam gambar sumber 512 × 768. Masker `panicle` mempunyai komponen terpisah 26 piksel pada alfa ≥120 di `[276,192,286,203]`. Di gambar sumber, bagian ini menyambung ke tepi `leaf-upper-right`. Serpihan yang sama tampak pada `panicle-sway` 1.000 ms, `needs-care` 2.000 ms, dan saat penyiraman pemulihan 2.520 ms. Pembesaran enam pose memperlihatkan tangkai utama malai tetap menyambung. Perpindahan kepemilikan tepi daun membenarkan perbaikan tekstur Sorgum V1.1 dengan koreografi yang sudah disetujui.

## Matriks klip

Waktu dalam milidetik. **Serpihan** berarti bagian tanaman yang terlihat lepas pada contoh waktu. **Bagian tajuk terbelah** berarti bukaan melintasi bagian yang berbagi siluet di gambar sumber. Cakupan inspeksi visual mengikuti posisi yang tercantum pada lembar pose.

| Klip | Kangkung V1.0 | Sorgum V1.0 |
| --- | --- | --- |
| `idle` | Serpihan tajuk 4.000 | Serpihan di bawah malai 1.500 |
| `breeze-left` | Serpihan kecil 4.500 | Batang dan daun menyambung pada sampel |
| `breeze-right` | Serpihan tajuk 3.500 | Serpihan di bawah malai 1.500 |
| `wind-gust` | Bagian kiri atas terbelah dan serpihan tajuk 1.000 | Serpihan di bawah malai 2.000, batang utama menyambung |
| `leaf-flutter` | Serpihan tajuk 0 | Serpihan di bawah malai 3.500 |
| `sway-wave` | Bagian tajuk terbelah dan beberapa serpihan 1.000 | Serpihan di bawah malai 1.500 |
| `canopy-sway` | Bagian tajuk terbelah dan beberapa serpihan 2.390 | Klip khusus Kangkung |
| `panicle-sway` | Klip khusus Sorgum | Serpihan di bawah malai 1.000 |
| `settle` | Serpihan tajuk 3.000 | Serpihan di bawah malai 500 |
| `needs-care` | Serpihan di tengah dan kanan atas 2.000 | Serpihan di bawah malai 2.000 |
| `wilted-breeze` | Serpihan kecil 500 | Serpihan di bawah malai 4.500 |
| `wilted-leaf-sway` | Serpihan kecil 500 | Serpihan di bawah malai 2.000 |
| `rest` | Gerak kecil, tanpa serpihan tajuk pada sampel | Gerak kecil, batang dan daun menyambung |
| `water` | Serpihan tajuk 840 | Cerat dan aliran terlihat, daun menyambung pada sampel |
| `water-wilted` | Serpihan tajuk 1.680 | Serpihan di bawah malai 2.520 |
| `water-recover` | Serpihan tajuk 1.260, warna berangsur pulih | Serpihan di bawah malai 2.520, warna berangsur pulih |
| `fertilize` | Serpihan tajuk 1.790 | Butiran terpisah sesuai efek perawatan |
| `fertilize-wilted` | Serpihan tajuk 3.222 | Serpihan di bawah malai 3.222 |
| `fertilize-recover` | Serpihan tajuk 716 | Serpihan di bawah malai 2.148 |
| `sunlight` | Serpihan tajuk 1.252 | Daun menyambung pada sampel |
| `sunlight-wilted` | Serpihan tajuk 313 | Serpihan di bawah malai 2.191 |
| `sunlight-recover` | Serpihan tajuk 313 | Serpihan di bawah malai 313 |
| `petting` | Serpihan tajuk 192 | Serpihan di bawah malai 192 |
| `petting-wilted` | Serpihan tajuk 576 | Serpihan di bawah malai 1.728 |

Model yang hanya menguji pivot akan melewatkan kedua masalah ini. Titik putar anak tetap berimpit dengan titik pada induk meskipun piksel di sekitar sambungan kurang, atau piksel dari daun yang salah bergerak mengikuti induk lain. Pemeriksaan versi berikutnya memakai cakupan alfa pada sambungan dan posisi tulang daun, disertai frame visual pada waktu kegagalan V1.0.
