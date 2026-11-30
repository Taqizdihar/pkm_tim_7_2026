# Ayam Petelur Layered 2D V1.1

V1.1 menanggapi temuan pemilik tentang leher yang tampak terlipat saat makan dan minum, gerak yang sulit terlihat di ponsel, serta pose istirahat yang masih tampak berdiri. Karakter ilustrasi dan respons Elus mengikuti versi yang sudah disetujui.

## Temuan V1 dan perbaikan rig

Perbandingan V1 pada 490 ms dan 790 ms untuk makan serta 592 ms dan 902 ms untuk minum memperlihatkan bahu dan badan tetap tegak meskipun kepala sudah menukik. Manifest V1 memutar leher 72–73°, menambah putaran kepala lokal hingga 24°, memampatkan lebar tekstur leher tegak hingga 30%, lalu mencampur dua siluet leher. Perkalian matriks induk dan anak membuat putaran terakumulasi sesuai hierarki. Masalah visual berasal dari distribusi gerak, tekstur yang tertekan, serta peralihan kedua siluet di depan potongan bahu. Penyangga mangkuk tinggi membuat paruh berhenti hampir setinggi dada.

- `torso` menggerakkan badan, sayap, ekor, bahu, dan hierarki kepala. Skala pernapasan pada `body` hanya mengubah tekstur badan. Kaki dan sambungan kepala mengikuti engselnya tanpa ikut terskala oleh napas.
- Pivot leher berpindah dari `[480, 228]` ke `[493, 253]`, lebih dalam di balik bulu dada. Saat mencapai makanan atau minuman, batang badan berputar hingga 27° sambil turun. Leher bergeser ke bawah mengikuti dada hingga 53 px dan berputar lokal hingga 61°. Kepala mengoreksi sudutnya hingga −15° di fase kontak. Kedua skala tekstur leher tetap 1.
- `neck-core.webp` dan `neck-mantle.webp` diambil dari tekstur tegak yang sama. Ekstraktor menyisakan inti di sekitar garis kontur leher yang kontinu dan membuang serpihan merah terpisah. Mantel mengembalikan sisi luar siluet pada posisi tegak. Mantel beralih saat gerak masih dekat posisi tegak dan kedua potongan memakai koordinat serta bulu yang sama. Kepala, sayap, bahu, dada, dan ekor memakai potongan asli.
- Potongan paha dekat dan jauh mendapat pengurangan alfa pada sisi yang dapat terlihat di bawah perut saat hock menekuk. Warna dan pivot paha mengikuti V1. Badan menutupi sebagian besar paha ketika ayam merendah.
- Solver dua ruas menghitung hock dari pivot paha setelah gerak torso dan dari target pergelangan di ruang adegan. Arah tekuk mengikuti anatomi gambar netral. Pada jarak di luar jangkauan normal, solver menyesuaikan panjang kedua ruas dan menjaga sambungan. Saat makan dan minum, kedua target tetap. Langkah, garukan, dan posisi kaki yang terselip memakai trek posisi target tersendiri. Telur, jerami, dan bayangan tetap di ruang adegan.

## Makan, minum, dan istirahat

Adegan memakai 840 × 702 px untuk memberi ruang bagi wadah di samping jerami. Nampan gabah dan mangkuk air digambar pada perspektif dan warna yang mengikuti aset, dengan bayangan tipis di tanah. Keduanya bebas dari hierarki badan. Paruh atas `[613, 105]` pada tekstur kepala menyentuh sasaran berikut dalam ruang adegan.

| Klip | Sasaran | Kontak dan efek suara |
| --- | --- | --- |
| Makan | Gabah `[728, 627]` | 860, 1160, dan 1480 ms |
| Minum | Permukaan air `[736, 611]` | 940 ms |

