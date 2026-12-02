# Arsitektur notifikasi perangkat

Dewi Sri menyimpan pengingat perawatan sebagai notifikasi dalam aplikasi. Langganan browser dan status pengiriman ditangani melalui dua tabel Web Push. Pengingat pada lonceng Beranda tetap dapat dipakai saat Web Push dimatikan.

1. Profil mengambil konfigurasi publik dan daftar perangkat melalui API anggota. Setelah anggota mengizinkan notifikasi, browser membuat langganan dan server menyimpan kredensial dalam bentuk terenkripsi.
2. Worker mandiri mengevaluasi jadwal dan kondisi anggota, memperbarui notifikasi perawatan, serta membuat satu pengiriman logis per notifikasi dan langganan yang memenuhi syarat.
3. Worker mengambil sewa pengiriman dan memvalidasi ulang status akun, perangkat, dan kegiatan sebelum menghubungi layanan push. Hasil diterima dicatat sebagai penerimaan oleh penyedia.
4. Service worker browser menampilkan pesan umum. Saat pesan dibuka, aplikasi memeriksa sesi dan meminta status pengingat dari server.

Sakelar **Pengingat perawatan** di Profil berlaku pada akun. Aksi **Nonaktifkan** di daftar perangkat mencabut satu langganan. Anggota dapat memakai beberapa perangkat, dan dapat melihat apakah layanan pengiriman sedang tersedia.

- [Kredensial dan privasi](privacy-and-security.md)
- [Evaluasi dan proses worker](background-worker.md)
- [Siklus pengiriman](delivery-policy.md)
- [Navigasi pengingat](notification-navigation.md)
