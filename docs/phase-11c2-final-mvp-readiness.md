# Phase 11C.2 · Penyempurnaan MVP dan persiapan produksi

Dewi Sri memadukan aplikasi anggota React, CMS internal, API Express, dan MySQL. Phase 11C.2 memperluas panduan interaktif, menguatkan jalur jadwal dan media, serta menyiapkan konfigurasi, database dan artefak rilis. Baseline audit adalah `3bebcc2ae77b4c940023254af2ac7f04dd5d4405`. Pengujian produksi dilakukan secara lokal pada artefak kompilasi dan basis data terisolasi. Verifikasi pada infrastruktur PKM masuk Phase 11D.

## Temuan audit

| Temuan | Status | Hasil |
| --- | --- | --- |
| 11C-01 · Panduan Tutorial Budidaya | Selesai | Bab **Belajar Tutorial Budidaya** dan langkah penemuan di Panduan Awal. Demo memakai pemutar pelajaran dengan kemajuan terpisah |
| 11C-02 · Panduan fitur pendukung | Selesai | Tinjau edit, arsip dan pulihkan Pet, Jurnal, Perjalanan Tani, serta profil, foto, sandi dan bantuan. Progres `9f-v1` dan `9g-v1` tetap dapat dilanjutkan pada `11c-v1` |
| 11C-03 · Konfigurasi AI produksi | Selesai | Template mengaktifkan Full RAG First dan fallback termasuk basis pengetahuan lokal. Integrasi langsung Aiones dan Gemini menunggu pemeriksaan dengan akun penyedia yang disetujui |
| 11C-04 · Privasi Tanya Tani | Selesai | Dialog bantuan menjelaskan pemrosesan foto/teks eksternal dan batas panduan. Pemilik proyek perlu menyetujui kebijakan penggunaan data sebelum onboarding |
| 11C-05 · Dashboard CMS | Selesai | Ringkasan anggota, Pet, katalog, animasi, tutorial, indeks lokal, skema, konfigurasi AI, dan konfigurasi/heartbeat push memakai data aplikasi. Sembilan menu dipertahankan |
| 11C-06 · Proxy tepercaya | Selesai di aplikasi | Bawaan tidak memercayai header penerus. `TRUST_PROXY` menerima daftar IP/CIDR eksplisit. Alamat dan sanitasi header final mengikuti topologi host |
| 11C-07 · Pemindaian rahasia | Selesai untuk audit lokal | Pemindaian pola 3.535 blob Git yang dapat dijangkau dan 3.006 path terlacak tidak menemukan kredensial terkonfirmasi. Kecocokan generik terdapat pada contoh dan fixture sintetis. `npm audit` frontend dan backend masing-masing melaporkan nol temuan |
| 11C-08 · Database produksi | Selesai | Paket fresh 32 tabel dan seed rujukan diuji pada MySQL Community 8.0.30. Validator juga lulus pada database pengembangan |
| 11C-09 · Routing SPA | Selesai secara lokal | Nginx menyajikan jalur admin, tutorial anggota, manifest, service worker, dan cache. API 404 tetap JSON. Path, domain, dan sertifikat produksi mengikuti host |
| 11C-10 · Media persisten | Selesai di aplikasi | Direktori `UPLOAD_DIR` bisa berada di volume terpisah. Akses media privat diuji melalui sesi pemilik serta setelah restart API. Mount, izin dan cadangan ditetapkan pada host |
| 11C-11 · Worker Web Push | Implementasi terverifikasi | Mode tanpa worker dan mode perangkat didokumentasikan. Kontrak MySQL dan simulasi browser diuji. Pengiriman fisik dari host menunggu Phase 11D |
| 11C-12 · Aset produksi | Selesai | Build mengecualikan 60 berkas sumber atau referensi pengembangan dari output tanpa menghapus sumber. Paket aktif, preview historis, aset pelajaran dan pengganti gambar dipertahankan |
| 11C-13 · GitHub Actions | Selesai | CI memakai Node 24, kedua lockfile, typecheck, suite unit/backend tanpa kredensial, kedua build, dan pemeriksaan artefak |

## Database

[Paket SQL konsolidasi](database/production/README.md) memuat `00_preflight.sql`, `01_production_schema.sql`, `02_production_seed.sql`, dan `03_verify_production.sql`. Pemasangan baru di MySQL Community 8.0.30 membentuk 32 tabel dan 11 jenis terbit. Pemeriksaan metadata mencocokkan 340 definisi kolom, 202 entri indeks, 52 foreign key, dan 30 CHECK aktif dengan skema kanonis pengembangan. Uji fresh juga membuktikan penolakan target berisi data dan seed berulang.

