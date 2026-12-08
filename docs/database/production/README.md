# Instalasi MySQL untuk MVP Dewi Sri

Gunakan paket ini untuk database baru yang benar-benar kosong. Skema memuat 32 tabel InnoDB dengan `utf8mb4_unicode_ci`, termasuk kontrak jadwal dan pengingat aktif dari Phase 10E. Pengujian paket dilakukan dengan MySQL Community Server 8.0.30. Nama database mengikuti pilihan di phpMyAdmin, seperti nama yang ditetapkan penyedia hosting.

## Instalasi melalui phpMyAdmin

1. Buat atau minta penyedia hosting membuat database yang belum berisi objek, dengan charset `utf8mb4`. Pilih database itu di phpMyAdmin dan buka tab **SQL**. Pertahankan pemeriksaan foreign key dan gunakan koneksi yang menghentikan skrip saat pernyataan gagal.
2. Jalankan seluruh [00_preflight.sql](00_preflight.sql). Cocokkan `schema_name` dengan database tujuan. Lanjutkan sesudah kolom `result` menunjukkan `READY_FOR_FRESH_INSTALL`.
3. Jalankan seluruh [01_production_schema.sql](01_production_schema.sql). Skrip membuat tabel sesuai urutan foreign key dan menolak database yang sudah berisi objek. Pesan `DEWI_SRI_INSTALL_REQUIRES_AN_EMPTY_UTF8MB4_MYSQL_DATABASE` menunjukkan prasyarat belum terpenuhi. Jika DDL terhenti, periksa kegagalan dan objek yang sempat dibuat sebelum melanjutkan. MySQL melakukan commit per pernyataan DDL sehingga tahap ini memerlukan database kosong saat diulang.
4. Jalankan seluruh [02_production_seed.sql](02_production_seed.sql). Satu transaksi mengisi tiga peran, enam kategori, sebelas jenis terbit, delapan aktivitas, 33 tautan perawatan, 12 tautan media, dan tiga pengaturan awal. Pesan `DEWI_SRI_SEED_REQUIRES_AN_UNSEEDED_PRODUCTION_SCHEMA` berarti database sudah dipakai atau kondisi awalnya tidak sesuai. Akun, kata sandi, Pet, aktivitas anggota, pesan, dan langganan push baru muncul setelah penggunaan yang berwenang.
5. Jalankan [03_verify_production.sql](03_verify_production.sql). Empat hasil pertama harus kosong. Periksa hitungan seed dan status `PUBLISHED` untuk 11 jenis. Pada instalasi baru, hitungan akun, riwayat, dan arsip Phase 10E harus nol. `REVIEW_AND_PUBLISH_IN_CMS` menunjukkan profil perawatan terbit belum tersedia untuk jenis tersebut.
6. Isi kredensial database yang tepat melalui pengaturan privat backend. Pastikan sesi MySQL backend dan worker memakai UTC sehingga nilai `DATETIME` lama yang bergantung pada `CURRENT_TIMESTAMP` tetap mengikuti konvensi aplikasi. `timezone_offset_minutes` pada preflight membantu memeriksa sesi SQL. Zona perawatan anggota tetap disimpan terpisah dan bisa berbeda. Setelah koneksi siap, jalankan `npm --prefix backend run admin:create` dari akar repositori dengan backend `.env` atau variabel proses yang sesuai. Administrator pertama dibuat melalui prompt interaktif.

Tabel jadwal memakai kontrak kanonik, sehingga urutan migrasi historis dan arsip `legacy_10e_*` hanya relevan bagi instalasi yang pernah memakai kontrak lama. Status standar perawatan awal masih menunggu tinjauan dan penerbitan di CMS. Data Phase 9B yang tersedia adalah draf. Panduan tertulis kanonis ikan dan ayam serta sumber budidaya lokal tersedia di bundel aplikasi. Panduan tambahan dapat diterbitkan di CMS setelah peninjauan.

Setelah verifikasi data dasar, ikuti [panduan pemasangan katalog Pet tambahan](../11g-additional-species.md) untuk membuka 14 spesies tambahan bagi anggota. Langkah ini juga berlaku pada database yang sudah memakai kontrak produksi.

## Pemeriksaan aplikasi

Periksa koneksi, login CMS, dan **Pengaturan → Kesiapan jadwal dan pengingat**. Periksa juga endpoint `/api/v1/health/member-schema`, `/api/v1/health/multi-pet-schema`, `/api/v1/health/care-condition-schema`, `/api/v1/health/notification-schema`, dan `/api/v1/health/push-schema`. Kesiapan tabel Web Push dan status layanan `/api/v1/health/web-push` perlu diperiksa terpisah karena layanan memerlukan konfigurasi, cakupan HTTPS, izin perangkat, dan proses worker bila diaktifkan.

Sebelum melayani anggota, gunakan akun yang berwenang untuk mencoba membuat Pet dan jadwal kustom, menyelesaikan kegiatan dari agenda, memeriksa notifikasi, membuka ulang percakapan, dan memastikan kemajuan kedua jenis tutorial tersimpan. Ekspor cadangan dan verifikasi bahwa cadangan dapat dipulihkan.

Pengujian otomatis `backend/tests/production-database.test.ts` memakai database kosong terisolasi pada `127.0.0.1`, dengan `PHASE11C_TEST_SCHEMA` bernama `dewi_sri_phase11c_*`. Pengujian menjalankan semua tahap instalasi dan membuat data sintetis. Gunakan nama database baru untuk setiap pengulangan. Port dan pengguna MySQL uji mengikuti `PHASE9C_TEST_PORT`, `PHASE9C_TEST_USER`, dan `PHASE9C_TEST_PASSWORD` jika diatur. Database pengembangan aktif berada di luar target pengujian tersebut.

## Database pengembangan yang sudah ada

Pemeriksaan baca-saja pada MySQL 8.0.30 menemukan tabel aktif Phase 10E beserta enam arsip historis. Untuk database lain yang sudah berisi data, ambil cadangan dan periksa skema sebelum memilih migrasi khusus yang mempertahankan data. [Catatan perbaikan Phase 10E](../10e-schedule-repair.md)
