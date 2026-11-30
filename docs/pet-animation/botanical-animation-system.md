# Sistem animasi tanaman

Sorgum V1.1, Kangkung V1.1, Sawi V1.0, Selada V1.0, Melon V1.0, Semangka V1.0, dan Cabai V1.0 memakai renderer SVG berlapis, transformasi hierarkis, dan pengontrol segmen yang juga dipakai oleh paket hewan. Slug katalog dan gambar normal yang disetujui menentukan paket produksi. Anggota melihat satu perwakilan pada Beranda, detail, Rawat, Rawat Bersama, dan konfirmasi Jadwal, dengan jumlah `tanaman` dari catatan Pet. Thumbnail dan formulir tetap statis.

## Rig dan gerak

`plant-origin` menetapkan posisi gambar pada kanvas. `soil-root` memiliki tekstur media tanam dan akar yang tetap. Batang, tunas, dan tangkai mewarisi transformasi di pangkal masing-masing. Daun bergerak pada simpul yang terukur. Sorgum memiliki malai dan ujung daun beruas. Kangkung memakai inti rumpun dan cabang yang membawa daun utuh. Tangkai Sawi berangkat dari pangkal rumpun dengan helaian lebar yang bergerak menyusul tangkainya.

Selada memakai rumpun yang lebih rapat. Helaian luar bergerak mengikuti tangkai, sedangkan helaian yang saling menutupi di bagian dalam bergerak bersama. Melon mempertahankan tekstur jala kulit buah serta sanggaan tanah. Batang penyangga, tangkai buah, dan buah memakai rangkaian sambungan tetap. Cabang yang lentur membawa daun, bunga, dan sulur sesuai titik pangkalnya.

Lapisan layu mengikuti transformasi dan cakupan alfa tekstur hijau. Opasitas lapisan layu dan sudut daun dianimasikan bersama. Setiap paket memakai maksimal 32 lapisan dan memuat 23 klip. Dua profil otomatis memainkan segmen lima detik, dengan siklus normal 70 detik dan siklus layu 20 detik. Hembusan angin punya ancang-ancang, ayunan utama, dan gerak susulan. Gerak otomatis senyap.

### Sambungan saat bergerak

[Audit V1.0](botanical-v1-audit.md) mencatat rekahan Kangkung yang muncul saat potongan dari satu helaian ikut bergerak pada tunas yang berlainan. Contohnya ada pada `canopy-sway` di 2.390 ms dan `sway-wave` di 1.000 ms. Audit juga menemukan potongan daun Sorgum yang salah mengikuti malai. Kedua koreksi memberi setiap tekstur pemilik anatomis yang sesuai.

Untuk memisahkan lapisan baru, tandai urat, pangkal, dan ujung satu helaian di gambar sumber. Rekonstruksi bagian yang tertutup dari warna serta serat anatomi pemiliknya. Tempatkan tumpang tindih pada sambungan yang diukur. Uji fase dan amplitudo dalam pose layu, hembusan terbesar, dan peralihan sebelum menetapkan batas gerak. Kelompokkan anatomi yang saling menutupi rapat bila gerak terpisah membuka sambungan palsu.

## Perawatan dan pemulihan

| Kode backend | Klip dasar | Durasi | Respons |
| --- | --- | ---: | --- |
| `siram` | `water` | 4.200 ms | Penyiram masuk, miring, mengalir ke media tanam, lalu keluar |
| `beri_pupuk` | `fertilize` | 3.580 ms | Wadah miring dan butir jatuh ke media tanam |
| `cek_cahaya` | `sunlight` | 3.130 ms | Cahaya lembut muncul sementara dan tajuk menyesuaikan |
| **Elus** | `petting` | 1.920 ms | Daun dan batang bergerak pendek dengan gerak susulan |

