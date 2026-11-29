# Ayam Petelur V1

Ayam Petelur (`petelur`, kategori Ayam) adalah satu-satunya paket animasi pilot. Setelah masuk sebagai administrator, buka **Pratinjau Animasi Pet** di CMS atau `/admin/pet-animation-preview`. Halaman itu memuat gambar asli, susunan lapisan dalam pose netral, dan renderer yang dipakai anggota. Pilih klip, kecepatan, suara, atau lapisan. Titik putar dan garis induk dapat ditampilkan saat gerak berjalan. **Reset pose** mengembalikan susunan netral. Di editor katalog, **Visual dan Animasi** menunjukkan versi, klip, dan kecocokan gambar normal yang dipilih.

## Sumber dan rekonstruksi

| Sumber dalam `public/assets/generated/` | Ukuran | Bita | SHA-256 |
| --- | ---: | ---: | --- |
| `ayam-petelur.png` | 1312 × 1199 | 1.693.374 | `3bad98fd78a43a61b30e80d9ff0fcf88161db8da71ad7460c4df7b205f5f37be` |
| `ayam-petelur.webp` | 512 × 468 | 54.786 | `bbc34ac62ebc66cd0a8bf0ca251ca55eaf86dd0a7df9f36380364db50dcba14f` |

Kedua gambar memiliki pose sisi yang sama dengan paruh mengarah ke kanan. PNG menyimpan helai bulu dan tekstur jerami lebih tajam. PNG juga mempunyai residu alpha rendah di luar siluet. Masker mengikuti tepi bulu dan bidang kaki, membuang residu di ruang kosong, serta menjaga piksel semitransparan pada tepi asli. Pencahayaan atas-kiri dan palet cokelat keemasan, merah hangat, serta krem dipertahankan.

Ekstraksi memakai Pillow dengan masker poligon bertepi lembut dan potongan WebP yang dibatasi alpha. Adegan 768 × 702 piksel mewarisi proporsi PNG. Kloning tekstur lokal mengisi bulu yang tertutup di bawah sayap dan sambungan leher. Bentuk leher menunduk mendapat masker tambahan yang tetap memakai tekstur sumber. Bulu di sambungan kepala, tepi rahang, pangkal ekor dan bagian paha yang tertutup diperpanjang seperlunya. Jejak kaki pada jerami dibersihkan dan area yang baru terlihat diisi tekstur jerami setempat. Kelopak, bayangan lunak, pakan, wadah air dan tiangnya dibuat secara prosedural dalam skrip. Semua artwork tambahan berasal dari sumber atau gambar prosedural lokal.

### Rig

`bounds` menyimpan `[x, y, lebar, tinggi]` potongan dalam piksel adegan dari kiri atas. `pivot` memakai koordinat yang sama. Transformasi lapisan di sekitar titik putar diwarisi oleh turunannya. Urutan gambar mengikuti `zIndex` terlepas dari hubungan induk. Nilai dan batas raster aktual ada di [manifest V1](../../public/assets/pets/petelur/v1/manifest.json).

| Lapisan | Sambungan | Titik putar utama |
| --- | --- | --- |
| `torso` → `body` | Pusat tubuh dan panggul | (337, 485) |
| `body` → `tail` | Pangkal bulu ekor | (207, 249) |
| `body` → `wing-near` | Bahu sayap yang terlihat | (347, 257) |
| `body` → `neck` → `head` | Dada, lalu pangkal kepala | (480, 228), (513, 110) |
| `head` → `eye`, `beak-lower` | Mata dan engsel paruh | (544, 77), (566, 97) |
| `torso` → paha, tulang kaki, telapak dekat | Pinggul, hock, pangkal jari | (261, 485), (262, 535), (241, 619) |
| `torso` → paha, tulang kaki, telapak jauh | Pinggul, hock, pangkal jari | (355, 487), (350, 537), (371, 614) |
| Lapisan adegan | Telur, jerami, bayangan, wadah sementara | Ditambatkan ke kanvas |

Jengger, pial, dan paruh atas tetap berada di tekstur kepala. Mata memiliki varian asli, setengah, dan tertutup. Kaki tetap berpijak saat badan bernapas. Telur dan jerami tidak mengikuti gerak tubuh. Wadah pakan dan air muncul pada ketinggian yang dapat dijangkau paruh dari pose sumber.

