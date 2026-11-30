# Animasi Kangkung V1.0

Kangkung memakai slug `kangkung`, tipe `tunas`, dan kategori `sayuran`. Paket `1.0.0` mempertahankan rumpun berdaun panjang dan akar yang terlihat dari ilustrasi asli. Kanvas 680 × 632 menempatkan gambar netral pada `[83, 33]`.

## Gambar dan geometri

| Sumber di `public/assets/generated/` | Dimensi | Byte | SHA-256 |
| --- | ---: | ---: | --- |
| `kangkung.png` | 1199 × 1312 | 1.480.900 | `19c78d59b7c63a774650091c4b44735f7c30e1ce88a04b4c9121eb952a60fdf0` |
| `kangkung.webp` | 512 × 560 | 82.128 | `c1056f62f3b57631ef848b3513e8b5c33e98645e5e666f9bb339758d35e93f48` |

PNG memiliki batas alfa 5 `[7, 0, 1190, 1304]`. WebP katalog memiliki batas `[3, 0, 508, 557]`. Tekstur diekstrak dari PNG yang dinormalkan ke 512 × 560. Batas kanan dan bawah koordinat bersifat eksklusif.

| Bagian | Titik putar sumber |
| --- | --- |
| Tanah, akar, dan sasaran media tanam | `[245, 474]` |
| Pangkal tunas kiri depan dan kiri belakang | `[229, 453]` dan `[217, 449]` |
| Pangkal tunas tengah dan kanan | `[244, 461]` dan `[271, 452]` |
| Lentur lanjutan pada tunas tengah | `[287, 283]` |
| Daun lebar kiri dan daun bawah kiri | `[148, 189]` dan `[175, 283]` |
| Daun atas kiri dan daun atas tengah | `[183, 115]` dan `[311, 134]` |
| Daun atas kanan dan daun bawah kanan | `[355, 125]` dan `[349, 228]` |
| Penanda tajuk | `[236, 17]`, `[503, 176]`, `[236, 3]` |

Satu lapisan tetap menyimpan tanah dan akar. Empat tunas membawa dedaunan di belakang, dengan ruas lentur tambahan pada tunas tengah. Enam daun depan dipisahkan pada pangkal yang terlihat. Sela yang tersingkap di bawah daun dan sambungan tunas direkonstruksi dari hijau dan serat di sekitarnya. Sebelas lapisan layu sejajar dengan ruas dan daun. Warna bergerak ke arah kuning-hijau yang lebih redup, sementara daun merunduk dengan sudut yang berbeda menurut letak tunas. `wilted.webp` di paket merupakan rekonstruksi statis dari pose ini.

Pose netral menghasilkan irisan siluet **100,0000%** pada ambang alfa 5 dan **99,8622%** pada alfa 128. Selisih mutlak rata-rata RGB adalah 1,1877 dari 255. `scripts/kangkung-v1-layers.json` memuat tekstur, titik pangkal, garis tunas, serta penanda tajuk yang dipakai dalam pratinjau admin.

## Pemutaran

`idle` bergantian dengan `breeze-left`, `breeze-right`, `wind-gust`, `leaf-flutter`, `sway-wave`, `canopy-sway`, dan `settle`. Tunas bergerak dengan fase berbeda agar tajuk tetap terlihat sebagai rumpun. Kondisi layu memakai `needs-care`, `wilted-breeze`, `needs-care`, dan `wilted-leaf-sway`. Setiap segmen berlangsung lima detik. `rest` mempertahankan gerak kecil pada daun.

Pada penyiraman, cerat berada di x 259,156 dan y 421,450 saat aliran tiba di `[321, 508]` pada kanvas. Butir pupuk bergerak dari x 401,755 dan y 424,454 ke `[336, 506]`. Rawat, Rawat Bersama, dan Jadwal memakai status lama serta hasil backend yang sama untuk memilih klip. Jika sumber normal diganti, `PetVisual` memakai pilihan dari katalog. Gambar layu bawaan paket digunakan untuk sumber normal yang kompatibel.

Paket 35 berkas berukuran **612.294 byte** termasuk dua pratinjau. Unduhan runtime mentah termasuk gambar normal cadangan adalah 515.380 byte. Sebanyak 10.186 pose diperiksa, dengan batas luar tekstur tampak di x 29,455–634,748 dan y 2,862–590. Lihat [sistem bersama](botanical-animation-system.md) untuk properti, pemulihan, dan pembuatan ulang.

Rekaman Edge 390 × 844 mencakup 71,1 detik normal dan 21,2 detik layu. Median interval frame adalah 16,7 ms pada keduanya, dengan persentil ke-95 sebesar 17,0 dan 16,9 ms. Matriks akar tetap sama pada semua sampel. Ukuran tajuk pada sampel Beranda sekitar 190 × 198 piksel CSS.

Pratinjau admin tersedia di `/admin/pet-animation-preview?species=kangkung`. Materi tinjauan lokal ada di `.artifacts/pet-animation/kangkung-v1/`.
