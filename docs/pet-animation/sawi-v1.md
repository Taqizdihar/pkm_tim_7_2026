# Sawi V1.0

Sawi (`sawi`, `tunas`, kategori `sayuran`) memakai ilustrasi katalog yang sama untuk gambar statis dan sebagai sumber rig. Bentuk roset mempertahankan helaian lebar, urat utama, tangkai tebal, serta susunan daun depan dan belakang yang tampak pada gambar asli.

| Sumber | Dimensi | Ukuran | SHA-256 |
| --- | --- | --- | --- |
| `public/assets/generated/sawi.png` | 1230 × 1278 | 1.897.512 B | `615180693c53f43279c19dedfb1fe71a67a58837cd8607fdb42daad66dd5e214` |
| `public/assets/generated/sawi.webp` | 512 × 532 | 68.892 B | `8047dced9b5f2a805eb2fad8cc20f66e844553aa075a3c277d7be87342257cc3` |

Ekstraksi menormalkan PNG ke 512 × 532. Batas alfa ≥5 pada PNG asli ialah `[15, 15, 1217, 1263]`, dan pada WebP ialah `[7, 7, 506, 526]`. Koordinat batas kanan dan bawah bersifat eksklusif. Kanvas animasi 704 × 616 menempatkan gambar pada `[96, 41]`.

## Anatomi roset

Media tanam, akar, dan pangkal `[251, 397]` tetap di tempat. Enam tangkai berpangkal pada mahkota basal dan membawa masing-masing satu helaian utuh. Dua rumpun kecil di sela helaian mengikuti tangkai penyangganya sebagai kelompok. Mahkota menutup pangkal tangkai pada urutan gambar teratas. Seluruh paket memakai 32 lapisan, termasuk 16 lapisan anatomi, 10 lapisan warna layu, satu simpul penempatan, dan lima lapisan properti perawatan.

| Bagian | Pangkal tangkai | Sambungan helaian | Penanda ujung helaian |
| --- | --- | --- | --- |
| Tengah belakang | `[245, 393]` | `[252, 171]` | `[269, 12]` |
| Kiri belakang | `[241, 394]` | `[139, 145]` | `[68, 60]` |
| Kanan belakang | `[256, 395]` | `[355, 188]` | `[472, 77]` |
| Kiri luar | `[237, 395]` | `[153, 224]` | `[17, 202]` |
| Kanan luar | `[266, 394]` | `[344, 281]` | `[474, 341]` |
| Tengah depan | `[252, 395]` | `[267, 237]` | `[314, 137]` |

Penanda akar berada di `[252, 410]`, `[232, 415]`, dan `[271, 416]`. Titik sasaran media tanam berada di `[247, 432]`. Kedua gambar pada setiap sambungan tangkai dan helaian memiliki cakupan alfa fisik di pivot. Metadata juga menyimpan sampel sepanjang setiap tulang utama daun. Lihat [geometri dan inventaris lapisan](../../scripts/sawi-v1-layers.json).

## Ekstraksi dan area yang tertutup

Kontur tiap helaian mengikuti tepi yang tampak. Titik tulang daun dan lajur tangkai memberikan arah bagi area yang tertutup helaian di depannya. Ekstraktor menyimpan piksel tampak pada satu pemilik gambar dan mengisi bagian yang tertutup menggunakan sampel di sekitar kontur serta pantulan lokal pada tulang daun. Cadangan di belakang daun silang memperpanjang helaian tengah dan kiri yang sebagian tersembunyi. Bentuk tangkai berlanjut dari mahkota melalui area yang tertutup tajuk. Kedua rumpun kecil mempertahankan bagian daun yang bergerak bersama.

Pada pemeriksaan pose layu awal, secuil tepi terlihat terpisah dari daun kiri luar. Ekstraktor menempatkan piksel di sekitar `[143, 208]`–`[156, 219]` pada helaian kiri luar, sehingga tepi itu mengikuti helaian yang sama ketika merunduk. Di sisi kanan, piksel pada persilangan di sekitar `[297, 291]`–`[307, 311]` mengikuti tangkai kanan luar. Kedua koreksi mempertahankan warna sumber di pose netral.