Komposit netral memiliki persinggungan siluet 99,36% (IoU pada alpha ≥128) dengan PNG yang diskalakan ke kanvas. Selisih absolut rata-rata kanal RGB di area subjek adalah 3,49 / 3,01 / 4,74 dari 255 pada latar krem. Perubahan tampak terutama di sambungan leher dan jerami sekitar jari kaki. Bentuk, arah, warna, dan posisi utama tetap mudah dibandingkan dengan sumber.

### Kelayakan gambar asal

| Bagian | Hasil pilot |
| --- | --- |
| Kepala, jengger, dan pial | Cocok untuk miring dan menoleh kecil. Sudut depan atau belakang memerlukan gambar pose lain. |
| Mata dan paruh | Kelopak serta rahang perlu retus lokal. Kedip dan buka paruh pendek cukup untuk ukuran kartu habitat. |
| Dada, leher dan ekor | Punggung dan ekor cocok untuk ayunan kecil. Tekstur bawah sayap dan varian leher menunduk diperlukan saat makan dan minum. |
| Sayap | Bahu mendukung regangan pendek dengan sayap terlipat. Kepakan penuh memerlukan sayap terbuka dengan perspektif dan pencahayaan yang serasi. |
| Kaki | Pose samping mendukung dua gerakan angkat-tapak dalam ruang kecil. Siklus berjalan membutuhkan referensi kaki dan badan pada beberapa pose. |
| Telur dan jerami | Cocok sebagai latar tetap. Telur merupakan bagian ilustrasi. |

## Gerak dan suara

| Klip | Perilaku | Isyarat audio |
| --- | --- | --- |
| `idle`, `blink`, `look-around` | Napas, kedip 215 ms, dan perubahan arah pandang kecil | Hening |
| `petting` | Kepala merendah dan mata terpejam sesaat | Kotek pendek dan lembut, disintesis |
| `feed` | Turun ke pakan dan tiga patukan | Gesekan butir dan ketukan pada kontak |
| `drink` | Paruh menyentuh air, lalu kepala terangkat untuk menelan | Percik pendek |
| `clean` | Sayap dan ekor merapikan bulu setelah catatan kebersihan tersimpan | Sapuan lembut |
| `wing-flap`, `tail-sway`, `small-step` | Regangan bahu, ayunan ekor, dan langkah di tempat | Gesek bulu dan dua ketukan tapak |
| `rest`, `needs-care` | Postur turun dan napas melambat. `sick` tampil sebagai kebutuhan perawatan virtual. | Hening |

Gerak memakai interpolasi keyframe dan transisi 170 ms dari pose saat ini. Aksi satu kali kembali ke status persisten terakhir. Aksi perawatan memiliki prioritas di atas **Elus**. Setiap renderer memiliki keadaan putar sendiri, sedangkan manifest yang tervalidasi dan tekstur dipakai bersama. Kontrol jeda menghentikan waktu klip. Renderer juga menjeda di luar layar, ketika tab tersembunyi, atau ketika dialog menutupi kartu. Preferensi pengurangan gerak menampilkan pose netral.

Isyarat audio memakai osilator beramplop dan noise yang difilter, melalui `AudioContext` yang juga dipakai efek aplikasi lain. Suara membutuhkan interaksi pengguna dan mengikuti preferensi anggota. Kanal membatasi suara yang bertumpuk. Membatalkan klip, menjeda, atau mematikan suara menghentikan suara aktif dan isyarat berikutnya. Semua suara adalah sintesis, dengan ukuran aset audio 0 bita.

## Integrasi anggota

- **Elus** berada di luar tombol detail gambar. Kontrol mendukung mouse, sentuhan, Enter, dan Space serta memberi gerak dan suara lokal.
- **Rawat** menunggu respons sukses API. DTO membaca `care_actions.code` yang sudah ada. `beri_makan`, `beri_minum`, dan `bersihkan_kandang` dipetakan ke `feed`, `drink`, dan `clean`. ID permintaan dan ID budidaya dari hasil mengarahkan reaksi serta menghindari duplikasi di sesi UI.
- **Rawat Bersama** dapat memperlihatkan satu reaksi untuk Pet Beranda yang termasuk hasil sukses, dengan satu isyarat suara. Satu Pet kelompok memakai satu ilustrasi, dan label jumlah ekor tetap mengikuti rekaman. Ringkasan hasil tetap tampil.
- **Penyelesaian jadwal** memakai kode tindakan dan ID budidaya hasil API. Dialog hasil menunjukkan reaksi untuk ayam terkait. Jadwal yang sudah selesai melewati reaksi.
- Daftar, formulir, arsip, thumbnail, dan spesies lain memakai ilustrasi statis. Gambar katalog pengganti, manifest yang tidak cocok, atau tekstur yang gagal dimuat memakai gambar statis. Ilustrasi bawaan yang kompatibel diidentifikasi melalui slug dan URL gambar normal yang didaftarkan.

