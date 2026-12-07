# Phase 9D

Agenda memakai kalender gading dengan tanggal aktif hijau dan garis waktu yang memisahkan jam dari kegiatan. Aksen warna peringatan mendampingi teks status. Susunan satu kolom memberi prioritas tanggal dan tombol pencatatan pada ponsel. Desktop memberi kalender/progres satu area baca dan timeline area lainnya. Densitas dan gerakan mengikuti arah Dewi Sri dengan ENERGY 2, RHYTHM 2, MOTION 1.

Panel kalender dan notifikasi memakai dialog anggota yang sudah menangani fokus, Escape, area aman, dan pengurangan gerak. Penanda tanggal berasal dari API. Hitungan notifikasi berasal dari riwayat server. Nama Pet yang panjang dapat membungkus di kartu tanpa memperlebar halaman.

Pada panel bawah, fokus awal berpindah ke judul ketika peramban memilih pegangan panel. Fokus keyboard pada pegangan ditandai di sekitar garis kecilnya. Pesan kegagalan Notifikasi menampilkan tindakan **Coba lagi**, dan dialog mengembalikan fokus ke pembukanya saat ditutup.

**Jadwal Pet** mengelompokkan pilihan Pet, kalender, dan progres. Bagian **Kegiatan terjadwal** menampilkan tindakan, nama Pet, waktu, status, dan tombol pencatatan secara terpisah. Instruksi perawatan tetap terbaca saat kegiatan dibuka.

Target tutorial dipertahankan. Tambahan target mendukung pemilihan tanggal, pergantian minggu, timeline, alasan pengingat, buka kegiatan, dan pengaturan pengingat aplikasi.

Verifikasi lokal mencakup 119 uji frontend, 85 uji backend termasuk fixture MySQL, 12 skenario browser Phase 9D, dan 174 regresi browser. Uji responsif mencakup 320×568 sampai 1920×1080. Tiga viewport awal memperlihatkan overflow pada kelompok kegiatan dengan jam yang sama. Setelah perbaikan, kesepuluh viewport lulus. Bukti lokal berada di `.artifacts/phase-9d/`.
