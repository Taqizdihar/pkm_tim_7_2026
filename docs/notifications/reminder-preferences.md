# Preferensi pengingat

**Pengingat dalam aplikasi** menggunakan `user_preferences.reminder_enabled` melalui pengaturan anggota. Saat dimatikan, aplikasi menghentikan pembuatan pengingat baru dan badge aktif menjadi nol. Riwayat tetap tersedia. Kegiatan dan kondisi Pet berjalan seperti biasa, termasuk laporan yang belum ditangani.

Saat dihidupkan kembali, rekonsiliasi memeriksa kandidat yang masih relevan dan menggunakan kunci deduplikasi yang sama. Pengingat yang sebelumnya ditutup atau selesai tetap berada pada status tersebut.
