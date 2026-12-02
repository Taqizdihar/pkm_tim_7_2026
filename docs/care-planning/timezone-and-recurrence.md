# Zona waktu dan pengulangan

Sapaan, tanggal Beranda, dan Dynamic Sky mengikuti perangkat. Preferensi akun memasok zona awal bagi rencana dan jadwal baru. Anggota dapat memilih zona IANA atau memilih zona perangkat secara eksplisit. Server memvalidasi zona dengan `Intl.DateTimeFormat`; browser tidak memerlukan GPS. WIB, WITA, dan WIT masing-masing memakai `Asia/Jakarta`, `Asia/Makassar`, dan `Asia/Jayapura`.

Nilai WIB awal pada `user_preferences.timezone` tetap dapat dipakai sebagai saran. Asal konfirmasi tersimpan dalam `preferences_json` sebagai `cultivationTimezoneConfirmed` dan `cultivationTimezoneSource`. Penyimpanan preferensi menggabungkan kunci ini dengan data yang ada.

Zona pada rencana diterima dan tiap jadwal sendiri tersimpan secara terpisah. Perubahan akun atau perangkat tidak menulis ulang jadwal. Di rencana Pet, **Simpan pengaturan** mengubah zona bawaan. Pada editor jadwal sendiri, zona dapat diubah melalui **Pengaturan tambahan**. Mengubah zona menggunakan jam dinding setempat yang sama serta mempertahankan tanggal jangkar. Semua log yang sudah ada mempertahankan tanggalnya. Penerimaan versi baru menentukan jangkar baru dari tanggal lokal penerimaan.

- **Harian** berlaku setiap hari sejak tanggal mulai bila tersedia.
- **Hari tertentu** memakai tujuh bit Senin sampai Minggu dengan nilai 1, 2, 4, 8, 16, 32, 64. Mask 21 berarti Senin, Rabu, Jumat.
- **Interval** memakai 1 sampai 365 hari kalender lokal sejak tanggal mulai. Jadwal bawaan mengambil tanggal mulai dari penerimaan. Jadwal sendiri mengambil tanggal mulai dari aturan.
- Jadwal harian lama tanpa aturan tetap berjalan pada zona yang tersimpan. Toleransi 0–1440 menit dan prioritas menyimpan pengaturan untuk fase berikutnya.

Helper `recurrence.ts` menerima tanggal ISO dan jam lokal terpisah. Kalender menggunakan selisih hari sipil, sehingga perubahan DST tidak menggeser interval. Konversi `localToUtc` menghasilkan `null` untuk jam yang hilang dan memilih instan pertama jika jam terjadi dua kali. Indeks kalender digunakan untuk aritmetika hari, sementara konversi zona tetap eksplisit.
