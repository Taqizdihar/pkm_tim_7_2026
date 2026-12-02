# Lease, retry, dan deduplikasi

Kunci unik `notification_id,subscription_id` menjaga satu baris pengiriman logis. Insert ulang mempertahankan percobaan, hasil, dan tenggat awal. Claim memakai transaksi MySQL dengan `FOR UPDATE SKIP LOCKED`. Worker memperbarui hasil berdasarkan ID, token lease, dan masa berlaku lease. Worker yang kehilangan lease tidak dapat menimpa hasil baru. Percobaan tersimpan sebelum jaringan dipanggil agar restart tetap mengikuti batas percobaan.

| Hasil | Tindakan |
| --- | --- |
| HTTP 2xx | Catat bahwa layanan push menerima permintaan. |
| HTTP 404 atau 410 | Akhiri percobaan dan cabut langganan itu. Kredensial perangkat dibersihkan dan pengiriman menunggu dilewati. |
| HTTP 401, 403, redirect, atau penolakan permanen lain | Akhiri percobaan dengan kode ringkas untuk investigasi. |
| HTTP 408, 429, 5xx, atau gangguan jaringan | Jadwalkan retry selama percobaan dan tenggat masih tersedia. |
| Tenggat habis atau keadaan menjadi tidak layak | Lewati pengiriman. |

Retry memakai jeda 30, 60, 120, dan 240 detik dengan tambahan jitter hingga 15 persen. `Retry-After` yang dapat dipahami menaikkan jeda ketika diperlukan. Retry yang melewati tenggat langsung dilewati. Pembatasan juga berlaku untuk hasil yang tidak pasti saat proses atau jaringan terputus. Provider dapat menerima percobaan awal sebelum putus, lalu menerima ulang percobaan berikutnya. Topik provider dan tag notifikasi stabil membantu menggabungkan tampilan yang berulang.

Tinjau ledger operasional sekitar 30 hari. Jika diperlukan, bersihkan baris terminal lewat prosedur operator setelah memastikan peristiwa sudah di luar jendela kesegaran semua worker dan seluruh lease sudah berakhir. Cadangkan metadata yang diperlukan untuk audit. Pertahankan baris untuk semua kejadian yang masih bisa dikirim sehingga pembersihan tidak mengulang antrean. Worker tidak menghapus riwayat perawatan atau kotak masuk anggota.
