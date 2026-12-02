# Persiapan deployment Phase 9G

Sajikan `dist/` melalui origin HTTPS yang sama dengan API. Arahkan `/api/` ke Express, dan jalur aplikasi React ke dokumen SPA. Gunakan `Content-Type` yang benar untuk manifest, ikon, serta service worker. Sajikan `/service-worker.js` dan HTML dengan validasi ulang, dan beri masa cache panjang pada aset build yang memakai sidik isi. Pertahankan aset build aktif lama selama peralihan agar tab yang sedang terbuka dapat menyelesaikan pekerjaannya.

1. Jalankan `npm run build` dari akar proyek. Jalankan `npm run build` dari folder backend untuk membangun API dan worker.
2. Cadangkan basis data, kemudian gunakan phpMyAdmin untuk menjalankan migrasi 9G setelah fase sebelumnya siap. Periksa status melalui `GET /api/v1/health/push-schema`. [Migrasi MySQL](../database/09g-migration.md)
3. Setel `FRONTEND_ORIGIN` sesuai origin publik yang tepat. Pertahankan cookie HttpOnly, Secure pada produksi, CSRF, serta pemisahan akses anggota dan admin. Setel `WEB_PUSH_ENABLED=true` dan pasang pasangan kunci VAPID serta kunci enkripsi yang sama pada API dan worker. [Konfigurasi VAPID](../push/vapid-configuration.md)
4. Jalankan API dengan `npm start` dan worker dengan `npm run worker:push` dari folder backend. Gunakan pengawas proses, seperti systemd atau container yang selalu berjalan. Izinkan akses worker ke MySQL dan tujuan layanan push yang disetujui. Pantau heartbeat dan status agregat melalui `GET /api/v1/health/web-push`.

Untuk Laragon, jalankan `npm run dev` pada masing-masing frontend dan backend. Jalankan `npm run worker:push:dev` dari folder backend untuk pengujian worker. Untuk memeriksa PWA lokal, jalankan build frontend lalu `npm run preview:pwa`. Preview di `http://localhost:3010` memproksi `/api` ke backend pada port 3001. Gunakan origin preview itu pada konfigurasi backend selama uji.

Sebelum membuka Web Push untuk anggota, uji dengan akun terisolasi. Beri izin melalui Profil, kirim pesan uji, lalu catat penerimaan penyedia dan kemunculan pada perangkat secara terpisah. Jadwalkan satu kegiatan fixture, tutup aplikasi, dan pastikan worker, MySQL, dan internet tetap aktif. Setelah pesan terlihat, buka rinciannya, catat perawatan melalui aplikasi, dan cabut perangkat. Uji perangkat iOS dan Android secara terpisah.

Untuk menghentikan layanan segera, nonaktifkan worker dan matikan `WEB_PUSH_ENABLED` pada API serta worker. Jalankan ulang proses dengan konfigurasi tersebut. Pengingat dalam aplikasi tetap mengikuti Condition Engine. Simpan tabel pengiriman untuk pemeriksaan dan pertahankan pasangan kunci lama untuk rollback yang sah. Bila kunci enkripsi hilang, cabut langganan yang tidak dapat dibaca lalu minta perangkat diaktifkan kembali.
