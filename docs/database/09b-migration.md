# Migrasi Phase 9B

## Database baru

Buat database `dewi_sri` dengan `utf8mb4` dan InnoDB, kemudian jalankan SQL `01` sampai `06` satu kali sesuai urutan di README. Setelah katalog dan Multi-Pet siap, jalankan [DDL 09B](09b_species_care_profiles_ddl.sql) lalu [seed 09B](09b_species_care_profiles_seed.sql).

## Database yang sudah berisi data

1. Buka **phpMyAdmin → dewi_sri → SQL**. Pastikan `SELECT DATABASE(), VERSION();` menunjukkan `dewi_sri` dan MySQL 8.0.30 atau instalasi MySQL 8 yang sudah diverifikasi. Kedua skrip Phase 9B secara eksplisit memilih `USE dewi_sri;` dalam kontrak SQL.
2. Periksa tabel `users`, `species`, `species_care_actions`, `care_actions`, `user_cultivations`, dan `care_schedules` beserta kolom Phase 06. Foreign key Phase 9B mengikuti `BIGINT UNSIGNED` dan memakai InnoDB.
3. Tempel dan jalankan **DDL 09B**. `CREATE TABLE IF NOT EXISTS` meneruskan tabel yang sudah cocok. DDL MySQL melakukan implicit commit. Jika terhenti, periksa `SHOW CREATE TABLE` untuk tabel yang telah dibuat sebelum meneruskan. Lengkapi hanya DDL yang belum ada. Untuk tabel yang sudah ada dengan struktur berbeda, cocokkan kolom, kunci, indeks, dan foreign key terlebih dahulu.
4. Jika draf belum ada, tempel **seed 09B** satu kali. Akun MySQL memerlukan hak membuat temporary table dan routine. Skrip memakai `DELIMITER //` untuk membentuk routine dengan transaksi dan rollback DML. Bila editor SQL menyediakan medan delimiter sendiri, gunakan delimiter yang ditetapkan pada bagian routine dan kembali ke `;` untuk pemanggilan. Setelah pemetaan katalog gagal, MySQL menggulung balik sisipan. Bila klien berhenti sebelum cleanup, periksa `SHOW PROCEDURE STATUS WHERE Db='dewi_sri' AND Name='phase9b_seed_draft_profiles';` lalu hapus routine seed yang tertinggal dan ulangi setelah memperbaiki pemetaan. Temporary table berakhir bersama koneksinya.
5. Verifikasi hasil di bawah. Setiap spesies yang sudah punya standar dilewati seluruhnya oleh seed. Pengelola menerbitkan versi lewat CMS setelah meninjau kesesuaian sumber, jenis kegiatan, dan jadwal.

Lima tabel bersifat tambahan. Riwayat, jadwal lama, akun, aksi, Pet, metrik, dan kepemilikan tetap memakai tabel yang ada. Pada audit lokal MySQL 8.0.30, lima tabel telah tersedia dan pemeriksaan berikutnya menemukan 11 draf dan 38 template pemeriksaan. Instalasi ulang skrip awal pada database berisi data dapat mengulang ALTER lama.

```sql
USE `dewi_sri`;
SELECT DATABASE(), VERSION();

SELECT TABLE_NAME, COUNT(*) AS foreign_keys
FROM information_schema.REFERENTIAL_CONSTRAINTS
WHERE CONSTRAINT_SCHEMA=DATABASE()
  AND TABLE_NAME IN ('species_care_profiles','species_default_schedules',
    'cultivation_care_plans','cultivation_care_action_preferences','care_schedule_rules')
GROUP BY TABLE_NAME;

SELECT s.slug,p.version,p.status,COUNT(d.id) AS template_count
FROM species_care_profiles p
JOIN species s ON s.id=p.species_id
LEFT JOIN species_default_schedules d ON d.care_profile_id=p.id
GROUP BY s.slug,p.id
ORDER BY s.slug,p.version;

SELECT COUNT(*) AS wrong_species
FROM species_default_schedules d
JOIN species_care_profiles p ON p.id=d.care_profile_id
JOIN species_care_actions a ON a.id=d.species_care_action_id
WHERE a.species_id<>p.species_id;

SELECT status,COUNT(*) FROM species_care_profiles GROUP BY status;
SELECT task_kind,COUNT(*) FROM species_default_schedules GROUP BY task_kind;
```

Hasil instalasi awal yang diharapkan ialah lima tabel baru, 11 versi 1 berstatus `draft`, 38 template `check`, dan `wrong_species = 0`. Jika satu jenis hilang atau kode aksi tidak aktif/ambigu, seed memberikan pesan kesalahan dan membatalkan seluruh sisipan. Seed memetakan slug dan hubungan katalog, termasuk kategori Cabai yang sudah ada.
