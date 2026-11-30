# Melon V1.0

Melon memakai rig sulur berbuah untuk spesies `melon`, tipe Pet `tunas`, dan kategori `buah`. Pose sumber menampilkan satu buah dengan kulit berjaring yang bertumpu di tanah. Kanvas 704 × 470 menempatkan ilustrasi pada `[96, 61]`. Satu ilustrasi mewakili satu Pet, termasuk kelompok yang menampilkan jumlah tanaman dari catatan anggota.

| Sumber | Dimensi | Ukuran | SHA-256 |
| --- | --- | --- | --- |
| `public/assets/generated/melon.png` | 1536 × 1024 | 2.826.486 B | `1c6fc5711ae2444a3899d908b9ac7a174e9c9979ec1eb8720db277aa6be5ccbc` |
| `public/assets/generated/melon.webp` | 512 × 341 | 60.196 B | `178372e04583dd270f91af0535776f0a23ac93ab6f12ba61d06cdb0161bca67c` |

Ekstraksi memakai PNG yang dinormalkan ke 512 × 341. Batas alfa ≥5 berukuran `[43, 14, 1501, 1001]` pada PNG asli dan `[14, 4, 501, 333]` pada WebP, dengan batas kanan dan bawah eksklusif. Peta alfa kedua sumber memperlihatkan potongan daun, sulur, buah, dan tanah di atas transparansi. Bagian hijau lembut di belakang rangka batang adalah daun yang bertumpuk. Alfa 1–4 di sekitar potongan dibersihkan pada tekstur turunan. Histogram alfa sumber dan pemilik tiap bagian tercatat di [geometri Melon](../../scripts/melon-v1-layers.json).

## Titik sambung

| Titik | Koordinat gambar 512 × 341 |
| --- | --- |
| Kontak akar | `[224, 295]`, `[232, 294]` |
| Tumpuan cabang kiri dan atas | `[227, 280]`, `[292, 146]` |
| Simpang cabang kiri dan kanan | `[123, 260]`, `[410, 192]` |
| Bunga utama dan bunga kiri | `[214, 153]`, `[81, 215]` |
| Sulur atas | pangkal `[345, 150]`, ujung `[312, 143]` |
| Sulur kanan | pangkal `[453, 160]`, ujung `[489, 178]` |
| Tangkai buah | sambungan batang `[339, 154]`, sambungan buah `[338, 173]` |
| Buah | pusat `[336, 237]`, kontak tanah `[335, 304]` |
| Sasaran media tanam | `[220, 303]` |

`soil-root` menyangga `fruit-support-region` dan `fruit-melon`. Pangkal sulur, bagian batang tempat tangkai buah melekat, tangkai buah, dan buah tetap pada posenya. Tekstur batang dan tangkai saling menutup di sambungan atas. Tekstur tangkai dan buah juga saling menutup di sambungan bawah. Bayangan dan kontak buah tampak pada posisi yang sama selama ayunan angin, perawatan, dan pemulihan. Cabang kiri, kiri atas, atas, dan kanan berputar di titik sambungnya. Daun utama, dua bunga, dan sulur atas dan kanan mengikuti penyangga masing-masing.

Kontur yang dianimasikan mengikuti jaringan pada sumber, termasuk lekuk, urat, dan pangkal daun. Daun kecil yang bertumpuk di belakang bunga mengikuti cabang kiri atas. Daun kecil di ujung kanan ikut cabang kanan. Sulur tipis di sisi kiri ikut tangkai bunga kiri dan sulur kecil di dekat daun kiri atas ikut cabangnya. Masker di persilangan memisahkan kulit buah dari daun belakang, tanah dari sulur kiri, serta kelopak kuning dari daun belakang bunga. Bagian tertutup direkonstruksi dari sampel jaringan yang sama, di sepanjang batang atau di sekitar tulang daun. Lapisan tanah berisi media tanam dan tidak membawa salinan tanaman.

