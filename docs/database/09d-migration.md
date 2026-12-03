# Migrasi Phase 9D

Perluasan pada MySQL 8.0.30 menambahkan satu tabel `member_notifications`. Agenda memakai kegiatan Phase 9C. Jalankan SQL melalui phpMyAdmin setelah memeriksa skema aktif dan mencadangkan database.

## Periksa kompatibilitas Phase 9C

1. Jalankan `SELECT DATABASE(),VERSION();` pada `dewi_sri`.
2. Buka `GET /api/v1/health/care-condition-schema`. Gunakan kontrak [DDL Phase 9C](09c_condition_engine_ddl.sql).
3. Jika statusnya `ready`, lanjutkan ke pemasangan Phase 9D. Jika tabel belum ada, gunakan [panduan Phase 9C](09c-migration.md). Jika statusnya `incompatible`, identifikasi struktur dan isi sebelum mengambil tindakan.

Audit pada 2 Desember 2026 mengonfirmasi `incompatible`. Instalasi aktif memakai `tracking_started_at`, `source_schedule_id`, `source_template_id`, `definition_hash`, `active_source_key`, `activity_label`, `condition_reason_code`, `status`, `grace_deadline_at_utc`, `completed_at_utc`, dan `completion_event_id`. Seluruh tabel lama memiliki 0 baris pada saat audit. Pemeriksaan versi tidak diubah.

### Perbaikan manual untuk instalasi lama yang kosong

Jika tabel Web Push Phase 9G sudah ada, gunakan [prosedur enam tabel Phase 10E](10e-schedule-repair.md). Langkah berikut berlaku untuk instalasi lama tanpa dependensi Web Push.

1. Hentikan penulisan aplikasi dan cadangkan database. Periksa lagi jumlah baris tabel `cultivation_condition_tracking`, `care_schedule_revisions`, `care_schedule_occurrences`, dan `member_notifications`.
2. Jika keempat tabel masih kosong dan cocok dengan hasil audit, impor [skrip pengarsipan struktur lama](09c_legacy_empty_contract_repair.sql) sebagai satu berkas. Skrip memeriksa kolom penanda, memblokir tabel yang sudah terisi atau FK dari tabel lain, lalu memindah keempat nama dalam satu `RENAME TABLE`. Nama `legacy_09*` mempertahankan struktur lama serta rantai FK-nya. Jika phpMyAdmin berhenti pada preflight, simpan pesan kesalahan dan tinjau penyebabnya. Prosedur sementara `dewi_sri_09c_archive_empty_legacy` dapat dihapus sebelum percobaan ulang.
3. Jalankan [DDL Phase 9C](09c_condition_engine_ddl.sql), kemudian [DDL Phase 9D](09d_member_notifications_ddl.sql). Jangan jalankan ulang skrip pengarsipan setelah keempat nama lama sudah dipindah. MySQL menjalankan commit implisit untuk DDL. Bila pemasangan terhenti sesudah pengarsipan, lanjutkan dari DDL kanonis yang belum selesai.
4. Untuk instalasi lama yang sudah terisi, hentikan prosedur ini. Pemetaan data perlu mencakup batas pelacakan, snapshot dan sidik jari definisi, status historis, relasi log, dan metadata kekhawatiran. Uji migrasi data tersebut pada salinan terisolasi sebelum mengubah database aktif.

## Pasang dan verifikasi

- Jalankan [DDL Phase 9D](09d_member_notifications_ddl.sql) setelah Phase 9C siap. `CREATE TABLE IF NOT EXISTS` mempertahankan tabel Phase 9D yang sudah sesuai.
- Periksa `SHOW CREATE TABLE member_notifications;`. Cocokkan deduplikasi `(user_id, occurrence_id, notification_kind)`, FK ke `users` dan `care_schedule_occurrences`, tipe waktu UTC, indeks kotak masuk, dan constraint lifecycle.
- `GET /api/v1/health/notification-schema` menampilkan kesiapan gabungan. `notificationTableStatus` dan `conditionStatus` membantu menelusuri sumber masalah. Bila migrasi notifikasi masih belum tersedia, agenda tetap dapat dipakai pada skema Phase 9C yang siap.
- Alur pengarsipan dan pengulangan DDL diuji di skema terisolasi menggunakan struktur instalasi asli. Pemeriksaan database pemilik bersifat baca-saja.
