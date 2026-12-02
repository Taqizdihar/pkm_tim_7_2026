# Resolusi jadwal perawatan

Endpoint anggota membaca Pet berdasarkan ID dan sesi anggota. Pet arsip menyimpan rencana lamanya dan tidak masuk jadwal aktif. Pet lama yang belum dikonfirmasi kepemilikannya tetap dapat ditinjau sebelum dijadwalkan.

1. Profil terbit saat ini ditawarkan sebagai rekomendasi. Anggota meninjau konteks dan memilih **Gunakan jadwal rekomendasi**, **Atur sendiri**, atau **Nanti saja**.
2. Penerimaan menyimpan ID versi, zona waktu Pet, tanggal lokal mulai, waktu konfirmasi dan konteks opsional. Versi terbit yang berubah saat dialog terbuka menghasilkan konflik; dialog memuat rekomendasi terbaru. Rencana lama tetap berlaku sampai versi baru diterima.
3. Resolver hanya memakai tindakan aktif yang sesuai dengan spesies. Mode eksplisit berlaku per tindakan. Tanpa mode eksplisit, jadwal sendiri aktif berarti `custom`, hanya baris nonaktif berarti `paused`, dan tindakan tanpa baris mengikuti bawaan bila ada.
4. `inherit` memakai template versi yang diterima. `custom` memakai jadwal sendiri yang aktif. `paused` menjeda aksi dalam rencana. Kembali ke bawaan menonaktifkan baris jadwal sendiri dalam transaksi dan mempertahankan ID serta relasi log.
5. Respons membedakan kunci `default:{cultivationId}:{templateId}`, `custom:{scheduleId}` dan `recommended:{cultivationId}:{templateId}`. Ini adalah identitas definisi. Rekomendasi berada di respons rencana dan tidak masuk daftar efektif.

Bootstrap menambahkan definisi bawaan efektif dan ringkasan versi yang diterima. Daftar `schedules` tetap menampilkan baris sendiri termasuk yang nonaktif untuk pengelolaan. Label tindakan lama, `id` dan `doneOn` tetap tersedia. Modul menjajarkan status tampilan dengan mode tindakan, kepemilikan, dan kelayakan tanggal lokal.

## Penyelesaian

Anggota hanya dapat menyelesaikan jadwal **perawatan langsung** miliknya dengan ID jadwal sendiri. Untuk mingguan atau interval, server memeriksa kelayakan hari setempat. Retry menggunakan `client_event_id`, dan penyelesaian yang telah terhubung pada `schedule_id + local_date` tidak mengulang efek perawatan. Pemeriksaan dan bawaan tampil sebagai definisi. Hasil dari keduanya menunggu mekanisme Phase 9C.

Alur perawatan individual atau Rawat Bersama tetap mencatat tindakan fisik yang dipilih. Agar kompatibel, masing-masing log dapat terhubung ke satu jadwal harian lama tanpa metadata yang sudah mencapai jam setempat dan belum selesai. Jadwal dengan ekstensi menunggu tindakan selesai dari baris spesifik atau mekanisme pencocokan Phase 9C. Rekomendasi, pengubahan mode, dan penerimaan rencana tidak membuat log, mengubah metrik, atau memberi poin.
