# Lokasi cuaca kebun

Buka Cuaca Tani di Beranda atau **Lokasi dan cuaca** di Profil. Ketik minimal dua karakter nama kota, kecamatan, atau desa. Tekan **Cari lokasi** atau Enter untuk langsung mencari, atau tunggu sejenak setelah mengetik. Anda dapat menambahkan nama provinsi setelah koma, misalnya Banjar, Jawa Barat. Pilih kandidat dan tekan **Gunakan lokasi ini** setelah meninjaunya. **Coba cari lagi** memakai nama yang sama setelah gangguan atau batas waktu. Lokasi sebelumnya tetap berlaku sampai lokasi baru tersimpan.

**Gunakan lokasi saya** meminta satu pembacaan posisi. Pencarian dapat dibatalkan sambil menunggu. Jika izin ditolak, waktu pencarian habis, atau koordinat tidak valid, gunakan pencarian manual. Layar peninjauan menampilkan *Area lokasi perangkat* dan menerima nama opsional. Zona cuaca diperoleh dari jawaban penyedia. Jika konfirmasi gagal, lokasi tersimpan sebelumnya masih dapat digunakan.

**Hapus lokasi** memerlukan konfirmasi. Setelah server menerima penghapusan, ringkasan kembali ke keadaan tanpa lokasi. Preferensi perangkat peramban dikelola melalui pengaturan situs pada peramban tersebut.

## Penyimpanan MySQL

Satu anggota mempunyai satu lokasi utama bagi semua Pet. Nilai lama `region` dan label pada setiap Pet tetap memiliki makna masing-masing. Untuk Pet di tempat lain, gunakan saran sebagai panduan umum. Skema Phase 9E tetap memakai tabel `user_preferences` yang sudah tersedia. Penulisan menargetkan jalur JSON milik cuaca dalam transaksi sesi anggota.

| Kunci `preferences_json` | Isi |
| --- | --- |
| `weatherLocation` | Objek versi 1 dengan sumber, label, lintang dan bujur yang dibulatkan, zona IANA cuaca, kode negara bila terverifikasi, dan waktu konfirmasi |
| `weatherOnboardingDismissed` | Boolean yang mengikuti penundaan, penyimpanan, atau penghapusan lokasi |
| `weatherSkyMode` | `garden` sebagai pilihan awal atau `device` |

`weatherLocation` dihapus dari JSON saat anggota memilih penghapusan. Preferensi zona perawatan memakai kolom `timezone` dan kunci konfirmasi yang sudah ada. Override per Pet dapat diperkenalkan melalui resolver lokasi jika cakupan budidaya meluas.