Penyiram, aliran air, wadah pupuk, butir pupuk, dan cahaya dibuat untuk paket ini. Semua prop berada pada koordinat adegan. `scripts/plant-care-props.json` menyimpan pangkal dan ujung efek, titik putar wadah, serta selisih sasaran dari media tanam. Pembangun menghitung posisi cerat sesudah penyiram dimiringkan, lalu menyetel transformasi aliran dari cerat tersebut ke media tanam. Prinsip yang sama dipakai untuk butir pupuk. Varian tekstur aliran memberi gerak dengan jumlah lapisan tetap.

Setelah API mengonfirmasi tindakan, pelacak hanya membuat satu respons untuk Pet yang terpengaruh. Ia membawa kondisi sebelum permintaan dan keadaan yang dikembalikan backend. Klip `-recover` dimulai dari warna dan bentuk layu. Pada penyiraman, pemulihan dimulai 1.460 ms setelah klip berjalan, sesudah air mulai mengalir. Klip `-wilted` memberi respons perawatan sambil mempertahankan ciri layu. Aksi normal memakai klip dasar. Pergantian Pet menghentikan adegan lama. Animasi kembali ke kondisi persisten terakhir ketika klip selesai.

Rawat Bersama dari Beranda memakai Pet yang terlihat jika termasuk dalam hasil perawatan. Dari Pet Saya, sistem memilih tanaman kompatibel pertama di antara Pet yang dipilih dan memeriksa bahwa backend mengembalikan ID tersebut. Dialog menampilkan satu perwakilan dan jumlah tanaman yang tercatat dalam hasil perawatan.

Cue Web Audio mengikuti masuknya aliran, butir pupuk, cahaya, dan gerak Elus. Audio mengikuti preferensi pengguna, pembatasan Rawat Bersama, dan pembatalan saat adegan berganti. Prompt aksi perawatan tetap meminta pengguna mencatat pekerjaan yang sudah dilakukan. Animasi mengambil kondisi dari backend tanpa mengubah efek, indikator, jadwal, atau skema penyimpanan.

## Gambar cadangan dan pratinjau

Gambar katalog yang cocok memilih cadangan menurut status. Sorgum memakai gambar layu katalog. Enam tanaman lainnya memakai gambar layu dari paket produksi ketika katalog belum menyediakan versi layu. Penggantian gambar normal di katalog mempertahankan gambar statis pilihan katalog. Dalam mode pengurangan gerak, rig menampilkan pose tetap dari kondisi aktual. Perbandingan **Pose netral** tetap memakai bentuk sumber normal.

Pratinjau admin memakai `PetVisual` produksi pada **Simulasi Tampilan Anggota**. Pengujian keadaan layu menyediakan pilihan hasil perawatan pada data contoh. **Inspeksi Animasi** menampilkan klip, lintasan daun, simpul batang, titik akar, batas kanvas, titik sasaran, dan posisi cerat. Pilihan V1.0 dan V1.1 mengambil geometri serta gambar layu masing-masing. Penggantian versi mempertahankan klip dan waktu jika tersedia pada kedua versi. Simulasi hanya berjalan di browser.

Panduan Selada menandai pangkal rumpun, kelompok daun, serta sasaran media tanam. Panduan Melon menelusuri cabang dan sulur, kemudian menandai titik pangkal bunga, pusat dan pijakan buah, serta kedua ujung tangkai buah. Penanda yang mengikuti lapisan memakai matriks yang sama dengan teksturnya. Aktifkan **Tampilkan titik kontak**, lalu pilih **Titik kontak berlabel** untuk membaca nama salah satu penanda di adegan. [Selada V1.0](selada-v1.md) · [Melon V1.0](melon-v1.md)

## Pemeriksaan browser

