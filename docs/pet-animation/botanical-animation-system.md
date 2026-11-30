# Sistem animasi tanaman

Sorgum dan Kangkung memakai renderer SVG berlapis, transformasi hierarkis, dan pengontrol segmen yang sudah dipakai oleh paket hewan. Keduanya memakai slug katalog dan gambar normal yang disetujui untuk memilih paket. Anggota melihat satu perwakilan pada Beranda, detail, Rawat, Rawat Bersama, dan konfirmasi Jadwal, dengan jumlah `tanaman` dari catatan Pet. Thumbnail dan formulir tetap statis.

## Rig dan gerak

`plant-origin` menetapkan posisi gambar pada kanvas. `soil-root` memiliki tekstur media tanam dan akar yang tetap. Batang bersegmen dan tunas bercabang mewarisi transformasi di pangkal masing-masing. Daun bergerak pada simpul yang terukur. Gerak angin diteruskan dengan waktu yang berbeda antara bagian bawah dan atas. Sorgum memiliki malai dan segmen ujung daun panjang, sedangkan Kangkung memiliki beberapa garis tunas dan tajuk.

Lapisan layu mengikuti transformasi yang sama dengan tekstur hijau. Opasitas lapisan layu dan sudut daun dianimasikan bersama. Dengan model ini kedua paket memakai skema yang sama dengan hewan. Sorgum menggunakan 32 lapisan dan Kangkung 29 lapisan termasuk properti. Masing-masing memiliki 23 klip. Dua profil otomatis memainkan segmen lima detik, dengan siklus normal 70 detik dan siklus layu 20 detik. Hembusan angin punya ancang-ancang, ayunan utama, dan gerak susulan. Gerak otomatis senyap.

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

Gambar katalog yang cocok memilih cadangan menurut status. Sorgum memakai gambar layu katalog, sedangkan Kangkung memakai pratinjau layu dari paket yang sama bila katalog belum menyediakan versi layu. Penggantian gambar normal di katalog mempertahankan gambar statis pilihan katalog. Bila paket gagal saat layu, gambar cadangan juga menampilkan kondisi layu. Dalam mode pengurangan gerak, rig menampilkan pose tetap dari kondisi aktual. Perbandingan **Pose netral** tetap memakai bentuk sumber normal.

Pratinjau admin memakai `PetVisual` produksi pada **Simulasi Tampilan Anggota**. Pengujian keadaan layu menyediakan pilihan hasil perawatan pada data contoh. **Inspeksi Animasi** menampilkan klip, lintasan daun, simpul batang, titik akar, batas kanvas, titik sasaran, dan posisi cerat. Simulasi hanya berjalan di browser.

## Pemeriksaan browser

Sampel pada waktu yang sama mencocokkan matriks, opasitas, dan tekstur antara simulasi admin, Beranda, dan detail. Sampel pemulihan penyiraman juga cocok dengan dialog Rawat. Kedua spesies diperiksa di delapan ukuran dari 320 × 568 hingga 1440 × 900. Lebar area SVG pada rekaman 390 × 844 adalah sekitar 344 px dengan tinggi 230 px.

Lima pose browser per spesies hewan cocok pada build baseline dan build rilis, termasuk matriks lapisan, strip, dan varian. Sampel gambar Ayam Petelur, Lele, serta Ikan Mas cocok piksel demi piksel. Gambar Nila berbeda satu tingkat warna pada satu piksel dari 79.464 piksel. Pemeriksaan objek Git juga mencocokkan seluruh paket hewan, ilustrasi sumber, pengontrol, dan validator dengan baseline.

Ukuran dan performa diukur pada Edge desktop selama verifikasi rilis. Seluruh segmen otomatis direkam dengan perubahan pose di tiap sampel frame dan matriks akar tetap. Beberapa label diagnostik dapat berhimpitan jika semua panduan diaktifkan pada viewport kecil. Tampilan anggota memakai adegan tanpa panduan itu. Performa, sentuhan, dan audio pada ponsel fisik masih memerlukan pengujian perangkat.

Kandidat rilis lulus `npm run lint`, `npm test` dengan 80 uji, dan `npm run build`. Seluruh 224 uji Playwright lulus pada build produksi melalui `vite preview` di Edge, termasuk regresi Rawat Bersama dari Pet Saya. Log dan lembar pose dari rekaman tersedia di `.artifacts/pet-animation/`.

## Pembuatan dan pemakaian ulang

Skrip membutuhkan Python dengan Pillow dan dependensi Node proyek. Jalankan dari root.

```sh
python scripts/extract-sorgum-v1.py
python scripts/extract-kangkung-v1.py
python scripts/build-plant-care-props.py
node scripts/build-sorgum-v1.mjs
node scripts/build-kangkung-v1.mjs
```

Pembangun menggunakan modul `scripts/plant-animation-common.mjs` untuk kelompok gerak, penempatan prop, dan variasi pemulihan. Skrip Python menggambar prop ke paket Sorgum, lalu pembangun Kangkung menyalinnya. Pengembangan Sawi dan Selada bisa mulai dari tajuk berlapis dan pangkal daun yang diukur pada sumber masing-masing. Untuk Melon, Semangka, dan Cabai, ukur juga cabang penyangga dan letak buah sebelum menentukan titik lentur. Dukungan spesies tetap memerlukan ekstraksi, gerak, dan pemeriksaan paket tersendiri.
