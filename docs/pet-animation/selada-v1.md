# Selada V1.0

Selada (`selada`, `tunas`, kategori `sayuran`) memakai ilustrasi katalog sebagai acuan bentuk, urat daun, warna, akar, dan media tanam. Rosetnya lebih rapat daripada Sawi. Tangkai luar tersembunyi di bawah helaian depan, sementara sebagian besar daun di tengah berbagi satu lapisan agar tepi yang keriting tetap mengikuti helaian asalnya.

| Sumber | Dimensi | Ukuran | SHA-256 |
| --- | --- | --- | --- |
| `public/assets/generated/selada.png` | 1312 × 1199 | 1.821.967 B | `bfd544f33c7bb2b776d4689d325f6d8e0ec8c0b0d138bc20b256a152da788d90` |
| `public/assets/generated/selada.webp` | 512 × 468 | 53.938 B | `de061136f4dd681deaa3a34f0ba32dc74d035cc699d3a3f731763f3b67f2e39b` |

PNG dinormalkan ke 512 × 468 piksel untuk penelusuran kontur dan ekstraksi. Batas alfa ≥5 pada PNG adalah `[51, 29, 1261, 1170]` dan pada WebP `[20, 12, 492, 456]`. Nilai batas kanan dan bawah bersifat eksklusif. Kanvas 704 × 568 menempatkan ilustrasi pada `[96, 46]`.

## Anatomi dan rekonstruksi

Akar, media tanam, serta mahkota basal `[245, 357]` memakai lapisan tetap. Kontak akar diukur pada `[228, 370]`, `[245, 373]`, dan `[260, 372]`. Sasaran media tanam berada pada `[236, 402]`.

| Bagian | Pangkal | Sambungan helaian | Ujung helaian |
| --- | --- | --- | --- |
| Daun kiri luar | `[235, 354]` | `[197, 285]` | `[30, 250]` |
| Daun kanan luar | `[255, 354]` | `[356, 211]` | `[485, 211]` |
| Tajuk tengah belakang | `[244, 354]` | Menyatu dalam kelompok | `[337, 34]` |
| Daun belakang kiri | `[232, 354]` | Menyatu dalam kelompok | `[101, 86]` |
| Daun belakang kanan | `[255, 354]` | Menyatu dalam kelompok | `[397, 96]` |
| Tajuk pusat dan depan | `[246, 354]` | Menyatu dalam kelompok | `[347, 150]` |

Pangkal daun dan tulang utama dicatat dalam [geometri dan inventaris lapisan](../../scripts/selada-v1-layers.json). Posisi sambungan dalam bagian yang tertutup mengikuti kelanjutan arah tulang daun dan pangkal roset. Kedua tangkai luar yang tertutup direkonstruksi menggunakan warna dari helaian masing-masing. Lapisan anatomi memiliki alfa yang bertumpuk di sambungan tekstur agar tangkai dan helaian tetap terhubung saat berputar.

Lapisan depan memiliki prioritas untuk piksel sumber yang terlihat. Kontur yang tersembunyi mengambil warna dari area terang dan gelap milik helaian yang sama melalui sampel tepi, pantulan lokal di sekitar tulang daun, dan cuplikan tekstur untuk bagian cadangan yang lebih dalam. Perpanjangan di sisi kiri berada di belakang daun luar agar area dalam yang bertumpuk tetap terisi saat daun merunduk. Takik yang terlihat pada sisi terluar mengikuti alfa sumber.

Rig berisi 24 lapisan, terdiri dari 10 lapisan anatomi, delapan lapisan warna layu, satu simpul penempatan, dan lima lapisan properti. Pada keadaan layu, kedelapan overlay mengikuti pivot, alfa, dan posisi gambar pasangannya. `wilted.webp` menampilkan pose dan warna layu dari susunan yang sama. Gambar WebP katalog menjadi pratinjau normal saat animasi dinonaktifkan.

## Gerak dan perawatan

Perilaku normal bergantian antara `idle` dan `breeze-left`, `breeze-right`, `wind-gust`, `leaf-flutter`, `sway-wave`, `rosette-sway`, serta `settle`. Setiap segmen berlangsung lima detik. Dalam ayunan roset, tangkai luar mulai bergerak lebih dulu dan helaian menyusul 106–108 ms kemudian. Saat `idle`, amplitudo rotasi lokal tangkai luar 0,91–1,06°, helaian luar 1,49–1,63°, dan tajuk pusat 0,30°. Saat layu, daun luar merunduk dari pangkal tangkai dan sambungan helaian, sedangkan pusat yang rapat tetap lebih tegak.

Urutan layu menjalankan `needs-care`, `wilted-breeze`, `needs-care`, dan `wilted-leaf-sway`. `rest` memakai gerakan rendah. Pada kondisi layu, ujung helaian luar beralih ke kuning-hijau kecokelatan dan gerak mengecil. Warna media tanam dan akar tetap mengikuti sumber.

Aksi `siram`, `beri_pupuk`, dan `cek_cahaya` memakai properti dan audio botani bersama. Pada koordinat kanvas, cerat penyiram mencapai `[247.156, 397.450]` dan air mendarat di `[325, 449]`. Butiran pupuk bergerak dari `[405.755, 395.454]` ke `[340, 447]`. Untuk aksi berhasil, hasil API menentukan apakah tanaman tetap layu atau kembali ke gerakan dan warna normal melalui klip `-recover`. Elus memberi gerak virtual pada daun luar dan respons lebih kecil pada tajuk, tanpa mencatat perawatan.

## Pembuatan dan tinjauan

Ekstraksi memerlukan Python dengan Pillow.

```sh
python scripts/extract-selada-v1.py
node scripts/build-selada-v1.mjs
```

Pratinjau admin tersedia di `/admin/pet-animation-preview?species=selada`. Penanda diagnostik memakai koordinat Selada untuk menampilkan pangkal, titik kontak akar, rantai tangkai, lintasan ujung helaian, dan sasaran properti. Peta pemilik piksel, kontak akar, area tersembunyi dan kontak tekstur berasal dari ekstraktor. Cuplikan kontras dan rekaman renderer disimpan di `.artifacts/pet-animation/selada-v1/`.

Pengujian dinamis mencakup 5.488 pose, sembilan sambungan anatomi, dan enam lintasan tulang daun. Alfa tekstur normal dan overlay layu sejajar, dan masing-masing helaian luar memiliki satu komponen tersambung pada ambang alfa 64. Selisih maksimum terukur pada sambungan berada di bawah 10⁻¹² piksel. Irisan siluet netral dengan sumber memiliki IoU 1,0 pada ambang alfa 5 dan 128, dengan selisih mutlak RGB rata-rata 1,7943 dari 255.

Paket berisi 30 berkas dengan total 460.610 byte. Gabungan 27 tekstur lapisan, variasi layu, dan properti berukuran 266.752 byte.
