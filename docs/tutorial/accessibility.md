# Aksesibilitas panduan

Judul langkah menerima fokus ketika langkah atau dialog berubah. Pengguna dapat membaca judul, keterangan, dan penanda Langkah melalui nama serta deskripsi yang terhubung secara programatis. Status pemuatan dan target yang tidak tersedia diumumkan melalui area status sopan. Pengukuran ulang posisi tidak memicu pengumuman status baru selama teks status tetap sama.

| Tombol | Aksi |
| --- | --- |
| Tab dan Shift+Tab | Pindah di antara kontrol bubble dan target yang diizinkan, jika tersedia |
| Enter dan Spasi | Aktifkan tombol yang sedang terfokus |
| Escape | Buka konfirmasi keluar atau kembali ke bubble dari konfirmasi |

Kontrol di luar sesi belajar menjadi inert dan aksi formulir diblokir saat overlay aktif. Bubble penjelasan di halaman memakai peran dialog modal dengan fokus terkendali. Ketika satu tombol di halaman dapat dipraktikkan, tombol itu ikut dalam urutan fokus. Di dalam panel native, bubble menjadi region berlabel dan modal native menyediakan konteks dialog.

Tombol utama, tombol sekunder, dan tombol keluar memakai area sentuh minimum 44 piksel. Judul dan teks mengalir mengikuti ukuran tulisan anggota. Pengguna yang memilih pengurangan gerak tetap dapat berpindah langkah, membuka panel, serta menggulir ke target. Sorotan dibuat tanpa kilatan atau gerak yang berulang.

Saat panduan berhenti, controller mengembalikan fokus ke kontrol pembuka atau ke konten layar yang dipulihkan. Panduan tertulis tersedia dari Beranda dan Profil bagi anggota yang memilih membaca.

Verifikasi Playwright memeriksa peran dan nama kontrol, fokus, tombol keyboard, tulisan besar, pengurangan gerak, dan batas bubble pada beberapa viewport. Pengujian layar sangat pendek memakai viewport yang diperkecil. Pembaca layar fisik, perangkat seluler fisik, dan keyboard sistem seluler belum diuji.
