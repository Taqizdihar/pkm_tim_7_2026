# Uji singkat pada host

Catat domain, waktu dan zona, versi commit, peramban, perangkat, mode Web Push, serta hasil tiap langkah. Gunakan akun uji terpisah dan foto yang boleh diproses. Pengujian lokal, mock, serta ukuran layar emulasi dicatat terpisah dari hasil perangkat fisik.

1. Buka `/`, `/login`, `/register`, `/admin/login`, `/admin`, `/admin/members`, `/admin/pet-animation-preview`, `/admin/guides/tutorials`, `/admin/ai-playground`, dan `/admin/settings` langsung. Muat ulang tiap halaman. Periksa tautan **Daftar** dan **Masuk**, redirect login, pemulihan sesi, serta URL tutorial anggota yang membawa parameter melalui login.
2. Periksa liveness, database, schema dan status opsional. Uji `/api/v1/tidak-ada` untuk memastikan 404 JSON. Periksa jenis MIME, cache HTML, aset hashed, manifest dan service worker. Instal PWA pada peramban yang didukung dan uji kembali sesudah reload.
3. Masuk sebagai pengelola. Tinjau ringkasan kesiapan dan sembilan menu. Buat anggota uji, ubah status dan setel ulang sandi. Pastikan sesi lama berakhir. Periksa katalog, standar perawatan, panduan, dan pratinjau animasi. Jalankan **Cari saja** dan tes penyedia yang disetujui secara terpisah.
4. Masuk sebagai anggota dengan kata sandi sementara, ganti kata sandi, lalu buka Beranda. Uji tambah, ubah, arsip, pulihkan, perawatan tunggal dan kelompok, agenda, kondisi, jurnal, notifikasi dalam aplikasi, serta logout. Periksa penolakan CMS dari sesi anggota dan sumber daya milik akun berbeda.
5. Uji Panduan Awal, lanjutkan dari kemajuan lama, dan buka bab **Belajar Tutorial Budidaya**. Pastikan latihan tidak menyimpan aktivitas atau progres Tutorial Budidaya. Jalankan pelajaran nyata, putar, jeda, ulang, pindah langkah, dan verifikasi kemajuan setelah reload.
6. Buka privasi Tanya Tani, kirim pertanyaan sintetis dan foto uji, periksa respons, riwayat, dan akses foto. Simulasikan konfigurasi eksternal mati di lingkungan uji untuk mencatat panduan lokal. Verifikasi foto milik sendiri setelah restart proses dan respons terlarang untuk anggota lain.
7. Bila Web Push aktif, berikan izin secara sengaja pada perangkat uji, buat agenda uji, tutup aplikasi, lalu periksa pengiriman ke perangkat dan aksi membuka pengingat. Catat penerimaan layanan dan notifikasi yang benar-benar tampil. Uji Android dan iOS fisik apabila keduanya dipakai KWT.
8. Dengan izin pemilik proyek, daftar memakai nomor uji dan kosongkan email. Pastikan akun langsung ke Beranda tanpa Pet, panduan dapat dilewati, Tutorial Budidaya dapat dibuka, dan akun terlihat aktif di CMS. Coba satu duplikat, lalu keluar dan masuk lagi dengan nomor HP. Di CMS, nonaktifkan atau reset akun uji dan pastikan sesi anggota terputus. Ulangi buka `/register` di PWA sesudah pembaruan dan periksa bahwa formulir meminta koneksi saat luring. Pakai lingkungan uji atau log gateway yang sudah tersedia untuk memeriksa pemisahan alamat klien tanpa menghabiskan batas pendaftaran pengguna produksi.

## Daftar tangkapan layar PKM

Ambil dari aplikasi yang sudah di-host setelah uji selesai. Gunakan data contoh yang disetujui dan sembunyikan informasi pribadi.

1. Login anggota dengan tautan **Daftar**.
2. Formulir daftar mandiri dan Beranda akun baru tanpa Pet.
3. Beranda dengan Pet bergerak.
4. Panduan interaktif.
5. Tambah Pet.
6. Interaksi perawatan Pet.
7. Agenda perawatan.
8. Daftar Tutorial Budidaya.
9. Langkah animasi menanam.
10. Langkah animasi penyiraman.
11. Langkah animasi panen.
12. Konsultasi teks Tanya Tani.
13. Konsultasi foto.
14. Jurnal atau Perjalanan Tani.
15. Profil dan pengaturan.
