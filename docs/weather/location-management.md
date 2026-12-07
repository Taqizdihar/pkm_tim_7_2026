# Lokasi cuaca kebun

Buka Cuaca Tani di Beranda atau **Lokasi dan cuaca** di Profil. Ketik minimal dua karakter nama kabupaten/kota, kecamatan, atau desa/kelurahan. Tekan **Cari lokasi** atau Enter untuk langsung mencari, atau tunggu sejenak setelah mengetik. Tambahkan wilayah induk setelah koma bila perlu, misalnya **Cipagalo, Bojongsoang**. Pilih desa atau kelurahan langsung dari daftar. Memilih kecamatan membuka daftar desa dan kelurahan. Memilih kabupaten atau kota membuka daftar kecamatan terlebih dahulu. Tinjau hierarki lokasi lalu tekan **Gunakan lokasi ini**. **Coba cari lagi** memakai nama yang sama setelah gangguan. Lokasi sebelumnya tetap berlaku sampai lokasi baru tersimpan.

**Gunakan lokasi saya** meminta satu pembacaan posisi. Pencarian dapat dibatalkan sambil menunggu. Jika izin ditolak, waktu pencarian habis, atau koordinat tidak valid, gunakan pencarian manual. Layar peninjauan menampilkan *Area lokasi perangkat* dan menerima nama opsional. Prakiraan mencantumkan zona area yang dikembalikan oleh penyedia. Jika semua penyedia sedang gagal, konfirmasi GPS tetap menyimpan posisi bulat. UTC digunakan sebagai zona sementara untuk lokasi tersebut sampai panel menerima prakiraan.

## Pencocokan kode BMKG

- **Pencarian manual** menggunakan nama dan kode wilayah dari BIG ketika penyedia utama adalah BMKG dan negara pencarian adalah Indonesia. Pilihan kecamatan dan kabupaten/kota membuka daftar anak berdasarkan kode induk. Hanya desa atau kelurahan dapat dikonfirmasi dari daftar BIG. Server memverifikasi ulang kode dan menyimpan label lengkap. Titik tengah batas terluar yang dibulatkan digunakan sebagai perkiraan untuk prakiraan cadangan Open-Meteo.
- **Pencarian GeoNames** tetap tersedia ketika pencarian utama tanpa lingkup wilayah gagal atau tidak menghasilkan kecocokan. ID numerik yang ada tetap berlaku. Untuk kandidat ini server masih memeriksa apakah titik publik dan hierarki cocok dengan poligon BIG sebelum mengaitkan kode BMKG.
- **GPS** mengirim sel sekitar titik yang telah dibulatkan ke dua desimal. Server hanya menerima satu poligon desa/kelurahan yang mencakup seluruh sel tersebut. Sel di perbatasan, poligon yang belum tersedia, dan hasil ganda memakai Open-Meteo.
- **Lokasi lama** diperiksa saat prakiraan pertama diminta. Pencocokan manual untuk lokasi lama memakai label dan titik bulat yang tersimpan. Anggota dapat memilih ulang lokasi untuk memverifikasi titik publik kandidat.

Sumber kode adalah kolom `KDEPUM` pada layer publik [Batas Wilayah Administrasi Desa/Kelurahan BIG](https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0), item `8254536621ae45af8eb8948a6db324cc`, diperiksa 7 Desember 2026. Aplikasi memakai versi layer daring BIG dan tidak mengunduh atau menyimpan shapefile. Saat BIG mengganti layer, periksa kembali field `KDEPUM`, `WADMKD`, `WADMKC`, `WADMKK`, `WADMPR` dan jalankan uji titik serta sel pembulatan sebelum memperbarui URL adapter. Respons lookup dibatasi 256 KiB.

**Hapus lokasi** memerlukan konfirmasi. Setelah server menerima penghapusan, ringkasan kembali ke keadaan tanpa lokasi. Preferensi perangkat peramban dikelola melalui pengaturan situs pada peramban tersebut.

## Penyimpanan MySQL

Satu anggota mempunyai satu lokasi utama bagi semua Pet. Nilai lama `region` dan label pada setiap Pet tetap memiliki makna masing-masing. Untuk Pet di tempat lain, gunakan saran sebagai panduan umum. Skema Phase 9E tetap memakai tabel `user_preferences` yang sudah tersedia. Penulisan menargetkan jalur JSON milik cuaca dalam transaksi sesi anggota.

| Kunci `preferences_json` | Isi |
| --- | --- |
| `weatherLocation` | Objek versi 1 dengan sumber, label, koordinat bulat, zona IANA, kode negara bila tersedia, waktu konfirmasi, dan `adm4` opsional yang diverifikasi server |
| `weatherOnboardingDismissed` | Boolean yang mengikuti penundaan, penyimpanan, atau penghapusan lokasi |
| `weatherSkyMode` | `garden` sebagai pilihan awal atau `device` |

`weatherLocation` dihapus dari JSON saat anggota memilih penghapusan. Preferensi zona perawatan memakai kolom `timezone` dan kunci konfirmasi yang sudah ada. Override per Pet dapat diperkenalkan melalui resolver lokasi jika cakupan budidaya meluas.
