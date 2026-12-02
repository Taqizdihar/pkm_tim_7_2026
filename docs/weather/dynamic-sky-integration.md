# Langit Beranda mengikuti cuaca kebun

Beranda memakai lima gambar langit WebP yang sudah disetujui. Preferensi **Tampilan langit** di Profil memilih waktu perangkat atau suasana kebun. Mode kebun memakai kondisi dan waktu matahari dari prakiraan segar untuk lokasi yang tersimpan. Header tetap menampilkan tanggal dan sapaan perangkat. Lihat [zona waktu dan cahaya](timezone-and-sunlight.md).

Fase dan cuaca punya atribut terpisah untuk pemeriksaan browser. `data-sky-phase` menunjukkan fase gambar. `data-weather-visual` menunjukkan perlakuan cuaca. Kondisi saat ini mengikuti estimasi model yang masih segar dan masuk dalam toleransi waktu 90 menit. Cuaca tak dikenal menampilkan gambar fase saja, sedangkan data tersimpan yang kedaluwarsa mengembalikan langit ke waktu perangkat.

Langit berada di belakang konten. Awan dan kabut memakai gradasi terisolasi, dengan warna dingin untuk awan tebal dan gelap lembut untuk menahan terang bulan saat malam mendung. Gerimis memakai enam guratan, hujan sepuluh, dan petir dua belas. Animasi awan dan hujan selesai dalam empat detik, berhenti sementara saat panel membuka atau halaman tersembunyi, dan menjadi statis pada pengaturan pengurangan gerak. Lapisan memiliki `aria-hidden` dan `pointer-events: none`. Isi dan kontrol mempertahankan kontras siang atau malam sesuai fase.

Warna krem dan hijau tetap mendominasi kartu agar keadaan Pet dan tugas mudah dibaca. Gambar langit memudar ke gading yang sama dengan permukaan Beranda. Perubahan cuaca hanya terjadi di langit terluar. Kolam, media tanaman, dan kandang mempertahankan ilustrasi, batas pudar, ukuran, serta titik interaksi masing-masing. Pembaruan cuaca tidak mengganti kunci renderer Pet. Bulan adalah bagian dekoratif dari ilustrasi malam.

Pemeriksaan otomatis pada `src/utils/gardenSky.test.ts` mencakup batas fase, peralihan tanggal dan tahun antar zona Indonesia, cahaya hari pendek, data tidak lengkap, kondisi tidak dikenal, dan kedaluwarsa. Skenario browser terpisah memeriksa lapisan kabut dan petir, kontras terhadap kontrol Beranda, serta perilaku pengurangan gerak.