**No additional SQL is required for the existing development database.** Pemeriksaan baca-saja menemukan 32 tabel kanonis aktif dan enam arsip Phase 10E. Admin pertama pada instalasi baru dibuat melalui CLI. Seed menyertakan tiga peran, enam kategori, sebelas jenis, delapan tindakan, 33 hubungan perawatan, 12 referensi media dan tiga pengaturan awal. Standar perawatan Phase 9B masih memerlukan tinjauan serta penerbitan di CMS. Panduan tertulis ikan dan ayam tetap berasal dari bundel aplikasi.

Pembuatan jadwal paralel oleh dua anggota mengungkap deadlock InnoDB. Transaksi database perawatan yang terdampak kini dicoba ulang satu kali setelah rollback. Uji ulang menghasilkan delapan respons berhasil dan tepat delapan jadwal tersimpan setelah empat deadlock awal. Transaksi dengan efek eksternal di luar database tidak memakai percobaan ulang ini.

## Konfigurasi dan keamanan

Node.js 24 LTS dinyatakan dalam `.nvmrc` dan kedua `engines`. Pengujian memakai Node 24.23.0. Instalasi bersih mengungkap ketidakcocokan peer esbuild dengan Vite 8.3.6. Lockfile frontend kini mengunci esbuild 0.28.2 yang memenuhi syarat Vite. [Konfigurasi lengkap](deployment/production-environment.md)

`DB_TLS` mengaktifkan TLS MySQL dengan validasi sertifikat serta nama server. `DB_TLS_CA_FILE` menerima PEM CA penyedia bila dibutuhkan. Pengembangan loopback tetap memakai bawaan tanpa TLS. `TRUST_PROXY` tetap `false` sampai alamat proxy disetujui. Proxy terdepan mengganti nilai `X-Forwarded-For` dengan alamat klien yang diamati. [Contoh nginx](deployment/nginx.conf.example)

Admin dan anggota memiliki sesi, izin, dan verifikasi CSRF terpisah. Uji MySQL terisolasi memeriksa pemisahan admin, kepemilikan Pet, jadwal, percakapan, foto privat, dan pencabutan sesi setelah reset atau penonaktifan. API menangani permintaan JSON/unggahan yang rusak serta foto hilang dengan status HTTP yang sesuai. Ringkasan kesehatan Web Push publik tidak menyertakan jumlah antrean.

Template produksi memilih konfigurasi eksternal `demo` yang telah didukung parser. Simulasi lokal berjalan tanpa penggunaan kuota. Indeks build memuat 30 TXT audit dan 11 dokumen kanonis Phase 11A menjadi 279 potongan. Tes MySQL memastikan CMS hanya menyumbang panduan terbit untuk jenis dan kategori yang terlihat. Status peninjauan pengetahuan tetap mengikuti sumber. Periksa persetujuan pemilik proyek untuk penyedia, jenis data, dan retensi sebelum membuka layanan eksternal bagi anggota. [Checklist rilis](deployment/release-checklist.md)

## Artefak dan pengukuran

Ukuran file sebelum kompresi, kecuali angka gzip yang ditandai. Pengukuran memakai checkout bersih dan `npm run build` pada kedua paket.

| Artefak | Baseline Phase 11B | Phase 11C.2 |
| --- | ---: | ---: |
| Berkas `public/` dalam repositori | 57.246.514 B | 57.246.514 B |
| Bagian `public/` yang ikut produk | 57.246.514 B | 11.055.485 B |
| Frontend `dist/` | 58.326.203 B | 12.118.907 B |
| Backend `dist/` dengan pengetahuan | 889.850 B | 896.748 B |
| JS utama minifikasi | 574.776 B | 586.129 B |
| JS utama gzip | 172,34 kB | 175,33 kB |

Daftar eksklusi mencakup 22 PNG asli dalam `public/assets/generated/`, berkas prompt, dan 37 artefak referensi `public/assets/aistudio/`. Asli tetap tersedia untuk skrip dan pengujian pengembangan. Seed dan database pengembangan yang diperiksa tidak menunjuk ke aset yang dikecualikan. Periksa ulang referensi media kustom sebelum memindah database dari instalasi lain. `npm run test:artifacts` memverifikasi 11 paket aktif, semua pratinjau historis, 42 pelajaran dan 30 TXT pada build.

Registry anggota dan CMS memakai Ayam Petelur V1.2, Sorgum dan Kangkung V1.1, serta Lele, Nila, Ikan Mas, Sawi, Selada, Melon, Semangka dan Cabai V1.0. Pemeriksaan membandingkan sumber dan build untuk manifest, tekstur, variasi lapisan, dan fallback diam. Suite unit dan browser juga mencakup hubungan rig, perpindahan klip, perawatan, pengurangan gerak, serta kegagalan aset. [Cakupan katalog](pet-animation/catalog-coverage.md)

