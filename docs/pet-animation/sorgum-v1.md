# Animasi Sorgum V1.0

Sorgum memakai slug `sorgum`, tipe `tunas`, dan kategori `bijian`. Paket `1.0.0` menampilkan batang tegak, daun memanjang, dan tekstur malai yang diambil dari ilustrasi asli. Area batang dan malai berada pada kanvas 704 × 840 dengan posisi netral gambar `[96, 32]`.

## Gambar dan geometri

| Sumber di `public/assets/generated/` | Dimensi | Byte | SHA-256 |
| --- | ---: | ---: | --- |
| `sorgum.png` | 1024 × 1536 | 2.003.077 | `5c6316915ea4d75b47a7ad66ddef23f1323f70f658e3e661e59eadb18865c222` |
| `sorgum.webp` | 512 × 768 | 78.204 | `e8c535c72f494747dc81a6285c27a8a1e46754a688edc24380a27d9f6fbee88a` |
| `sorgum-wilted.png` | 1024 × 1536 | 1.843.860 | `dbcc910eff77f1300ad9c6c87e2eda04916fed234d6e92c08314a93935e48c6a` |
| `sorgum-wilted.webp` | 1024 × 1536 | 198.516 | `cc02d047a134492afd4b9bbefbcde155d05bd989773a92e012407d77b715504d` |

Ekstraksi memakai PNG normal yang dinormalkan ke 512 × 768. Batas alfa 5 pada PNG normal adalah `[120, 11, 928, 1519]` dan pada gambar layu `[194, 12, 800, 1518]` dalam piksel asli. Gambar layu memiliki kontur daun yang berbeda. Warna kuning-hijau dan kecenderungan daun turun dari gambar itu dipakai sebagai acuan. Tekstur lapisan layu dibangun pada koordinat daun normal agar dapat dibaurkan sambil bergerak. Gambar layu katalog tetap tersedia sebagai cadangan dan referensi inspeksi.

| Bagian | Titik putar sumber |
| --- | --- |
| Tanah, akar, dan pangkal batang | `[248, 669]` |
| Segmen batang dari bawah ke atas | `[248, 669]`, `[246, 591]`, `[248, 495]`, `[250, 400]`, `[251, 287]` |
| Malai dan ujungnya | `[251, 232]` dan `[254, 10]` |
| Daun atas kiri dan kanan | `[248, 286]` dan `[251, 288]` |
| Daun tengah kiri dan kanan | `[246, 395]` dan `[254, 352]` |
| Sambungan ujung daun tengah kiri | `[139, 282]` |
| Daun tengah bawah kiri dan kanan | `[247, 493]` dan `[252, 455]` |
| Daun bawah kiri dan kanan | `[246, 585]` dan `[253, 538]` |
| Kontak akar dan sasaran media tanam | `[248, 669]`, `[167, 718]`, `[343, 720]` dan sasaran `[248, 706]` |

Lapisan dasar menyimpan tanah dan akar. Lima potongan batang yang saling bertumpang tindih menopang delapan daun utama, satu ujung daun panjang, dan malai. Bagian batang serta daun yang tertutup direkonstruksi dengan sampel tekstur sekitar. Sepuluh lapisan warna menutupi daun, termasuk bagian bawah yang melekat pada pangkal batang. Ujung daun panjang menerima gerak susulan, sementara malai merespons gerak batang dengan sedikit keterlambatan.

Rekonstruksi netral menghasilkan irisan siluet **100,0000%** pada ambang alfa 5 dan **99,9238%** pada alfa 128 terhadap PNG yang dinormalkan. Selisih mutlak rata-rata RGB pada latar hijau muda adalah 0,8508 dari 255. Metadata `scripts/sorgum-v1-layers.json` menyimpan masker, batas, titik putar, dan hubungan induk untuk setiap tekstur.

## Pemutaran

`idle` bergantian dengan `breeze-left`, `breeze-right`, `wind-gust`, `leaf-flutter`, `sway-wave`, `panicle-sway`, dan `settle`. Kondisi layu bergantian antara `needs-care`, `wilted-breeze`, lalu `needs-care` dan `wilted-leaf-sway`. Setiap segmen berlangsung lima detik. Tanah dan akar tetap berada di titik yang sama, termasuk saat `wind-gust`. Pose istirahat memakai gerak daun kecil.

Saat penyiram miring, cerat mencapai x 279,156 dan y 622,450. Aliran berakhir pada `[337, 739]` dalam koordinat kanvas. Butir pupuk bergerak dari x 417,755 dan y 636,454 ke `[352, 737]`. Tampilan hijau pulih hanya saat hasil perawatan berstatus normal. Gambar layu katalog dan pose tetap menampilkan kondisi yang sesuai saat paket gagal atau ketika pengurangan gerak aktif.

Paket 37 berkas berukuran **395.512 byte**. Unduhan runtime mentah termasuk gambar normal cadangan adalah 384.856 byte. Pemeriksaan mencakup 10.323 pose pada berbagai klip dan transisi. Batas luar tekstur tampak bergerak di x 49,455–613,968 dan y 25,021–791 dalam kanvas. Lihat [sistem bersama](botanical-animation-system.md) untuk penempatan prop, logika kondisi, dan pembuatan ulang.

Rekaman Edge 390 × 844 mencakup 71,1 detik normal dan 21,2 detik layu. Median interval frame adalah 16,7 ms pada keduanya, dengan persentil ke-95 sebesar 17,0 dan 17,4 ms. Matriks akar tetap sama pada semua sampel. Rekaman perawatan memperlihatkan pemulihan bertahap dan penyiraman yang berakhir dalam kondisi layu.

Pratinjau admin tersedia di `/admin/pet-animation-preview?species=sorgum`. Materi tinjauan lokal ada di `.artifacts/pet-animation/sorgum-v1/`.
