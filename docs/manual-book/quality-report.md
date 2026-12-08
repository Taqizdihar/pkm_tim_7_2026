# Audit dan verifikasi Phase 12A

## Sumber yang dibandingkan

- Repositori `7544f41` diperiksa pada alur `src/features/pets`, `src/features/cultivation-tutorial`, `src/components`, dan `src/admin`, termasuk kontrak API di `backend/src/modules/`. Panduan aplikasi, kontrak basis data, dan pengujian browser digunakan untuk memeriksa istilah dan batas fitur.
- PDF `Manual Book Virtual Farm Dewi Sri_compressed.pdf` dirender menjadi 27 halaman untuk meninjau tata letak, halaman yang dilindungi, dan materi lama. Tutorial lama yang berupa gambar diperiksa secara visual karena ekstraksi teks hanya mengambil nomor cetaknya.
- Canva mengonfirmasi 27 halaman awal dengan kanvas 1920 × 1080. PDF referensi berukuran 1440 × 810 point. Area isi 1760 × 800 menghindari identitas, logo lembaga, dan footer.

## Perubahan isi

| Sumber lama | Pembaruan |
| --- | --- |
| Mendaftar akun anggota, PDF 6 | Tutorial memakai akun yang disediakan pengelola sesuai kebijakan manual. Rute `/register` dan tautan Daftar masih tersedia pada implementasi saat audit. PNG tutorial hanya menyorot Masuk. |
| Menambah dan mengelola Pet, PDF 9–11 | Cakupan mencakup Pet Saya, label asal jenis, kelompok dan jumlah, detail, perubahan identitas, dan arsip. |
| Jurnal dan progres, PDF 14, serta preferensi, PDF 24 | Bagian lama tentang pencapaian berbasis imbalan dikeluarkan. Catatan kegiatan, ringkasan kuantitas, dan progres tutorial yang masih tersedia dijelaskan pada bagian masing-masing. |
| Kalender, pengingat, dan cuaca, PDF 15–17 | Kalender mingguan dan bulanan, filter, pencatatan serta batas pengingat dan prakiraan dijelaskan dengan layar saat ini. |
| Tutorial Budidaya dan Tanya Tani, PDF 18–22 | Tutorial animasi, panduan tertulis, materi yang masih disiapkan, keterangan layanan pada konsultasi foto, dan riwayat dipisahkan sesuai alur sebenarnya. |
| Pengelolaan dan bantuan, PDF 24–25 | Bagian CMS mencakup akun anggota, kategori, jenis, ilustrasi, status publikasi, dan panduan. Akses admin dijelaskan pada bagian terpisah. |

## Pemeriksaan

Sebanyak 59 tangkapan layar diambil dengan Microsoft Edge dari Vite dan Express di localhost, memakai akun fiktif pada MySQL 8.0.30 yang terisolasi. Alur pembuatan, ubah, arsip, pemulihan, perawatan, Rawat Bersama, pencatatan kegiatan terjadwal, progres tutorial, konsultasi lokal, lampiran, riwayat, dan profil diperiksa. Layar admin ditangkap dari sesi admin lokal. Uji API lokal memeriksa kategori, penambahan draf, unggah ilustrasi, tindakan, publikasi spesies dan panduan, serta arsip. Prakiraan berasal dari respons uji lokal. Kamera fisik, pengiriman push perangkat, dan analisis layanan eksternal belum diuji dalam pengerjaan manual ini.

Pemeriksaan aset meliputi 33 PNG individual, delapan lembar pratinjau, dimensi gambar, urutan, sumber tangkapan layar, pemetaan anotasi, ejaan, pemotongan teks, dan audit istilah lama pada salinan teks serta OCR PNG. OCR tidak menemukan istilah usang yang diperiksa pada 33 gambar. Tujuh halaman yang dilindungi cocok piksel demi piksel dengan PDF referensi. Aset aplikasi dan skema produksi tidak diubah.

## Canva

Sebanyak 33 PNG diunggah dan ditempatkan dalam draf desain Canva yang sama. Draf memakai 20 halaman tutorial yang sudah ada dan menambah 13 halaman sebelum penutup. Pemeriksaan draf memastikan 40 halaman dalam urutan yang direncanakan, 33 gambar tutorial pada area isi dengan nomor masing-masing, dan tujuh halaman yang dilindungi tetap utuh. Draf menunggu persetujuan simpan setelah peninjauan. Desain yang tersimpan masih memiliki 27 halaman saat diperiksa. [Manual Book Virtual Farm Dewi Sri](https://canva.link/2wc4qp88jariyfv)