Uji integritas memakai matriks rig aktual dan tekstur WebP yang didekode browser. Setiap klip diperiksa pada interval 50 ms dan pada keyframe yang dibuat. Siklus otomatis dan peralihan ke pemulihan juga diperiksa. Pada sambungan yang diukur, uji membandingkan jarak kedua penanda dan mencari piksel alfa bersama. Titik urat harus berada pada komponen alfa daun yang sama dengan toleransi dua piksel pada tiap sumbu. Uji lapisan layu mencocokkan alfa piksel demi piksel dan memastikan masker pewarnaan parsial di pangkal Sorgum tetap berada dalam alfa tekstur batangnya. Kontur semua tekstur tanaman diuji terhadap batas kanvas. Uji sambungan ini melengkapi pemeriksaan visual pada renderer dan perbandingan pose cacat V1.0 dengan V1.1.

Pada rilis Sawi V1.0, uji ini lulus untuk 5.076 pose Sorgum, 4.814 pose Kangkung, dan 4.917 pose Sawi. Cakupannya meliputi 30 sambungan terukur dan titik urat 16 daun. Pemindaian komponen pada bidang warna habitat menghitung 112 piksel lepas pada `canopy-sway` 2.390 ms dan 1.085 piksel lepas pada `sway-wave` 1.000 ms di Kangkung V1.0. Titik yang sama berada pada latar di V1.1.

Uji kesetaraan membandingkan klip, matriks lapisan, opasitas, dan tekstur pada waktu yang sama di simulasi admin, Beranda, detail, dan dialog Rawat. Uji tata letak mencakup delapan ukuran dari 320 × 568 hingga 1440 × 900. Performa, sentuhan, dan audio pada ponsel fisik masih memerlukan pengujian perangkat.

Rilis Sawi V1.0 lulus `npm run lint`, `npm test` dengan 86 uji, dan `npm run build`. Sebanyak 58 dari 60 uji Playwright botani dan Multi-Pet lulus pada putaran pertama. Dua kasus Multi-Pet lulus saat diulang satu per satu setelah pemuatan awal dan penutupan dialog sempat tertunda. Seluruh 29 regresi browser terpilih untuk Ayam Petelur, Lele, Nila, Ikan Mas, dan renderer lulus. Putaran browser seluruh aplikasi yang lebih awal dihentikan setelah beberapa batas waktu pemuatan tercapai. Log tersedia di `.artifacts/pet-animation/botanical-refinement/`.

Hasil per paket dan tautan bukti tersedia di [Sorgum V1.1](sorgum-v1.1.md), [Kangkung V1.1](kangkung-v1.1.md), dan [Sawi V1.0](sawi-v1.md). Berkas tinjauan lokal tersedia di `.artifacts/pet-animation/`.

### Selada dan Melon V1.0

Uji integritas menambah sampel di puncak dan lembah gelombang rotasi. Pada Edge desktop, uji ini mencakup 5.724 pose Sorgum, 5.322 pose Kangkung, 5.400 pose Sawi, 5.488 pose Selada, dan 6.155 pose Melon. Untuk Selada, uji mencakup sembilan sambungan dan enam jalur urat. Untuk Melon, uji mencakup 19 sambungan, tujuh jalur urat, dan sembilan sampel alfa di bawah kulit buah. Matriks buah dan media tanam tetap sama di seluruh pose yang diuji. Kedua sambungan tangkai buah mempertahankan jarak nol dan alfa bersama.

Pemeriksaan tipe, 96 uji unit, dan build produksi lulus. Ekstraksi dan pembangunan ulang menghasilkan SHA-256 yang sama untuk 30 berkas Selada, 38 berkas Melon, dan kedua berkas geometri. Lima pembangun botani terdahulu menghasilkan manifest dan properti yang sama. Pemeriksaan terpisah mencocokkan 288 checksum, termasuk empat sumber asli dan aset paket yang sudah disetujui.

Perbandingan matriks, tekstur, opasitas, dan klip lulus untuk kedua spesies di simulasi admin, Beranda, detail, dan dialog Rawat. Uji responsif lulus di 320 × 568, 341 × 760, 360 × 800, 390 × 844, 430 × 932, 768 × 1024, 1366 × 768, dan 1440 × 900. Bukti ada di `parity/playback.json` dan `parity/viewports.json` pada folder tinjauan setiap spesies.