Cabai diukur pada Edge headless Windows dengan viewport desktop 390 × 844, selama 15 detik setelah adegan siap dan tanpa emulasi CPU. Ada 901 interval frame dengan p50 16,70 ms, p95 16,90 ms, maksimum 18,20 ms, dan nol interval di atas 50 ms. Klip berpindah dari `idle` ke `breeze-left` dan `breeze-right`. Tidak ada perubahan animasi. Ukuran viewport tersebut menguji tata letak ponsel pada desktop; hasil perangkat fisik belum diukur.

## Verifikasi

- Dua instalasi `npm ci` bersih, lint frontend, typecheck backend, dan kedua build lulus. Uji frontend mencatat 139 lulus dan nol gagal atau dilewati. Suite backend tanpa skema fixture mencatat 162 lulus, nol gagal, dan 12 integrasi MySQL dilewati untuk dijalankan terpisah.
- Fixture yang menguji fallback tanpa indeks menyetel `LOCAL_KB_ENABLED=false` secara eksplisit. Uji Local RAG terpisah memuat korpus dan menunggu indeks siap sebelum memeriksa jalur provider. Pemisahan konfigurasi menjaga hasil tetap konsisten di Windows dan Linux.
- MySQL 8.0.30 terisolasi. Sebelas skenario integrasi historis dan satu pemasangan baru lulus. Pemasangan baru menguji provisioning, login, dua Pet, agenda, pencatatan perawatan, riwayat chat dan kemajuan kedua tutorial. Uji terpisah memastikan jadwal paralel tetap konsisten.
- Enam smoke test produksi lokal lulus pada nginx 1.22.0, HTTPS lokal, Express hasil kompilasi, dan schema baru. Cakupan mencakup routing dan cache, sembilan endpoint kesehatan, autentikasi, CMS dan korpus, media privat setelah restart, deep link dan service worker, dan pengukuran Cabai. Penyedia AI serta pengiriman push eksternal dinonaktifkan selama smoke test.
- Suite browser artefak produksi lokal mencatat 34 lulus, nol gagal, dan nol dilewati, termasuk dashboard, privasi, CMS, kedua alur konsultasi, seluruh tutorial budidaya, dan PWA.
- Tiga uji browser MySQL opsional lulus secara terpisah untuk kondisi dan agenda, notifikasi, serta penyimpanan kemajuan Panduan. Fixture Phase 9C menunggu respons operasi yang sesuai sebelum memeriksa UI. Mode build lokal memakai origin loopback yang tetap melewati pemeriksaan origin dan CSRF.
- Empat spesifikasi animasi lama diperiksa ulang dengan fixture yang mengendalikan frame tanpa menghentikan timer pemuatan aplikasi. Seluruh 47 kasus terfokus lulus, termasuk kesetaraan pose aktif dan historis, pemulihan, suara, dan tata letak.
- Regresi Playwright menyeluruh mencatat 406 lulus, 12 gagal pada putaran awal, dan 44 dilewati dari 462 kasus. Sebelas kegagalan memakai fixture animasi yang masih membekukan timer aplikasi. Satu kegagalan berasal dari direktori bukti jadwal yang belum dibuat pada checkout bersih. Pengujian ulang 12 kasus dengan fixture dan penyiapan direktori yang diperbaiki menghasilkan 12 lulus dan nol gagal. Totalnya 418 kasus utama terverifikasi.
- Dari 44 kasus yang dilewati pada putaran utama, 13 uji PWA dan tiga uji browser MySQL lulus dalam sesi terpisah. Sebanyak 27 uji perekaman visual botani memerlukan mode review opsional. Satu uji browser historis Phase 9B memerlukan fixture lama yang tidak tersedia di repositori. Skenario integrasi backend Phase 9B tetap lulus pada skema uji terisolasi.
- Kemasan produksi lulus 3 uji integritas. Browser panduan baru memeriksa tujuh lebar viewport dan mode lanskap, keyboard, pengurangan gerak, serta ketiadaan mutasi di luar progres Panduan saat demonstrasi.

## Handover Phase 11D

Konfirmasi domain HTTPS, topologi proxy tepercaya, proses backend dan worker, akses serta CA MySQL, pengaturan UTC, volume media persisten dan jadwal cadangan. Pilih mode Web Push, selesaikan keputusan pemilik proyek mengenai pemrosesan AI dan retensi data, lalu uji pada host dan perangkat yang akan dipakai. Simpan bukti rilis pada [runbook deployment](deployment/deployment-runbook.md), [prosedur cadangan](deployment/backup-and-rollback.md), dan [uji host serta daftar screenshot PKM](deployment/hosted-smoke-test.md).
