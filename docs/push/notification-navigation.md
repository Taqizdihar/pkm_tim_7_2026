# Membuka notifikasi perangkat

Pesan perawatan versi 1 memuat jenis pesan, jenis pengingat, dan ID notifikasi. Service worker memetakan jenis itu ke judul dan kalimat umum. Nama anggota, nama Pet, catatan inspeksi, koordinat, dan detail akun tersedia di aplikasi setelah autentikasi. Pesan tak dikenal mendapat kalimat umum dan tujuan Beranda. Pesan uji memakai tujuan Beranda.

Ketukan menutup notifikasi. Service worker memfokuskan tab anggota yang dapat digunakan dan meneruskan ID melalui pesan bertipe, atau membuka `/?notification=<id>` pada origin yang sama. CMS dikecualikan dari pemilihan tab. Aplikasi menerima pesan pembuka hanya dari skrip service worker Dewi Sri dan memvalidasi ID desimal yang diizinkan.

Rute menyimpan ID saat anggota harus masuk atau mengganti kata sandi. Setelah itu aplikasi meminta `GET /api/v1/member/notifications/:id`. Endpoint memeriksa kepemilikan dan melakukan rekonsiliasi terbaru. Respons untuk ID yang hilang dan milik akun lain sama. Pembukaan rincian perangkat tidak menandai pengingat terbaca atau menyelesaikan perawatan. Sebuah kegiatan yang sudah dicatat menampilkan status selesai. Kegiatan aktif dapat dibuka melalui **Lihat jadwal**, dengan langkah pencatatan biasa setelah anggota memilih untuk membuka kegiatan.

Saat ada dialog, draf, atau panduan, tautan dapat menunggu sehingga alur aktif tidak diganti. Perubahan status selama pengguna membuka rincian mengikuti data Jadwal saat dimuat.
