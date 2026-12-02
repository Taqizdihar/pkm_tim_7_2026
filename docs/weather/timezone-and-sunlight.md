# Zona waktu dan cahaya

Sapaan dan tanggal Beranda mengikuti zona IANA perangkat yang dibaca melalui `Intl.DateTimeFormat`. Jika perangkat mengembalikan zona yang tidak dikenal, aplikasi memakai `Asia/Jakarta`. Pembacaan zona waktu tidak meminta izin lokasi. Beranda memeriksa perubahan saat fokus, saat halaman kembali terlihat, dan setiap menit saat aktif.

Prakiraan memakai zona IANA dari Open-Meteo untuk koordinat kebun yang telah dikonfirmasi. Zona perangkat dapat berupa WITA saat anggota bepergian, lokasi prakiraan dapat tetap di Bandung, dan masing-masing Pet dapat memiliki zona jadwal sendiri. Anggota mengelola zona jadwal melalui alur perawatan yang sudah ada. Perubahan lokasi cuaca hanya mengubah preferensi cuaca.

Lapisan normalisasi menyimpan waktu model saat ini, prediksi per jam, matahari terbit, dan matahari terbenam sebagai instan ISO UTC. Tanggal prakiraan harian memakai tanggal lokal dari tengah malam harian penyedia dan offset detiknya. Pada `2026-12-02T16:30:00Z`, WIB masih bertanggal 2 Desember, sedangkan WITA dan WIT sudah bertanggal 3 Desember.

Di Jadwal, ringkasan memilih prakiraan dengan tanggal kalender yang sama dan menuliskan zona lokasi cuaca. Hari yang sudah lewat di zona jadwal atau zona cuaca tidak memuat prakiraan. Untuk saran terhadap jadwal siram langsung, instan `dueAt` juga harus jatuh dalam rentang saran dan pada tanggal yang dipilih di zona lokasi cuaca.

## Batas fase visual

| Fase | Dengan waktu matahari kebun | Waktu perangkat sebagai cadangan |
| --- | --- | --- |
| Pagi | Matahari terbit hingga tiga jam setelahnya | 05.00 hingga 08.59 |
| Siang | Akhir pagi hingga tiga jam sebelum matahari terbenam | 09.00 hingga 14.59 |
| Sore | Tiga jam hingga 30 menit sebelum matahari terbenam | 15.00 hingga 17.29 |
| Senja | 30 menit sebelum hingga 30 menit setelah matahari terbenam | 17.30 hingga 18.29 |
| Malam | Waktu selebihnya | Waktu selebihnya |

Siang dapat memendek pada hari dengan durasi cahaya singkat. Batas pagi dan sore dibatasi terhadap titik tengah sebelum senja agar urut. Jika waktu matahari hilang, terbalik, berbeda tanggal lokal, atau prakiraan telah kedaluwarsa, langit kembali memakai fase perangkat. Fase ini hanya menentukan ilustrasi.
