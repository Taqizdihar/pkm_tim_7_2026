# Migrasi Phase 9G

Phase 9G menambahkan dua tabel InnoDB di MySQL 8.0.30. `member_push_subscriptions` menyimpan izin perangkat dan metadata langganan milik anggota. `member_push_deliveries` mencatat satu pengiriman logis untuk pasangan pengingat dan langganan. Riwayat pengingat anggota berada di `member_notifications`. Migrasi memakai DDL aditif tanpa data awal.

1. Cadangkan skema. Periksa kesiapan Phase 9B, 9C, dan 9D terlebih dahulu.
2. Buka **phpMyAdmin → dewi_sri → SQL**, lalu jalankan [09g_web_push_ddl.sql](09g_web_push_ddl.sql). Nama semua tabel aplikasi ditulis lengkap dengan skema.
3. Periksa `GET /api/v1/health/push-schema`. Status `ready` berarti kolom, indeks, keunikan, relasi, dan batasan yang diperlukan sesuai. `absent` berarti kedua tabel Phase 9G belum ada. `incompatible` menunjukkan perubahan yang perlu diperiksa melalui daftar `issues`.
4. Isi konfigurasi server dan worker setelah skema siap. Periksa `GET /api/v1/health/web-push` untuk kesiapan konfigurasi dan status worker. [Konfigurasi VAPID](../push/vapid-configuration.md)

`uq_mps_active_endpoint` mencegah satu endpoint dipakai dua izin aktif. `uq_mps_active_installation` menyediakan satu izin aktif per instalasi dan akun. Kedua indeks memakai kolom generated yang bernilai SQL NULL setelah dicabut sehingga riwayat historis dapat disimpan. ID pengiriman menggunakan kombinasi `notification_id` dan `subscription_id`. Indeks klaim dan kolom lease membuat antrean dapat dilanjutkan setelah worker berhenti. Status `accepted` menyatakan penyedia telah menerima permintaan.

API tetap dapat mencabut izin bila tabel langganan sesuai dan tabel antrean perlu perbaikan. Setelah kesiapan pulih, pemeriksaan terakhir worker akan melewati kiriman milik izin yang sudah dicabut.

Untuk menonaktifkan fitur, set `WEB_PUSH_ENABLED=false` serta `PUSH_WORKER_ENABLED=false`, lalu hentikan proses worker dan muat ulang API. Pakai daftar perangkat untuk mencabut izin anggota sesuai kebutuhan. Simpan tabel pengiriman sampai peninjauan dan retensi operasional selesai.

## Uji migrasi

Gunakan skema sintetis dengan awalan `dewi_sri_phase9g_`. Pada salinan SQL untuk skema uji, ganti seluruh nama `dewi_sri` termasuk referensi FK dengan nama skema uji. Buat skema dan jalankan SQL instalasi anggota serta Phase 9B, 9C, 9D, dan 9G. Tetapkan `PHASE9G_SUBSCRIPTION_TEST_SCHEMA` di terminal backend, kemudian jalankan `npx tsx --test tests/push-subscriptions.test.ts`. Opsi koneksi adalah `PHASE9G_TEST_PORT`, `PHASE9G_TEST_USER`, dan `PHASE9G_TEST_PASSWORD`. Uji menambahkan anggota sintetis dan menguji status mismatch melalui penggantian nama indeks sementara.
