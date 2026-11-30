# Animasi Sorgum V1.1

Pada V1.0, poligon pemisah malai menangkap tepi daun kanan atas. Piksel tersebut berimpit pada pose netral, lalu ikut rotasi malai saat daun bergerak menjauh. Audit menemukan serpihan 46 piksel pada `wind-gust` 2.000 ms, 45 piksel pada `panicle-sway` 1.000 ms, serta serpihan yang sama pada pose layu dan perawatan. Tangkai utama malai masih terlihat menyambung dalam enam pose yang diperbesar. [Audit 23 klip](botanical-v1-audit.md)

V1.1 memindahkan 90 piksel alfa dari `panicle` ke `leaf-upper-right`, termasuk 26 piksel dengan alfa minimal 120. Poligon potong mengikuti ruang kosong antara malai dan daun dalam gambar sumber 512 × 768. Daun menerima warna dan alfa asli di tepi itu. Varian layu memakai kembali maskernya dan palet layu katalog. Tiga tekstur tersebut disandikan ulang. Pratinjau paket dihitung ulang dan 32 WEBP lainnya disalin byte demi byte.

| Lapisan | Induk yang menggerakkan lapisan | Pivot sumber | Batas sumber `[x,y,lebar,tinggi]` |
| --- | --- | --- | --- |
| `panicle` | `stem-top` | `[251,232]` | `[184,6,140,236]` |
| `leaf-upper-right` | `stem-top` | `[251,288]` | `[251,175,147,121]` |
| `leaf-upper-right-wilted` | `leaf-upper-right` | `[251,288]` | `[251,175,147,121]` |

Masker yang dipindahkan memiliki batas sumber `[270,184,295,210]` dengan sisi kanan dan bawah eksklusif. Batas lapisan dan pivot di atas identik pada V1.0 dan V1.1. Perubahan kepemilikan membuat tepi bergerak bersama daun. Pose netral V1.1 menghasilkan IoU siluet 1,000000 pada alfa minimal 5 dan 0,999238 pada alfa minimal 128 terhadap PNG sumber yang dinormalkan.

Manifest V1.1 sama dengan V1.0 setelah mengabaikan kolom versi. Ke-23 klip menggunakan koreografi, siklus 70/20 detik, media tanam, suara, dan properti V1.0. Tampilan anggota memilih V1.1, dan admin dapat memeriksa kedua versi. Gambar katalog layu tetap merupakan cadangan Sorgum. Paket V1.1 berisi 37 berkas dengan ukuran 395.630 byte.

Metadata `scripts/sorgum-v1.1-layers.json` menyimpan poligon perbaikan, tujuh sambungan terukur, dan titik tulang tiga daun. Tinjauan lokal tersedia di `.artifacts/pet-animation/sorgum-v1.1/`. Sumber asli dan checksum tercatat di [dokumentasi V1.0](sorgum-v1.md).

Pada 266 pose Edge dengan waktu yang sama, seluruh matriks dan opasitas SVG sama antarpaket. Pemeriksaan komponen gambar menemukan serpihan kecil di bawah malai pada 126 pose V1.0 dan nol pose V1.1. Pemeriksaan pengontrol mencakup 10.325 pose pada selang 20 ms, titik perubahan gerak, dan siklus otomatis. Batas tekstur yang terlihat adalah x 49,455–613,968 dan y 25,021–791 pada kanvas 704 × 840. Matriks akar tetap pada `[1,0,0,1,96,32]` di seluruh sampel.

## Membangun paket

```sh
python scripts/extract-sorgum-v11.py
node scripts/build-sorgum-v11.mjs
```
