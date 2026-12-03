# Migrasi mesin kondisi Phase 9C

Gunakan MySQL 8.0.30 atau versi MySQL 8 yang kompatibel dengan constraint, `DATETIME(3)`, `JSON_TABLE`, dan generated column. Prasyaratnya skema serta katalog Phase 01–06, DDL Phase 9B, dan foreign key sumber bertipe `BIGINT UNSIGNED`. Untuk database terisi, gunakan urutan migrasi yang sudah tercatat dalam [README](../../README.md).

1. Buka **phpMyAdmin → dewi_sri → SQL**. Periksa `SELECT DATABASE(), VERSION();`.
2. Jalankan [DDL Phase 9C](09c_condition_engine_ddl.sql). Skrip memakai `USE` dan nama tabel serta referensi foreign key yang berkualifikasi `dewi_sri`.
3. Verifikasi hasil dengan query terpisah di bawah. Periksa juga `GET /api/v1/health/care-condition-schema` untuk `status: "ready"`.
4. Masuk sebagai anggota. Pet aktif yang kepemilikannya terkonfirmasi memperoleh batas pelacakan pada inisialisasi pertama. Pet baru atau yang dikonfirmasi memperoleh batas tersebut dalam transaksi pencatatannya.

Ketiga tabel tambahan menerima data dari alur aplikasi. Riwayat fisik, metrik legacy, transaksi poin, dan profil Phase 9B tetap tersedia. Instalasi ini hanya membutuhkan DDL. MySQL melakukan commit implisit ketika menjalankan DDL. Jika tabel sudah ada, `CREATE TABLE IF NOT EXISTS` mempertahankan definisinya. Bila readiness melaporkan `incompatible`, cocokkan `SHOW CREATE TABLE`, constraint, dan indeks dengan skrip ini, lalu terapkan koreksi yang sesuai.

```sql
USE `dewi_sri`;
SELECT DATABASE(), VERSION();

SHOW CREATE TABLE cultivation_condition_tracking;
SHOW CREATE TABLE care_schedule_revisions;
SHOW CREATE TABLE care_schedule_occurrences;

SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE,
       GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS index_columns
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA=DATABASE()
  AND TABLE_NAME IN ('cultivation_condition_tracking','care_schedule_revisions','care_schedule_occurrences')
GROUP BY TABLE_NAME, INDEX_NAME, NON_UNIQUE;

SELECT TABLE_NAME, CONSTRAINT_TYPE, CONSTRAINT_NAME
FROM information_schema.TABLE_CONSTRAINTS
WHERE CONSTRAINT_SCHEMA=DATABASE()
  AND TABLE_NAME IN ('cultivation_condition_tracking','care_schedule_revisions','care_schedule_occurrences')
ORDER BY TABLE_NAME, CONSTRAINT_NAME;
```

Pemeriksaan awal pada `dewi_sri` MySQL 8.0.30 menemukan ketiga tabel Phase 9C belum tersedia. Pemasangan, pengulangan DDL, dan skenario penulisan dilakukan pada skema fixture. Saat tabel belum tersedia, aplikasi menampilkan status persiapan Phase 9C dan alur Phase 9B tetap tersedia. Skema Phase 9C yang tidak lengkap menolak penulisan yang berpotensi membuat log ganda. Untuk pengujian, gunakan salinan skrip yang mengganti semua pemilih dan nama skema berkualifikasi dengan skema terisolasi.

Jika kontrak lama juga memiliki tabel Web Push, ikuti [perbaikan kompatibilitas Phase 10E](10e-schedule-repair.md). Prosedur tersebut memeriksa dan mengarsipkan enam tabel terkait menurut dependensinya.
