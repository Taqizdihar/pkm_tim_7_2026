# Kontrak agenda dan notifikasi Phase 9D

`GET /api/v1/member/care-occurrences?from=YYYY-MM-DD&to=YYYY-MM-DD&cultivationId=...` memakai rentang tanggal lokal inklusif, maksimal 31 hari, dengan filter Pet opsional. Hasil membawa `items`, `evaluatedAt`, perkiraan `nextEvaluationAt`, dan `historyIncomplete`. Setiap item menyertakan ID kegiatan dan revisi, asal definisi, Pet, tanggal dan jam setempat, zona, UTC jatuh tempo, deadline, prioritas, label, hasil, waktu pelaksanaan dan pencatatan, serta kapabilitas pencatatan atau penanganan.

Agenda dapat mengurutkan `dueAt` dan menampilkan `localDate` serta zona sebagai konteks. Ringkasan harian menghitung kegiatan yang selesai dari kegiatan yang benar-benar bertanggal, dengan status dibatalkan dikeluarkan dari total aktif. Riwayat dapat menampilkan snapshot terlewat dan dibatalkan tanpa merekonstruksi label dari aturan terbaru. Pencatatan dan konfirmasi penanganan memakai endpoint kegiatan yang sudah tersedia.

Notifikasi tahap berikutnya dapat mendeduplikasi melalui ID kegiatan dan jenis notifikasi. Gunakan prioritas dan deadline snapshot serta status penyelesaian terkini. Bel Beranda saat ini membuka aktivitas berjalan. Sistem inbox, pengiriman, dan izin push berada pada roadmap berikutnya.