Makan diawali dengan perhatian pada wadah, lalu condong ke depan, tiga patukan dan pemulihan. Minum menahan paruh sebentar pada permukaan air, kemudian kepala terangkat dan menengadah saat menelan. Klip selesai dengan transisi ke kondisi yang masih berlaku. Tes rig mengambil sampel tiap 20 ms sepanjang kedua klip dan mengukur titik kaki, sambungan hock, sambungan kepala, transformasi latar, serta jarak ujung paruh dari sasaran pada tiap cue.

Pose istirahat menurunkan torso sekitar 130 px, mendekatkan target kaki ke bawah bulu badan, menutup mata, dan mempertahankan napas pelan. Transisi sekitar 580 ms mencakup fase merendah dan berdiri lagi. Kondisi perlu dirawat memakai postur lebih rendah, sayap rileks, serta gerak kepala yang pelan. Keadaan ini merepresentasikan catatan perawatan virtual. Elus mempertahankan pola kepala dan kedipan dengan geseran torso, ayunan ekor, dan efek suara pada 460 ms.

## Gerak saat Pet terlihat

Klip idle dasar berulang selama 5,6 detik. Gerak kecil pada torso, skala napas hingga 2,5%, sudut leher dan kepala, ayunan ekor, penyesuaian sayap, serta kedipan tetap terlihat pada ukuran habitat ponsel. Profil `ambient` merujuk ke klip persisten sebagai kunci dan menetapkan interval aktif, bobot variasi, serta cooldown per variasi.

- `idle` memilih variasi setelah 4,4–9,2 detik waktu tayang. Klip yang tersedia mencakup melihat sekitar, mematuk tanah tanpa wadah, menggaruk dengan satu kaki bertumpu, merapikan bulu, meregangkan sayap terlipat, melangkah di tempat, dan mengayun ekor.
- `needs-care` memilih variasi menoleh dengan intensitas lebih kecil setelah 12,5–22 detik. Istirahat menggunakan napas selama loop.
- Cooldown dan pilihan berbobot mengurangi pengulangan. Fase loop dasar dipertahankan selama variasi berjalan. Perawatan yang sudah dikonfirmasi dan Elus dapat mengambil alih gerak ambient. Perawatan mengambil alih Elus dan kembali ke keadaan persisten terbaru.
- Variasi ambient senyap, termasuk variasi yang memiliki cue saat diputar eksplisit di pratinjau. Pengaturan suara, penggunaan ulang Web Audio, dan pembatalan tetap berlaku. Tampilan Rawat Bersama memakai satu respons suara. Gerak ambient dan Elus hanya berjalan pada klien dan tidak mencatat perawatan.

## Paket dan pembuatan ulang

Dua versi memakai skema yang kompatibel. `plantedFeet`, `ambient`, dan transisi khusus klip bersifat opsional. V1 tetap tersedia untuk perbandingan. Pengguna anggota memuat manifest V1.1 yang menggunakan kembali aset WebP versi V1 melalui jalur bersama yang diperbolehkan validator. Registry memeriksa versi, slug, dan URL ilustrasi. Kegagalan paket V1.1 menampilkan ilustrasi bawaan. Gambar katalog pengganti dan spesies lain tampil statis.

| Paket | WebP unik | Total WebP yang dirujuk | Manifest | Jumlah |
| --- | ---: | ---: | ---: | ---: |
| V1.0 | 23 | 379.178 B | 32.522 B | 411.700 B |
| V1.1 | 23 | 383.978 B | 57.198 B | 441.176 B |

V1.1 menambah enam WebP setempat sebesar 56.210 B. Tujuh belas tekstur dan pratinjau yang dirujuk bersama mencakup 327.768 B, termasuk rekonstruksi netral. Angka tabel memakai berkas mentah dan paket referensi, sehingga transfer HTTP dapat berbeda karena cache dan kompresi. PNG dan WebP ilustrasi asli diverifikasi lewat SHA-256.

```sh
python scripts/extract-petelur-v1.1.py
node scripts/build-petelur-v1.1.mjs
npm test
```

