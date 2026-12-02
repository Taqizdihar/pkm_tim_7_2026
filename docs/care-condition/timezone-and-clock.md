# Zona waktu dan jam server

Waktu server UTC mengatur revisi, pelacakan, evaluasi, dan kelayakan pencatatan. UI memakai ISO UTC dari API dan menampilkan label WIB, WITA, WIT atau zona IANA yang sesuai. Tanggal Beranda dan Dynamic Sky mengikuti perangkat secara terpisah.

Setiap kegiatan menyimpan zona dan jam setempat dari revisinya. Perhitungan harian, mingguan, dan interval memakai hari kalender lokal. Mask mingguan mengikuti Senin 1 hingga Minggu 64. Konversi DST memakai waktu pertama pada jam berulang. Jam lokal yang tidak ada pada peralihan DST dilewati ketika membentuk kegiatan dan ditolak sebagai input retrospektif.

Input eksplisit pada kegiatan memakai zona kegiatan tersebut. Perawatan tanpa target memakai zona rencana atau preferensi akun. Perubahan zona menutup revisi yang relevan dan membentuk aturan baru. Waktu serta zona historis tetap tersimpan. Refresh frontend memakai selisih `evaluatedAt` dan `nextEvaluationAt` dari server, sama untuk seluruh Pet. Setelah kembali ke halaman atau ketika mendekati perubahan waktu, aplikasi meminta kondisi terbaru dan mempertahankan hasil terakhir saat koneksi terputus.
