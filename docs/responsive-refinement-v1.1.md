# Penyempurnaan tata letak Dewi Sri V1.1

## Beranda

Kebun hari ini, kategori, dan habitat menjadi fokus utama. Di layar mulai 768 px, Pet Saya, Rawat Bersama, kegiatan utama, serta panduan dan catatan mengalir di kolom utama. Jadwal hari ini, Perjalanan tani, dan pencatatan kunjungan mengalir di kolom pendamping. Tinggi jadwal mengikuti isinya, sehingga perjalanan selalu berada tepat di bawahnya. Di ponsel, kedua kelompok tampil berurutan dalam satu kolom. Kartu kegiatan memakai ikon yang lebih ringkas di layar lebar agar habitat mendapat ruang yang cukup.

## Tanya Tani

Judul, area baca, Foto kondisi, dan composer memakai batas lebar yang sama mulai 768 px. Lebar dan posisi composer memperhitungkan ruang sidebar. Foto kondisi mengisi bidangnya, dan tujuh saran topik memenuhi dua baris pada layar lebar. Dialog lampiran serta perluasan composer saat tulisan bertambah mengikuti alur yang sama ketika pesan sudah terkirim. Saat layar sempit, composer tetap menyambung dengan navigasi bawah dan bergeser saat browser melaporkan perubahan area tampilan karena keyboard.

## Pengaturan

Ringkasan profil mengisi lebar konten. Perjalanan merawat, ukuran tulisan, dan informasi penyimpanan berada di kolom kiri. Suara, pengingat, keamanan akun, bahasa, dan bantuan berada di kolom kanan. Kedua kelompok mengalir berurutan di ponsel. Kontrol ukuran tulisan memakai preferensi anggota yang tersimpan. Tentang Dewi Sri menjelaskan bahwa analisis foto bergantung pada ketersediaan layanan AI.

## Login administrator

Formulir memakai nama Dewi Sri dan lanskap pertanian yang sudah ada. Mulai 880 px, lanskap tampil di panel kanan dengan potongan sesuai proporsi aslinya. Pada layar sempit, formulir tampil sendiri dan halaman dapat digulir saat tinggi layar terbatas. Email dan kata sandi kosong pada sesi browser bersih. Keduanya tetap memiliki atribut autofill bawaan, sehingga pengisian oleh pengelola kata sandi pengguna tetap dimungkinkan. Tombol tampilkan kata sandi dapat diaktifkan dengan keyboard dan mempertahankan isian.

## Pemeriksaan desain dan aksesibilitas

- Warna hijau daun menandai aksi. Gading memberi ruang baca netral. Ilustrasi spesies dan lanskap yang sudah dikenal menjaga identitas aplikasi.
- Stack independen menjaga jarak antarkartu sesuai hubungan tugas. Judul, ruang baca, dan composer terpusat di kolom aplikasi setelah sidebar.
- Urutan tab mengikuti struktur konten. Aksi bantuan memakai dialog dengan Escape dan pemulihan fokus. Isian admin memakai label terlihat, tipe input native, dan indikator fokus.
- Tombol memanggil aksi yang sesuai dengan label. Jadwal kosong menawarkan satu jalan ke daftar jadwal. Status pengingat dan ketersediaan AI memakai keterangan yang sesuai dengan layanan.
- Pasangan warna teks yang diperiksa mencakup petunjuk login 6,31:1, sambutan Tanya Tani 6,94:1, teks pendamping Pengaturan 5,80:1, dan aksi utama 6,71:1.

## Pengujian browser

`tests/browser/responsive-layout.spec.ts` memeriksa sembilan layar anggota serta dashboard, pengelolaan anggota, dan katalog CMS. Pengujian meliputi posisi dan ukuran composer, alur kolom Beranda serta Pengaturan, penyimpanan ukuran teks, dan pengisian kredensial admin dengan kontrol keyboard. Sesi uji memakai data isolasi untuk katalog, anggota, dan CMS.

- Ponsel pada 320 × 568, 341 × 760, 360 × 800, 390 × 844, 393 × 852, 412 × 915, dan 430 × 932. Ponsel lanskap pada 667 × 375.
- Layar menengah pada 600 × 960, 768 × 1024, 820 × 1180, dan 1024 × 768.
- Desktop pada 1280 × 720, 1366 × 768, 1440 × 900, 1600 × 900, dan 1920 × 1080.

Sebanyak 31 kasus UI dan CMS lulus dalam pengujian terfokus. Rangkaian regresi lengkap meluluskan 127 dari 128 kasus pada putaran pertama. Login CMS 390 px mencapai batas waktu pada putaran itu, lalu lulus pada uji terpisah terhadap build dari staging. Kasus tambahan untuk jadwal terisi dan percakapan aktif lulus pada pengujian terfokus, sehingga 129 kasus unik telah lulus di seluruh putaran.

## Bukti visual

Tangkapan browser baseline memakai commit `93f3c5f`. Tangkapan setelah perubahan diambil dari implementasi V1.1 di Edge dengan fixture katalog dan akun yang sama. Perbandingan 1440 × 900 mencakup Beranda, Tanya Tani, Pengaturan, dan login admin. Login admin seluler dibandingkan pada 390 × 844.

- `.artifacts/responsive-refinement/before-overview.jpg`
- `.artifacts/responsive-refinement/after-overview.jpg`
- `.artifacts/responsive-refinement/before-*.png` dan `.artifacts/responsive-refinement/after-*.png`

Fixture browser mensimulasikan informasi anggota dan respons layanan. Keyboard Android dan iOS, autofill dari pengelola kata sandi yang berisi kredensial, dan zoom browser fisik masih memerlukan pemeriksaan langsung.
