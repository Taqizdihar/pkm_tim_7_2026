# Kelayakan pengingat perangkat

Baris `member_notifications` dari Phase 9D menjadi sumber pengiriman. Setelah rekonsiliasi, worker memeriksa akun, pengaturan pengingat, langganan, dan keadaan notifikasi. Pengingat yang sudah dibaca, ditutup, atau diselesaikan dikeluarkan dari pengiriman. Pendaftaran perangkat menerima kejadian yang dipicu sejak pendaftaran aktif.

| Sumber | Perilaku |
| --- | --- |
| Perawatan tiba waktunya | Satu pengiriman logis per pengingat dan perangkat. Tenggat pengiriman juga dibatasi oleh akhir toleransi perawatan. |
| Perawatan belum tercatat | Pengingat berikutnya tersedia untuk kegiatan dengan prioritas penting atau esensial. Rekonsiliasi menutup pengingat tiba waktunya ketika kegiatan beralih ke terlambat. |
| Kekhawatiran hasil pemeriksaan | Satu pengingat terpisah saat hasil pemeriksaan anggota masih memerlukan tindak lanjut. |

`PUSH_EVENT_MAX_AGE_SECONDS` menetapkan umur maksimum sejak kejadian. `PUSH_DELIVERY_TTL_SECONDS` membatasi waktu kirim dari saat masuk antrean. Worker mengambil tenggat paling awal di antara kedua batas waktu, kedaluwarsa langganan, dan akhir toleransi untuk pengingat tiba waktunya. Batas ini menghindari pengiriman tumpukan pengingat lama setelah worker kembali aktif. Riwayat di kotak masuk tetap mengikuti aturan Phase 9D.

Sebelum pengiriman, worker memeriksa lagi kepemilikan pengingat, preferensi, status akun, persetujuan perangkat, dan alasan tindakan dari Condition Engine. Jika kegiatan sudah dicatat, pengiriman yang masih menunggu dilewati. Balapan masih bisa terjadi setelah pemeriksaan terakhir dan saat layanan push menerima permintaan. Payload hanya memuat versi, jenis, dan ID pengingat internal. Data terbaru diambil lewat aplikasi yang sudah mengautentikasi anggota setelah notifikasi dibuka.