Pillow diperlukan untuk membangun ulang tekstur. `scripts/petelur-v1.1-ambient.mjs` mendefinisikan gerak idle, istirahat, dan variasi. Lihat [dokumentasi V1](petelur-v1.md) untuk baseline dan asal potongan WebP.

## Pemeriksaan pose

Pratinjau admin memakai renderer produksi dan memperlihatkan ilustrasi asli, rekonstruksi netral, serta pilihan V1 atau V1.1. Ukuran adegan, kecepatan, timeline, isolasi lapisan, pivot, dan panduan kontak membantu memeriksa sambungan serta pijakan. Simulasi pratinjau berjalan tanpa mutasi data anggota.

Artefak lokal berada di `.artifacts/pet-animation/petelur-v1.1/`. `baseline-contact.jpg` memuat frame masalah dari manifest V1. `rig-feed-sequence.jpg`, `rig-drink-sequence.jpg`, `rig-rest-entry-sequence.jpg`, dan `rig-rest-exit-sequence.jpg` memakai matriks controller dan solver yang sama dengan renderer. `asset-size-report.json` memuat ukuran per versi.

Tangkapan Edge pada `sequences/` merekam pose dengan renderer SVG pada kedua versi. Kontak pakan, kontak air, idle, fase merendah, dan istirahat juga terekam dari Beranda dan dialog Rawat pada 390 × 844, di `browser/mobile-*.png`. Pada frame yang diperiksa, kontur leher dan dada tetap menyambung, paruh mencapai isi wadah, dan pose duduk menyisakan ujung kaki di bawah bulu. `admin-contact-1440x900.png` mencatat titik putar dan sasaran kontak. Aksi perawatan, Elus dengan keyboard, jeda latar saat dialog terbuka, pengurangan gerak, dan pengganti gambar saat paket gagal memakai fixture browser.

Lembar `browser-feed-comparison.jpg`, `browser-drink-comparison.jpg`, dan `browser-rest-comparison.jpg` merangkum tangkapan kedua versi. GIF lokal memakai matriks rig yang sama untuk memeriksa gerak makan dan minum pada 1× dan 0,5×, siklus idle, dan transisi masuk serta keluar dari pose istirahat. Timeline ambient merekam variasi dalam observasi waktu tayang terkontrol.

`npm run lint`, 38 tes unit, dan `npm run build` lulus. Seluruh 29 tes browser animasi lulus. Ekstraksi ulang pada salinan staging menghasilkan manifest dan enam WebP yang cocok byte demi byte dengan berkas yang dikomit.

Pada sampel dua detik hasil build di Edge headless, 121 interval frame memiliki rata-rata 16,67 ms dan persentil ke-95 17,3 ms. Sampel mencatat nol long task dan nol pergeseran tata letak, dengan 396.053 B transfer HTTP untuk sumber paket. Pengukuran satu sesi tersimpan di `production-performance.json`.

Pemeriksaan fisik pada ponsel anggota masih diperlukan untuk menilai keterbacaan di luar ruangan, konsumsi daya, kelancaran pada perangkat kelas bawah, serta volume dan karakter suara. Rig memakai perspektif sisi ilustrasi sumber. Putaran ke depan dan kepakan dengan sayap terbuka memerlukan pose sumber tambahan.

## Pedoman untuk spesies berikutnya

Gunakan ilustrasi yang sudah disetujui dan sambungan anatomi yang dapat diperiksa melalui timeline. Gerak dasar tanaman dapat berupa ayunan organik yang berkelanjutan, ikan dapat memakai gerak renang dan variasi arah, dan unggas dapat mengoordinasikan kepala, sayap, ekor, kaki, dan postur. Tentukan titik kontak di ruang adegan sebelum menempatkan efek suara. Periksa pose sambungan dan ukuran nyata di tampilan anggota, pertahankan jeda serta pengurangan gerak, dan jadwalkan variasi senyap hanya saat Pet utama terlihat.
