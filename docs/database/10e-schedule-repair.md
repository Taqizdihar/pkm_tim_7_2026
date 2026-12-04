# Phase 10E · Perbaikan jadwal dan pengingat

Prosedur ini berlaku untuk MySQL 8.0.30 dengan kontrak lama Phase 9C dan 9G yang kosong. Tabel notifikasi Phase 9D diarsipkan bersama tabel terkait karena memiliki dependensi ke occurrence dan menjadi induk antrean Web Push. Definisi Phase 9B, jadwal kustom, log, Pet, akun, poin, dan percakapan tetap di tabel asal.

**Status instalasi aktif, 3 Desember 2026 WIB.** Phase 9B, 9C, 9D, dan penyimpanan 9G sudah siap. Keenam arsip tersedia sehingga prosedur perbaikan ini tidak perlu dijalankan kembali. Layanan Web Push masih nonaktif melalui konfigurasi. Skema standar perawatan siap dan jadwal kustom dapat digunakan. Rekomendasi berbasis standar masih menunggu profil terbit di CMS.

## Sebelum menjalankan SQL

1. Ekspor cadangan struktur dan data lengkap `dewi_sri` melalui phpMyAdmin. Pastikan cadangan dapat dibaca.
2. Hentikan backend, worker Web Push, dan penulis database lain. Biarkan MySQL tetap berjalan.
3. Di phpMyAdmin, buka **dewi_sri → SQL** dan periksa jumlah baris terkini. Berhenti jika salah satu jumlahnya lebih dari nol. Gunakan migrasi yang mempertahankan data untuk tabel berisi rekaman.

```sql
SELECT 'cultivation_condition_tracking' AS tabel, COUNT(*) AS jumlah FROM cultivation_condition_tracking
UNION ALL SELECT 'care_schedule_revisions', COUNT(*) FROM care_schedule_revisions
UNION ALL SELECT 'care_schedule_occurrences', COUNT(*) FROM care_schedule_occurrences
UNION ALL SELECT 'member_notifications', COUNT(*) FROM member_notifications
UNION ALL SELECT 'member_push_subscriptions', COUNT(*) FROM member_push_subscriptions
UNION ALL SELECT 'member_push_deliveries', COUNT(*) FROM member_push_deliveries;
```

Tahap pertama mengulangi pemeriksaan baris, memeriksa kolom penanda kontrak lama, memastikan nama arsip kosong, dan menolak FK masuk yang tidak diharapkan, termasuk dependensi lintas skema. Hubungan yang diharapkan adalah revisi → occurrence → notifikasi → delivery serta subscription → delivery. Tidak ada perubahan global pada pemeriksaan FK.

## Ikuti urutan ini di phpMyAdmin

1. Jalankan seluruh [`10E_01_archive_legacy_schedule.sql`](10E_01_archive_legacy_schedule.sql). Satu operasi `RENAME TABLE` mengarsipkan keenam tabel sebagai `legacy_10e_*` dan mempertahankan hubungan internal arsip.
2. Setelah tahap pertama berhasil, jalankan seluruh [`10E_02_install_canonical_schedule.sql`](10E_02_install_canonical_schedule.sql). Urutan instalasi adalah tracking, revisi, occurrence, notifikasi, subscription, lalu delivery. Dua FK delivery aktif menggunakan akhiran `_10e`. CHECK lease arsip dipertahankan dengan nama arsip agar CHECK kanonik memiliki nama yang diperiksa backend.
3. Mulai ulang backend. Periksa `/api/v1/health/care-condition-schema`, `/api/v1/health/notification-schema`, dan `/api/v1/health/push-schema`. Di CMS **Pengaturan → Kesiapan jadwal dan pengingat**, gunakan pemeriksaan baca-saja untuk melihat hasil Phase 9B–9G dan penyebab jika kontrak belum sesuai. `/api/v1/health/web-push` menunjukkan kondisi layanan Web Push secara terpisah.
4. Dengan akun dan Pet uji yang berwenang, periksa jadwal kustom, zona waktu, agenda hari ini, satu penyelesaian yang memenuhi syarat, log yang muncul satu kali, kondisi sesudah perawatan, dan resolusi pengingat. Worker tetap mengikuti konfigurasi VAPID, izin perangkat, dan syarat HTTPS.

Jika tahap pertama ditolak, periksa pesan pengaman sebelum melakukan perubahan apa pun. Jika tahap kedua terputus, hentikan penulis, pastikan keenam arsip masih ada, perbaiki penyebab kegagalan, lalu ulangi tahap kedua. MySQL melakukan commit DDL, sehingga tabel kanonik yang sudah berhasil dibuat tetap ada. Pembalikan penuh mengikuti cadangan dan peninjauan perubahan sejak cadangan. Jangan hapus tabel arsip otomatis, menjalankan ulang seed, atau memakai prosedur arsip empat tabel Phase 9C terhadap skema yang memiliki Web Push.

## Bukti pemeriksaan

Sebelum perbaikan, pemeriksaan menemukan ketidakcocokan pada kontrak 9C dan 9G. Kedua skrip diuji pada skema terisolasi. Pemeriksaan lanjutan mengonfirmasi kesiapan pada MySQL aktif.

Daftar kolom serta nama indeks dan foreign key pada enam tabel aktif cocok dengan ekspor phpMyAdmin yang diperiksa. File ekspor itu tidak memuat deklarasi `CHECK`, sementara MySQL aktif memiliki constraint yang diwajibkan. Setelah memulihkan ekspor, jalankan kembali pemeriksa kesiapan dan cocokkan constraint dengan DDL kanonik sebelum mengaktifkan penulisan.