Paket memakai 19 tekstur anatomi, tujuh tekstur warna layu yang berbagi alfa dengan helaian asal, lima properti perawatan, dan satu simpul penempatan. Perbandingan netral dengan PNG yang dibersihkan menghasilkan nilai IoU 1,0 pada alfa 5 dan 128. Selisih mutlak RGB rata-rata adalah 2,14 dari 255 pada latar habitat. Ada 19 sambungan bertekstur terukur, termasuk kedua ujung tangkai buah.

## Putaran gerak dan perawatan

Segmen lima detik bergantian antara `idle` dan `breeze-left`, `breeze-right`, `wind-gust`, `leaf-flutter`, `sway-wave`, `vine-sway`, dan `settle`. Pada `vine-sway`, cabang kiri memberi awalan, cabang atas dan kanan menyusul, kemudian daun, bunga, dan sulur bergerak dengan jeda berbeda. Ayunan diperkuat di ujung yang lentur. Pada gerak tenang, amplitudo lokal cabang sekitar 0,54–0,72° dan daun utama sekitar 1,18–1,65°. `wind-gust` mencapai simpangan lokal sekitar 4,2° pada daun atas sebelum mengikuti ayunan cabang. Putaran otomatis memakai jalur pemutaran botani yang senyap.

`needs-care` bergantian dengan `wilted-breeze` dan `wilted-leaf-sway`. Daun utama merunduk dan bergeser ke kuning-hijau dengan sedikit warna hangat di sekitar ujungnya. Bunga, kulit buah, dan tanah menggunakan warna aslinya. `wilted.webp` dibuat dari pose layu yang sama dan tersedia saat pengurangan gerak aktif. `rest` memakai ayunan ringan.

Pada kanvas logis, cerat penyiram di `[251.16, 302.45]` mengarahkan air ke `[309, 365]`. Wadah pupuk diangkat di atas dan ke kiri buah sehingga butiran keluar dari `[339.75, 214.45]` menuju `[324, 363]`. Cek cahaya memberi kilas hangat di tajuk. Klip perawatan memulihkan warna dan postur hanya setelah respons perawatan mengonfirmasi status `normal`. Aksi yang masih menghasilkan status `wilted` kembali ke pose layu setelah umpan balik. **Elus** menggerakkan daun dan cabang sebagai respons virtual.

## Pembuatan dan tinjauan

```sh
python scripts/extract-melon-v1.py
node scripts/build-melon-v1.mjs
```

Pratinjau di `/admin/pet-animation-preview?species=melon` menampilkan lintasan daun dan titik sambung yang ditransformasikan bersama rig. Mode simulasi memakai jalur pemutaran anggota. Peta alfa, pemilik tekstur, rekonstruksi, titik kontak dan cuplikan produksi berada di `.artifacts/pet-animation/melon-v1/`. Paket terdiri dari 38 berkas dengan total 437.368 byte. Tekstur normal, manifest, dan gambar cadangan normal berjumlah 250.978 byte.

Pemeriksaan di Edge mendekode tekstur dan menguji 6.155 pose untuk 19 sambungan, tujuh tulang daun, dan sembilan sampel di bawah kulit buah. Buah mempertahankan matriks netralnya di semua pose, dengan alfa bersama di kedua ujung tangkai dan di pijakan tanah. Bukti `parity/playback.json` membandingkan lapisan aktual pada simulasi admin, Beranda, detail, dan perawatan anggota. Rekaman dan pengamatan waktu bingkai tercatat dalam [hasil verifikasi botani](botanical-animation-system.md#selada-dan-melon-v10).

Untuk buah yang bertumpu pada tanah seperti ilustrasi ini, pola yang dapat dipakai ulang adalah menempatkan pangkal, titik dukung buah, tangkai, dan buah pada hierarki stasioner. Gerak cabang dan organ lentur dimulai di luar titik dukung tersebut. Pada ilustrasi Semangka di masa depan, ukur dulu apakah buah bertumpu langsung pada tanah dan cari jaringan yang benar di kedua ujung tangkai. Untuk Cabai, susunan buah yang menggantung memerlukan pengukuran gerak relatif terhadap cabang penyangga.
