# Revisi jadwal

Definisi efektif dari Phase 9B memakai identitas `custom:{scheduleId}` atau `default:{cultivationId}:{templateId}`. Snapshot JSON menyimpan asal, versi profil, asosiasi tindakan, jenis tugas, label, jam, zona, tanggal mulai, pengulangan, toleransi, prioritas, alasan, dan petunjuk. Sidik jari SHA-256 berasal dari isi operasional dengan urutan field yang tetap. Kolom FK menjaga keterlacakan ke jadwal, template, profil, dan tindakan. Label, zona, dan aturan historis dibaca dari snapshot.

Interval revisi berbentuk `[effective_from_utc, effective_until_utc)`. Perubahan aturan, override, pause, pengarsipan, atau hilangnya tindakan aktif menutup revisi. Aktivasi berikutnya memulai revisi baru. Indeks unik mengatur urutan versi dan satu revisi terbuka per sumber pada setiap Pet.

Operasi anggota yang dapat mengubah aturan menyinkronkan definisi sebelum dan sesudah perubahan dengan satu waktu di dalam transaksi anggota. Konfirmasi atau penciptaan Pet menginisialisasi pelacakan ketika kepemilikan sudah tercatat. Perubahan katalog yang menonaktifkan atau mengubah definisi efektif menutup revisi terdampak dengan waktu transaksi admin. Reaktivasi atau label baru masuk pada rekonsiliasi anggota berikutnya. Proses admin menargetkan revisi terdampak melalui FK tindakan dan tidak mengambil kunci baris semua anggota.

Kegiatan terbuka yang sudah dibuat untuk waktu di luar revisi lama berubah menjadi `cancelled` dengan alasan. Kegiatan lampau dan hasil selesai mempertahankan jam, lokasi, label, bobot, dan deadline. Satu rutinitas per tanggal lokal dipertahankan ketika waktu dipindah sesudah kegiatan sah untuk tanggal itu. Kunci jadwal sendiri memakai ID jadwal. Kunci rutinitas bawaan memakai asosiasi tindakan dan rule key sehingga versi profil baru dengan rutinitas yang sama tidak menggandakan satu hari. Rutinitas lain dengan jam yang berbeda tetap dapat mempunyai kegiatan sendiri.

Perubahan manual pada baris jadwal di luar alur aplikasi tidak memiliki timestamp riwayat yang dapat dipercaya. Sinkronisasi berikutnya memakai waktu pengamatan yang diketahui dan mempertahankan snapshot terdahulu.