Peta pemilik piksel, perbandingan netral terhadap sumber, peta sambungan, tampilan tiap tekstur, dan peta area hasil rekonstruksi tersedia di `.artifacts/pet-animation/sawi-v1/`. Siluet netral memiliki IoU 1,0 pada ambang alfa 5 dan 128, dengan selisih mutlak RGB rata-rata 1,5417 dari 255. Area tersembunyi mengambil warna dari ilustrasi asli, sehingga gerak dapat membuka permukaan yang sesuai dengan warna dan pola serat setempat.

## Gerak dan perawatan

Setiap segmen otomatis berlangsung lima detik. `idle` bergantian dengan `breeze-left`, `breeze-right`, `wind-gust`, `leaf-flutter`, `sway-wave`, `rosette-sway`, dan `settle`. Pada ayunan roset, tangkai luar membuka perlahan, helaian menyusul, lalu semua kembali tenang. Gerak berasal dari rotasi di pangkal tangkai dan sambungan helaian. Pola urat pada helaian lebar tetap utuh sepanjang gerak.

Status layu menjalankan `needs-care`, `wilted-breeze`, `needs-care`, dan `wilted-leaf-sway` secara bergantian. Daun luar lebih menunduk dan warnanya beralih ke kuning-hijau, sedangkan daun pusat tetap lebih tegak. Lapisan layu memakai gambar dan pivot yang sama dengan pasangan normalnya. Cadangan `wilted.webp` dirender dari susunan layu yang sama.

`siram`, `beri_pupuk`, dan `cek_cahaya` memakai properti dan cue audio bersama. Pada kanvas, cerat penyiram berada di `[273.156, 409.450]` saat aliran mencapai `[336, 474]`. Butiran pupuk bergerak dari `[416.755, 402.454]` ke `[351, 472]`. Klip `-recover` mulai dari kondisi layu dan mengangkat helaian serta mengembalikan warna setelah API mengonfirmasi kondisi `normal`. Klip `-wilted` menampilkan aksi dan kembali ke keadaan layu. **Elus** memberi respons virtual tanpa catatan perawatan. Satu gambar mewakili satu Pet kelompok dengan jumlah `tanaman` dari catatan.

## Pembuatan dan tinjauan

```sh
python scripts/extract-sawi-v1.py
node scripts/build-sawi-v1.mjs
```

Paket memakai builder, renderer, dan pengendali perawatan yang sama dengan tanaman lain. Pratinjau admin tersedia di `/admin/pet-animation-preview?species=sawi`, dengan penanda mahkota basal, rantai tangkai, lintasan helaian, dan kontak properti. Lihat [sistem animasi botani](botanical-animation-system.md).

Paket berisi 38 berkas dengan total 527.047 byte. Manifest dan aset yang dimuat untuk adegan normal berjumlah 412.905 byte termasuk gambar cadangan normal. Pemeriksaan rig mencakup 10.206 sampel pose dan 590 sampel kontak perawatan. Posisi akar tetap, seluruh tekstur berada dalam kanvas, dan selisih antara sambungan serta kontak terukur berada di bawah 10⁻¹² piksel pada perhitungan matriks.

Tinjauan visual di Edge desktop mencakup 58 pose dari seluruh 23 klip di pratinjau admin. Rekaman fixture anggota pada 390 × 844 menunjukkan rangkaian normal 71,1 detik dan layu 21,2 detik. Median interval frame 16,7 ms pada kedua rangkaian. Persentil ke-95 tercatat 49,9 ms pada rangkaian normal ketika proses verifikasi lain juga berjalan, dan 17,7 ms pada rangkaian layu. Matriks akar tetap sama sepanjang kedua rekaman. Performa, sentuhan, dan audio pada ponsel fisik masih perlu diuji.