## Reproduksi dan paket berikutnya

```sh
python scripts/extract-petelur.py
node scripts/build-petelur-manifest.mjs
python scripts/render-petelur-poses.py
```

Gunakan Python dengan Pillow 11 atau lebih baru. Skrip memakai sumber lokal dan menulis sprite ke `public/assets/pets/petelur/v1/`. Laporan ukuran, segmentasi, contact sheet, exploded view, peta pivot, pose netral, perbandingan sumber, pose aksi dan rekaman pendek tersimpan di `.artifacts/pet-animation/petelur-v1/`. Uji browser menyimpan tangkapan layar produksi ke direktori itu.

Untuk spesies berikutnya, siapkan kanvas sumber dan potongan ber-alpha, lalu daftarkan slug dan URL sumber di `src/features/pets/animation/registry.ts`. Manifest V1 memilih versi aset, renderer, lapisan dan varian, klip loop atau sekali jalan, peta status dan tindakan, waktu transisi, cue audio, dan gambar pose netral. Validator memeriksa versi, batas numerik, jumlah lapisan serta keyframe, path lokal, siklus induk dan referensi. Paket yang valid dimuat ketika presentasi animasinya diperlukan. Pendaftaran paket melalui CMS akan dinilai setelah pilot.

Untuk ikan, pilih ilustrasi tampak sisi dengan sirip yang bisa dipisahkan, lalu simpan air dan bayangan sebagai lapisan habitat. Untuk tanaman, pertahankan arah tumbuh dan beri pivot pada batang atau tangkai. Siapkan pose tambahan untuk perubahan besar pada siluet.

## Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| Paket produksi | 22 simpul rig, 20 tekstur lapisan, 2 varian kelopak, dan 1 gambar netral. WebP 379.178 bita dan manifest 32.522 bita. Total 411.700 bita. |
| Frontend | `npm run lint`, `npm test` (29 tes), dan `npm run build`. |
| Backend | `npm run typecheck`, `npm test` (60 tes), dan `npm run build`. Pengujian memakai fixture dan mock untuk autentikasi, MySQL, Gemini, dan media privat. |
| Ukuran layar browser | 320 × 568, 360 × 800, 390 × 844, 430 × 932, 768 × 1024, 1366 × 768, dan 1440 × 900. Beranda, dialog perawatan, dan pratinjau diperiksa dengan fixture. |
| Alur pilot | Elus dengan keyboard, kegagalan dan ulangi perawatan, makan, minum, bersih, kembali ke status perlu dirawat, Rawat Bersama, jadwal, izin administrator, preferensi pengurangan gerak, aset hilang, dan mode hening. |

Tinjau `comparison.jpg` dan `animation-key-poses.jpg` bersama `feeding-review.gif` di direktori artefak. `asset-size-report.json` menyimpan perbandingan piksel dan ukuran per tekstur. Satu sampel idle dua detik di Edge headless mencatat 120 interval frame, rata-rata 16,84 ms, persentil ke-95 17,1 ms, nol long task, nol pergeseran tata letak, dan sekitar 419 KB transfer paket. Detailnya ada di `browser-performance.json`.

Pada hasil build, pengukuran DevTools dua detik mencatat sekitar 363 ms tugas main thread dan 121 layout SVG saat idle terlihat, lalu sekitar 8 ms dan nol layout saat dijeda. Hasilnya tersimpan di `production-preview-performance.json` sebagai sampel desktop. Pengujian pada ponsel fisik, termasuk kenyamanan level suara dan respons pada perangkat kelas bawah, masih perlu dilakukan. Pengujian pilot tidak memakai akun anggota nyata atau meminta respons Gemini langsung.