Enam pemeriksaan browser terarah pada build produksi lulus untuk Ayam Petelur, Lele, Nila, Ikan Mas, dan pemuatan tekstur. Putaran seluruh aplikasi pada server pengembangan dan build produksi mengalami batas waktu berulang saat navigasi atau pemuatan paket. Pada commit awal, 52 dari 57 pemeriksaan hewan dan renderer lulus, dengan lima kegagalan pemuatan atau kemunculan renderer. Log kedua putaran tersedia di `.artifacts/pet-animation/`.

| Pengamatan di Edge desktop | Sampel interval | Median | Persentil 95 |
| --- | ---: | ---: | ---: |
| Selada normal | 2.684 | 16,7 ms | 67,1 ms |
| Selada layu | 1.021 | 16,7 ms | 33,3 ms |
| Melon normal | 2.604 | 16,7 ms | 66,9 ms |
| Melon layu | 770 | 16,8 ms | 66,3 ms |

Angka tersebut mengukur selang `requestAnimationFrame` saat pengujian browser dan pengambilan bukti berjalan di komputer yang sama. Rekaman siklus normal memakai jam browser terkontrol untuk menyampel adegan produksi pada 12 fps. Kedua rekaman berdurasi 70,417 detik dan memperlihatkan urutan lengkap hingga kembali ke `idle`. Pengujian performa, sentuhan, dan audio di ponsel fisik masih diperlukan.

Perintah ini menghasilkan cuplikan pose, perbandingan kondisi, dan rekaman pemutaran di `.artifacts/pet-animation/selada-v1/` dan `.artifacts/pet-animation/melon-v1/`. Rekaman memakai FFmpeg yang tersedia di `PATH`. Berkas JSON pendamping mencatat waktu klip dari adegan produksi yang direkam.

```powershell
$env:BOTANICAL_REVIEW = '1'
npm run test:browser -- tests/browser/pet-animation-botanical-review.spec.ts
```

## Pembuatan dan pemakaian ulang

Perintah untuk masing-masing paket ada di dokumentasi spesies. Jalankan dari root dengan Python, Pillow, dan dependensi Node proyek. Paket historis dapat dibuat ulang dengan skrip V1.0 yang sudah ada.

```sh
python scripts/extract-sorgum-v1.py
python scripts/extract-kangkung-v1.py
python scripts/build-plant-care-props.py
node scripts/build-sorgum-v1.mjs
node scripts/build-kangkung-v1.mjs
```

Pembangun `scripts/plant-animation-common.mjs` menerima folder versi dan `assetVersion`. Nama folder versi menentukan berkas geometri yang dibaca dan folder tujuan yang ditulis. Paket memakai salinan prop dari paket sumber Sorgum V1.0.

Selada dan Melon mendeklarasikan bagian yang bergerak lewat `style.parts`. Panjang jeda, kekuatan angin, dan jenis respons dinyatakan per lapisan. Tangkai, bunga, sulur, dan kelompok daun dapat memakai kurva yang sesuai dengan perannya. Akar serta rangkaian penyangga buah dikeluarkan dari daftar gerak. Pembangun lama tetap mengenali batang dan daun dari geometri yang sudah dipakai. Manifest yang dimuat aplikasi tetap menggunakan skema yang sama.

Semangka memakai pola sambungan tetap Melon dengan koordinat yang diukur dari ilustrasi Semangka. Cabai menambatkan enam buah merah pada cabang pemilik masing-masing. Profil authoring buah mengatur jeda, penguatan, dan peredaman gerak per buah, lalu membangun track rotasi dari parameter tersebut. Batas manifest dan format runtime tetap sama. **Buah yang diperiksa** memilih lintasan ujung buah dan titik sambungan Cabai dalam adegan. [Semangka V1.0](semangka-v1.md) · [Cabai V1.0](cabai-v1.md) · [Cakupan katalog](catalog-coverage.md)
