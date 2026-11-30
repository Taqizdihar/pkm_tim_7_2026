# Ayam Petelur V1.2

V1.2 memakai renderer SVG, rig berlapis, dan pemetaan kondisi dari versi sebelumnya. Paket produksi dipakai di Beranda, detail Pet, dan respons perawatan. V1 dan V1.1 tersedia di **Inspeksi Animasi** sebagai pembanding.

## Tinjauan V1.1

Rekaman pemilik `Recording 2026-11-30 104544.mp4` berdurasi 7,63 detik dan memperlihatkan habitat anggota pada potongan 342 × 366. Tubuh dan kepala berubah perlahan, sementara siluet sebagian besar bertahan. Paruh tetap menghadap kanan. Rekaman itu tidak memuat kontak pakan, minum, atau satu siklus perilaku. Keduanya diperiksa terpisah dengan renderer aplikasi.

V1.1 sudah mengoordinasikan kepala, leher, dan badan saat mencapai pakan atau air. Solver dua ruas menahan titik pijak dan memelihara sambungan hock. V1.2 mempertahankan mekanika itu. Peningkatan diarahkan ke perubahan siluet yang terbaca pada habitat kecil dan urutan perilaku otomatis yang konsisten.

## Aset dan arah pose

`public/assets/generated/ayam-petelur.png` dan `.webp` tetap menjadi ilustrasi yang disetujui. Paket baru menggunakan kembali tekstur dan properti versi sebelumnya. `scripts/extract-petelur-v1.2.py` merekonstruksi potongan kepala, sayap dan bulu penutup badan dari aset yang ada. Warna bulu, posisi pivot, dan urutan lapisan mengikuti rig awal.

- **Kepala** memakai pose kanan, seperempat putaran, transisi, tiga perempat kiri, dan kiri. Tekstur kiri memiliki bulu sambungan dan pose kelopak tersendiri. Gerak leher dan badan mengatur posisi sambil kepala berganti perspektif. Paruh, mata, dan jengger mengikuti pose kepala. Telur, jerami, kaki, dan orientasi badan tetap mengikuti adegannya.
- **Sayap** memakai potongan terlipat, terbuka sebagian, terentang, turun, dan merapat. Tekstur penutup badan mengisi daerah yang terlihat saat sayap terbuka. Kepakan memakai beberapa ayunan singkat, kemudian bulu dan ekor mereda. Peregangan memakai perpindahan beban dan tahan yang lebih panjang.
- **Sambungan dan ritme** mengikuti titik putar dan posisi kaki di ruang adegan. Pose ancang-ancang, ekstrem, dan pemulihan membentuk busur gerak dengan perubahan cepat-lambat serta fase susulan. Lapisan badan bernapas tanpa menskalakan telur, kaki, atau wadah. Profil kanan pada pose netral tetap mengikuti ilustrasi sumber.

Pose utama mengarahkan perhatian ke satu tindakan. Bahu memulai kepakan, kaki tumpu menerima berat sebelum mengais, dan ekor menyusul setelah badan berhenti. Jeda singkat saat mengamati dan ketukan patuk yang cepat membuat ritme berbeda antarperilaku. Perubahan siluet memperjelas gestur pada ukuran kecil. Peregangan tekstur napas tetap terbatas pada dada. Kepribadian terlihat dari perhatian, respons, dan cara gerak mereda sambil mempertahankan volume bulu dan anatomi gambar sumber.

| Klip | Gerak V1.2 |
| --- | --- |
| `idle`, `blink` | Napas dada, bob kepala, pijakan, dan posisi ekor berbeda fase. Kedipan pendek menutup lalu membuka kelopak. |
| `look-around` | Berpindah dari kanan ke kiri, mengamati, berkedip, lalu kembali melalui pose perantara. |
| `idle-scratch`, `small-step` | Beban berpindah ke kaki tumpu saat kaki yang bergerak mengangkat, mengais atau melangkah, lalu turun kembali. |
| `idle-peck` | Badan ikut membungkuk saat mematuk tanah. Wadah hanya hadir pada tindakan makan atau minum. |
| `wing-flap`, `wing-stretch` | Sayap membuka dari bahu. Kepakan memiliki ketukan cepat, sementara peregangan memberi waktu bagi pose terentang. |
| `idle-feather-settle`, `tail-sway` | Gerak bulu dan ekor tertinggal dari perubahan badan, lalu mereda dalam fase terpisah. |
| `preening` | Kepala menoleh ke sayap dan merapikan bulu dengan gestur paruh yang pendek. |
| `petting`, `clean` | Kepala merendah saat Elus. Konfirmasi pembersihan memicu penyesuaian badan, sayap, dan bulu. |
| `feed`, `drink` | Kontak V1.1 tetap di permukaan pakan dan air dengan dua kaki tertumpu. |
| `rest`, `needs-care`, `needs-care-look` | Istirahat dekat tanah dengan napas pelan. Kondisi perlu dirawat memakai postur rendah dan satu variasi menoleh yang tenang. |

