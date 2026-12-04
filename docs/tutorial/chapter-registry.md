# Registri panduan Dewi Sri

`tutorialRegistry.ts` memuat teks Indonesia dan instruksi tampilan. Manifest `backend/src/modules/member/tutorial-catalog.ts` menentukan versi konten, ID langkah yang valid untuk tiap bab, dan urutan langkah. Frontend memakai manifest yang sama dengan validasi API. Satu langkah dapat muncul pada beberapa bab dengan ID yang sama, sementara progres tersimpan untuk masing-masing bab.

| ID | Judul | Cakupan |
| --- | --- | --- |
| `intro` | Panduan awal | Pengantar singkat Tutorial Budidaya dalam 16 langkah dengan Pet terkonfirmasi atau 17 tanpa Pet ketika kalender siap |
| `introduction` | Mengenal Dewi Sri | Beranda, Pet fokus, kategori dan pemilih Pet, reaksi virtual, rincian kondisi |
| `pet-management` | Menambah dan mengelola Pet | Pet Saya, tambah, nama dan jumlah, pengarsipan, dan pemulihan |
| `pet-care` | Merawat Pet | Kondisi, pencatatan, Rawat Bersama, Jurnal Perawatan, dan Perjalanan Tani |
| `cultivation-tutorial` | Belajar Tutorial Budidaya | Pilih tanaman, coba putar, jeda, ulang, baca tips, pindah langkah, lihat penyelesaian, dan kembali ke Beranda |
| `care-planning` | Mengatur rencana perawatan | Rekomendasi, jadwal sendiri, pengulangan, zona waktu, toleransi waktu, simpan |
| `schedule` | Menggunakan jadwal | Minggu, kalender bulanan, progres harian, filter, linimasa, kegiatan dan rutinitas |
| `notifications` | Melihat pengingat | Lonceng, kotak masuk, filter, tanda belum dibaca, kegiatan terkait, pengaturan |
| `weather` | Melihat cuaca kebun | Pilihan lokasi, sumber, cuaca sekarang, prakiraan, saran dan cuaca di Jadwal |
| `consultation` | Bertanya kepada Tanya Tani | Pertanyaan, foto, riwayat, pilihan prakiraan, dan keadaan layanan |
| `profile` | Mengatur aplikasi | Preferensi aplikasi, ubah informasi dan foto profil, akses kata sandi, dan bantuan |
| `app-installation` | Memasang Dewi Sri | Akses pemasangan, petunjuk perangkat, dan kondisi luring |
| `device-notifications` | Mengaktifkan notifikasi perangkat | Izin, status perangkat, dan pengelolaan langganan |

Setiap langkah menyebut layar, panel jika diperlukan, ID target semantik, judul dan satu instruksi. `interaction` mengaitkan target dengan perintah aman yang tetap. `when` memfilter langkah berdasarkan keadaan yang diketahui dari aplikasi. `optional` mengizinkan lewati langkah dan `fallback` memberikan penjelasan saat target tidak ditemukan.

Panduan awal menampilkan cara menambah Pet pada akun kosong, termasuk pilihan jenis, nama, dan representasi. Jika pengelolaan Pet sedang disiapkan, panduan menunjukkan pengumuman yang sudah ada di Beranda. Untuk akun berisi Pet, panduan membuka rincian Pet fokus dan menunjukkan cara menemukan pilihan pencatatan perawatan. Pilihan kategori dan pemilih Pet hanya diajarkan jika kontrolnya tampil. Jadwal dapat menampilkan ringkasan kosong atau penjelasan ketersediaan kalender. Rekomendasi, prakiraan, dan notifikasi mengikuti data yang tersedia saat bab dibuka.

Tambahkan langkah dengan ID yang stabil ke manifest dan sediakan isinya di registri. Letakkan langkah tujuan setelah aksi aman yang membuka layar atau panel terkait. Jika langkah lama dihapus pada versi mendatang, pertahankan ID bab dan pilih langkah pengganti yang masih berlaku saat anggota melanjutkan.
