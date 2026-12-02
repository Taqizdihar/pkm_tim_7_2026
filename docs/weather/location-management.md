# Lokasi cuaca kebun

Buka Cuaca Tani di Beranda atau **Lokasi dan cuaca** di Profil. Cari kota atau kecamatan dengan minimal tiga karakter, lalu cocokkan wilayah administratif pada hasil. Pilih kandidat dan tekan **Gunakan lokasi ini** setelah meninjaunya. **Nanti saja** menyimpan pilihan menunda. Pengguna dapat kembali dari Cuaca Tani maupun Profil.

**Gunakan lokasi saya** meminta satu pembacaan posisi setelah ditekan. Layar peninjauan menampilkan *Area lokasi perangkat* dan menerima nama ramah opsional. Zona cuaca diperoleh dari jawaban penyedia. Jika konfirmasi gagal, lokasi tersimpan sebelumnya masih dapat digunakan.

**Hapus lokasi** memerlukan konfirmasi. Setelah server menerima penghapusan, ringkasan kembali ke keadaan tanpa lokasi. Preferensi perangkat peramban dikelola melalui pengaturan situs pada peramban tersebut.

## Penyimpanan MySQL

Satu anggota mempunyai satu lokasi utama bagi semua Pet. Nilai lama `region` dan label pada setiap Pet tetap memiliki makna masing-masing. Untuk Pet di tempat lain, gunakan saran sebagai panduan umum. Skema Phase 9E tetap memakai tabel `user_preferences` yang sudah tersedia. Penulisan menargetkan jalur JSON milik cuaca dalam transaksi sesi anggota.

| Kunci `preferences_json` | Isi |
| --- | --- |
| `weatherLocation` | Objek versi 1 dengan sumber, label, lintang dan bujur yang dibulatkan, zona IANA cuaca, kode negara bila terverifikasi, dan waktu konfirmasi |
| `weatherOnboardingDismissed` | Boolean yang mengikuti penundaan, penyimpanan, atau penghapusan lokasi |
| `weatherSkyMode` | `garden` sebagai pilihan awal atau `device` |

`weatherLocation` dihapus dari JSON saat anggota memilih penghapusan. Preferensi zona perawatan memakai kolom `timezone` dan kunci konfirmasi yang sudah ada. Override per Pet dapat diperkenalkan melalui resolver lokasi jika cakupan budidaya meluas.