## Urutan dan interaksi

Profil `ambient` mendukung `mode: "fixed-segments"`, `segmentDurationMs`, `alternateBase`, `selection: "round-robin"`, dan daftar `variations`. Validator memeriksa klip dasar berulang, durasi yang cocok, referensi klip, serta variasi unik. V1 dan V1.1 tetap dapat memakai jadwal interval. V1.2 menjalankan sembilan variasi normal dengan satu segmen idle di antaranya. Satu putaran memakai 90 detik waktu aktif.

Perpaduan pose berjalan di dalam anggaran 5.000 ms. Aksi dari konfirmasi perawatan dapat mengambil alih Elus atau gerak ambient. Sesudah aksi, controller beralih ke keadaan persisten terbaru dan meneruskan urutan variasi. Elemen yang tidak terlihat, tab tersembunyi, jeda, atau unmount berhenti memajukan waktu. Pengaturan pengurangan gerak menampilkan pose statis. Pet Saya dan ilustrasi spesies lain tetap memakai thumbnail statis.

Segmen otomatis senyap, termasuk klip yang memiliki cue saat diputar eksplisit di **Inspeksi Animasi**. Web Audio memakai konteks bersama, memulai audio melalui interaksi pengguna, dan menghentikan cue saat adegan dijeda atau diganti. Cue pakan dan air mengikuti kontak paruh. Cue kais, langkah, kepakan, bulu, dan pembersihan mengikuti fase tindakan. Rawat Bersama tetap menayangkan satu reaksi representatif dengan batas cue. Elus dan perilaku otomatis hanya mengubah tampilan.

## Pratinjau dan pembuatan ulang

**Simulasi Tampilan Anggota** menggunakan `PetVisual` produksi dengan paket V1.2 pada 1×, state persisten yang sama, dan peristiwa aksi lokal. Preset ukuran mengikuti habitat serta dialog anggota. Mode ini menyediakan pilihan individu atau kelompok, waktu segmen, dan perilaku berikutnya. **Inspeksi Animasi** menyediakan paket V1, V1.1, dan V1.2, posisi uji klip, pelambatan, pivot, panduan gerak, dan isolasi lapisan. Simulasi tidak mencatat perawatan ke backend.

```sh
python scripts/extract-petelur-v1.2.py
node scripts/build-petelur-v1.2.mjs
```

Pillow diperlukan untuk membangun ulang tekstur. Urutan dan keyframe berada di `scripts/petelur-v1.2-motion.mjs`. Paket produksi memuat satu versi. Jika manifest atau tekstur gagal diverifikasi, ilustrasi yang disetujui menjadi pengganti.

## Ukuran paket dan pemeriksaan visual

| Paket | WebP yang dirujuk | Manifest | Jumlah mentah |
| --- | ---: | ---: | ---: |
| V1 | 23 | 32.522 B | 411.700 B |
| V1.1 | 23 | 57.198 B | 441.176 B |
| V1.2 | 35 | 102.990 B | 697.042 B |

V1.2 menambah 255.866 B, sekitar 58% dari V1.1, untuk pose kepala, sayap, dan bulu penutup. Angka mencakup satu salinan setiap tekstur yang dirujuk, termasuk pratinjau. Cache dan kompresi HTTP memengaruhi transfer. Manifest dan 14 WebP pose yang dibangun ulang cocok byte demi byte. Hash SHA-256 ilustrasi PNG dan WebP asli tetap cocok dengan baseline.

Habitat pada Edge headless 390 × 844 menampilkan SVG 344 × 230 CSS px. Sampel pose di browser mencatat perpindahan sekitar 21,1 CSS px pada kaki yang mengais dan 14,8 CSS px pada penanda ekor saat mengayun. Kaki tumpu tetap di tempat pada sampel garukan. Analisis rig dengan tinggi 230 CSS px memperkirakan jangkauan ujung paruh saat menoleh naik dari 12,6 ke 76,7 px, dan jangkauan penanda ujung sayap dari 12,9 ke 90,5 px. Angka tersebut merupakan jarak maksimum antarsampel pada gerak tertentu, bukan perpindahan tiap frame.

