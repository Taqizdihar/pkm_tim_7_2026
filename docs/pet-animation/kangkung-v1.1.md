# Animasi Kangkung V1.1

Pemilik proyek menemukan bagian daun yang tampak terpotong saat **Gerakan rimbun daun** dan **Ayunan bergelombang**. Pada 2.390 ms di `canopy-sway` V1.0, bagian ujung tampak lepas dari `leaf-top-left` dan `shoot-center-upper`. Pada 1.000 ms di `sway-wave`, potongan daun kiri juga terpisah di `shoot-left-rear`. `wind-gust` memperlihatkan masalah serupa saat simpangan membesar. Lihat [audit botani V1.0](botanical-v1-audit.md).

## Kepemilikan tekstur

Kangkung V1.0 membagi tajuk dengan beberapa garis potong spasial. Garis tersebut melintasi daun dan pucuk yang sama, lalu bagian-bagiannya ikut bergerak dengan induk yang berbeda. Salinan sempit dari gambar gabungan menyisakan warna serta bentuk daun depan pada lapisan belakang. Perbedaan rotasi dan fase membuka bagian terpotong itu.

V1.1 memakai 11 tekstur anatomi. Akar dan tanah berada di lapisan tetap. Kelompok tengah menyimpan rumpun yang saling menutupi, sementara dua batang luar memakai kontur batangnya sendiri. Dua cabang kecil kanan ikut bergerak bersama batang kanan. Tujuh bilah daun dipisah mengikuti kontur dari pangkal sampai ujung, termasuk daun belakang kanan yang dulu bergerak menyatu dengan daun tegak di tengah. Lapisan bawah mengikuti urutan tumpang tindih pada sumber.

| Tekstur | Induk | Pivot pada ruang 512 × 560 |
| --- | --- | --- |
| `soil-root` | Kanvas tanaman | `[245, 474]` |
| `shoot-core` | `soil-root` | `[244, 461]` |
| `shoot-left` | `shoot-core` | `[217, 449]` |
| `shoot-right` | `shoot-core` | `[271, 450]` |
| `leaf-rear-right` | `shoot-core` | `[304, 114]` |
| `leaf-top-left` | `shoot-core` | `[184, 116]` |
| `leaf-lower-left` | `shoot-left` | `[179, 285]` |
| `leaf-top-center` | `shoot-core` | `[313, 133]` |
| `leaf-upper-right` | `shoot-core` | `[355, 133]` |
| `leaf-wide-left` | `shoot-core` | `[147, 193]` |
| `leaf-lower-right` | `shoot-right` | `[356, 226]` |

Bagian tersembunyi direkonstruksi di pangkal batang, leher daun, tangkai kecil kanan, dan kelanjutan daun belakang di bawah bilah depan. Warna mengikuti potongan melintang dari batang terdekat dan sampel dari bilah belakang yang sama. Tumpang tindih ditambahkan setempat pada jaringan yang bersambungan. Masker tiap bagian bergerak hanya mempertahankan kontur utama yang tersambung dan antialias tepinya. Lapisan akar mempertahankan butiran dan serat asli. Jalur urat utama dan kontak bertekstur tersimpan dalam `scripts/kangkung-v1.1-layers.json`.

Sepuluh tekstur layu memakai geometri, alfa, dan pivot yang sama dengan pasangan normal. Warna beralih ke kuning-hijau dan sudut daun merunduk. Lima lapisan properti dan transformasi `plant-origin` membawa total manifest ke 27 lapisan. Sumber tetap `public/assets/generated/kangkung.png` dan `kangkung.webp`. Ukuran dan SHA-256 keduanya tercatat di [dokumentasi V1.0](kangkung-v1.md).

Paket berisi 33 berkas dengan total 491.743 byte. Irisan siluet pose netral terhadap sumber adalah 97,63% pada ambang alfa 5 dan 98,20% pada alfa 128. Selisih RGB rata-rata 1,90 dari 255. Uji dekode WebP menemukan alfa kedua sisi sambungan mencapai sedikitnya 252 dalam radius dua piksel dari 10 titik kontak. Ketujuh jalur urat mencapai sedikitnya 250 pada radius yang sama. Kesepuluh pasangan tekstur normal dan layu memiliki masker alfa yang sama.

## Gerak dan pemutaran

`canopy-sway` memakai satu ayunan utama yang melewati arah berlawanan, dengan gerak susulan pada batang luar dan ujung daun. `sway-wave` meneruskan gelombang dari rumpun ke dua batang luar dan bilah daun melalui fase yang bertahap. Hembusan angin tetap menghasilkan lengkung tajuk yang lebar, sedangkan `leaf-flutter` menonjolkan gerak pendek pada tiap bilah. Dua urutan otomatis mempertahankan segmen lima detik. Penyiraman, pupuk, cahaya, dan Elus memakai properti serta cue suara yang sama dengan sistem botani. Pemulihan warna dan postur mengikuti perubahan status yang dikembalikan backend.

Perbandingan renderer pada 2.390 ms di `canopy-sway`, 1.000 dan 2.140 ms di `sway-wave`, serta dua titik simpangan `wind-gust` memperlihatkan bilah tetap menyambung dan kontur tajuk tetap terbaca. Rekaman Beranda di Edge desktop pada 390 × 844 mencakup 71,10 detik normal dan 21,21 detik layu. Setiap segmen mendapat giliran dan matriks akar tetap sama di setiap sampel. Interval frame median 16,7 ms dan persentil ke-95 17,0 ms pada kedua rekaman. Interval terpanjang 133,6 ms dan 133,2 ms selama pengujian desktop berjalan bersamaan.

Pratinjau admin tersedia di `/admin/pet-animation-preview?species=kangkung`. **Inspeksi Animasi** menyediakan kedua versi dengan peta anatomi masing-masing. **Simulasi Tampilan Anggota** mengikuti pilihan paket produksi V1.1. Pembuatan paket V1.1 dari direktori proyek memerlukan Pillow dan dependensi Node proyek.

```sh
python scripts/extract-kangkung-v11.py
node scripts/build-kangkung-v11.mjs
```

Materi tinjauan lokal tersedia di `.artifacts/pet-animation/kangkung-v1.1/`.
