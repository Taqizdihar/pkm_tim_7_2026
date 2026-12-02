# Keteraturan perawatan

Gunakan jendela 14 hari sejak saat evaluasi, tanpa melewati tanggal mulai pelacakan. Kegiatan selesai dalam toleransi bernilai 1, selesai sesudah toleransi bernilai 0,5, dan terbuka lewat toleransi bernilai 0. Kegiatan yang selesai sah sedikit lebih awal dapat masuk segera. Kegiatan mendatang yang masih terbuka, dibatalkan, belum diterima, atau masih dalam toleransi dikeluarkan.

Skor adalah `100 × jumlah(bobot × nilai) / jumlah(bobot)`, dibulatkan ke bilangan bulat. Bobot berasal dari prioritas snapshot. Rutin bernilai 1, penting 2, dan utama 3. Pemeriksaan yang melaporkan perhatian tetap merupakan pemeriksaan selesai. Laporannya ditampilkan terpisah.

`action1`, `action2`, dan `action3` memetakan ke `stat1`, `stat2`, dan `stat3`. Label anggota dibaca dari asosiasi tindakan katalog aktual. Skor keseluruhan memakai seluruh kegiatan yang memenuhi syarat, jumlah sampel berasal dari kegiatan itu, dan domain kosong memakai `null`. Kondisi saat ini ditentukan oleh alasan yang masih relevan, sehingga skor histori dapat berbeda dengan kondisi saat ini. Elus dan log fisik di luar jadwal tidak menambah sampel keteraturan.