Pemeriksaan makan dan minum memakai klip, pivot, dan wadah yang sama seperti V1.1. Cue patuk 860, 1.160, dan 1.480 ms dan cue minum 940 ms tetap dekat target pakan atau air, dengan selisih maksimal 0,42 px di ruang sumber. Pose istirahat tetap dekat jerami, kaki terselip, dan dada bergerak pelan. Tangkapan renderer menunjukkan putaran kiri dengan sambungan leher, ketukan sayap dengan siluet terbuka, dan paruh yang mencapai bulu bahu saat merapikan bulu.

Sampel dua detik pada Edge headless di pratinjau desktop mencatat 121 interval frame. Rata-rata 16,66 ms, persentil ke-95 16,90 ms, tanpa long task atau pergeseran tata letak pada sampel tersebut. Transfer tercatat 707.842 B untuk 36 sumber animasi unik. Angka ini menggambarkan satu sesi pengujian, dengan batasan emulasi browser desktop.

Rekaman Beranda produksi pada 390 × 844 mencakup 92,2 detik pemutaran aktif tanpa interaksi. Semua sembilan variasi muncul dalam satu putaran, diikuti idle baru. Interval antarbatas setelah batas pertama berkisar 4,983–5,016 detik pada pengamatan frame. Tidak ada catatan perawatan yang dibuat. Selama rekaman, 5.318 interval frame memiliki persentil ke-95 sebesar 17,30 ms, dan browser mencatat tiga long task pada sesi tersebut.

## Pemeriksaan dan artefak

Lint, build, 50 tes unit frontend, dan 60 tes backend lulus. Tes backend memakai fixture untuk autentikasi, kepemilikan, pencatatan, dan Gemini. Pengujian browser membandingkan pose, opasitas, tekstur, dan klip antara Simulasi Tampilan Anggota, Beranda, detail, dan respons perawatan yang dikonfirmasi. Browser menguji satu putaran lengkap, kelanjutan setelah tab disembunyikan, perpindahan Pet, fallback, Elus lewat keyboard, dan representasi Pet kelompok. Ukuran yang diperiksa mencakup 320 × 568, 341 × 760, 360 × 800, 390 × 844, 430 × 932, 768 × 1024, 1366 × 768, dan 1440 × 900.

Dalam regresi build terisolasi, dua pemeriksaan awal perawatan habis waktu pada batas tunggu lima detik sebelum tekstur siap saat tes berjalan paralel. Setelah kedua pemeriksaan menunggu proses validasi paket hingga 12 detik, seluruh 11 tes perawatan lulus ketika dijalankan kembali.

Artefak lokal tersedia di `.artifacts/pet-animation/petelur-v1.2/`.

- `owner-recording-contact.jpg`, `baseline-idle-390.gif`, dan `v1.1-v1.2-idle-390.gif` memperlihatkan sumber tinjauan dan perbandingan viewport anggota.
- `production-ambient-390x844.webm` merekam satu putaran penuh dari browser produksi. `wing-flap-slow-390x844.mp4` memperlambat cuplikan kepakan menjadi 0,5×. `production-playback.json` menyimpan batas segmen dan interval frame.
- `head-turn-contact.png`, `wing-flap-contact.png`, `wing-stretch-contact.png`, `scratch-contact.png`, `preening-contact.png`, serta `production-*-sequence.jpg` memakai tangkapan renderer SVG pada pose yang berbeda.
- `feeding-regression.png`, `drinking-regression.png`, dan `resting-comparison.png` membandingkan versi. `admin-production-parity.png`, `member-habitat-parity.png`, dan `member-detail-parity.png` mendokumentasikan mode yang diuji.
- `asset-and-landmark-report.json`, `mobile-displacement.json`, dan `browser-performance.json` menyimpan ukuran, sampel penanda, serta pengamatan kinerja.

## Batas dan pedoman untuk jenis berikutnya

Pose kepala direkonstruksi dari satu ilustrasi samping dan berpindah di antara tekstur perantara. Sayap dekat memiliki pose terentang sendiri. Sayap jauh dan detail anatomis kecil seperti gerak jengger mengikuti rig yang ada. Ponsel fisik masih perlu diuji untuk kelancaran di perangkat anggota, kecerahan luar ruang, pemakaian baterai, dan volume cue.

Paket berikutnya dapat menggunakan profil segmen sesuai kebutuhan jenisnya. Simpan ilustrasi awal sebagai fallback, tentukan titik gerak dan kontak terlebih dahulu, lalu ukur pose di ukuran anggota. Pertahankan tekstur terpisah ketika siluet berubah, jeda berdasarkan visibilitas, dan jadwal otomatis senyap. Pakai renderer yang sama untuk inspeksi dan aplikasi agar pose serta waktu bisa dibandingkan sebelum aktivasi produksi.
