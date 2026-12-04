# Dewi Sri

## Beranda adaptif Phase 9A

Beranda menampilkan tanggal dan sapaan menurut zona perangkat, lima fase langit, serta habitat bersama untuk Tanaman, Ikan, dan Ayam. Kategori dan Pilih Pet mengikuti budidaya aktif anggota. Sentuh ilustrasi untuk Elus, lalu gunakan Informasi Pet untuk detail serta jeda animasi. Tambah Pet menyediakan pilihan jenis bergambar dan satu preview animasi senyap. Jadwal memakai satu tombol tambah dan filter yang tersusun responsif.

Zona perangkat mengatur tampilan Beranda. Jadwal, tanggal pencatatan, dan hadiah mengikuti implementasi backend yang tersedia. Dokumentasi mencakup hasil pemeriksaan, aset image_gen, batas fase, kontrak tutorial, dan batas verifikasi perangkat. [Implementasi Phase 9A](docs/ui-refinement/phase-9a.md)

## Multi-Pet: budidaya nyata milik anggota

**Konsep sementara untuk ditinjau pembimbing PKM.** Jenis dalam **Katalog Pet & Kategori** berbeda dari Pet milik anggota. Identitas Pet adalah `user_cultivations.id` (string BIGINT); anggota dapat membuat beberapa Pet sejenis dengan nama, lokasi, metrik, jadwal, dan riwayat terpisah. Pet individual berjumlah satu; kelompok dapat berjumlah 1–1.000.000 tanaman atau ekor. Akun baru tidak mendapat Pet otomatis.

Buka **Beranda → Pet Saya** (`/?screen=pet_saya`) untuk menambah, meninjau, mengubah, mengarsipkan, atau memulihkan Pet. Pembuatan memerlukan konfirmasi bahwa anggota benar-benar memiliki atau merawat budidayanya. Catatan lama berlabel **Perlu konfirmasi**; tinjau baris yang sama sebelum mencatat perawatan baru. Indikator dan ilustrasi menggambarkan catatan virtual, bukan diagnosis kondisi nyata.

**Rawat Bersama** mencatat satu tindakan untuk Pet sejenis yang dipilih dan dikonfirmasi. Tiga Pet (kelompok 12 ayam dan dua ayam individual) mewakili 14 ekor, menghasilkan tiga log dan satu kegiatan untuk peringkat. Jumlah fisik tidak menggandakan efek atau poin. Jurnal menyimpan nama/jumlah saat perawatan, mengelompokkan batch lengkap, dan memuat 20 kegiatan per halaman. Jadwal terikat ID Pet, bukan slug jenis. Arsip menonaktifkan jadwal tanpa menghapus riwayat; pemulihan tidak mengaktifkan jadwal otomatis.

**Aktivasi database lokal:** pemeriksaan baca-saja pada 27 November 2026 menemukan 21 tabel, tetapi kolom/index/constraint Multi-Pet belum tersedia. Terapkan **sekali secara manual** [`06_multi_pet_management.sql`](docs/database/06_multi_pet_management.sql) melalui **phpMyAdmin → dewi_sri → SQL → tempel isi berkas → Go**. Jangan jalankan ulang schema/seed atau skrip 03–05 yang sudah diterapkan. Tidak ada migrasi yang dijalankan otomatis. Untuk memeriksa lagi:

```powershell
Set-Location backend
npm run schema:multi-pet
```

`ready: false` berarti fitur Pet belum siap; autentikasi, profil, katalog dan konsultasi umum tetap memakai layanan yang ada. Panduan API, startup Windows, skema, batas verifikasi dan skenario manual ada di [`docs/multi-pet-verification.md`](docs/multi-pet-verification.md).

## Aplikasi tertutup anggota KWT

Akun anggota dibuat hanya oleh administrator melalui **Kelola Anggota KWT** (`/admin/members`). Tidak tersedia pendaftaran publik atau akses tamu. Anggota masuk di `/login` menggunakan nomor HP domestik `08…`, username, atau email. Nomor tetap berupa string; spasi/tanda minus dan awalan `+62`/`62` dinormalisasi ke awalan `0`. Email dan username opsional bila nomor HP tersedia.

Administrator tetap dibuat melalui CLI dan masuk di `/admin/login`. Cookie HttpOnly `dewi_admin` dan `dewi_member`, tabel sesi, serta token CSRF keduanya terpisah. Anggota tidak dapat memakai API admin dan sesi admin tidak membuka kebun anggota.

Pengelola mengisi identitas dan kata sandi awal sedikitnya 6 karakter, lalu menyampaikannya secara pribadi. Akun baru langsung aktif tanpa pilihan status pada formulir pembuatan, dan secara default wajib mengganti kata sandi pada `/change-password`. Untuk anggota yang lupa kata sandi, gunakan **Atur Ulang Kata Sandi** di CMS; semua sesi lama dicabut. Belum ada pemulihan WhatsApp, SMS, atau email. Kata sandi anggota mendukung frasa 6–200 karakter tanpa aturan komposisi dan tanpa pemotongan atau pengubahan spasi.

Profil, preferensi, pilihan jenis dan progres Pet, jadwal, jurnal, hadiah harian, serta percakapan disimpan di MySQL. React menyimpan salinan di memori setelah pemeriksaan sesi. Server menentukan efek perawatan, tanggal Asia/Jakarta, poin, dan kepemilikan setiap rekaman. Foto pribadi disimpan di direktori privat server dan hanya tersedia lewat endpoint anggota yang memeriksa pemiliknya. Tanya Tani mendukung Gemini untuk teks, konteks percakapan, dan foto, dengan panduan lokal sebagai fallback. Semua anggota yang masuk dapat langsung mengirim pertanyaan dan foto saat AI diaktifkan; label AI dan asal jawaban menjelaskan layanan yang dipakai.

### Menjalankan Tanya Tani dengan Gemini dan Aiones

1. Terapkan **sekali secara manual** [`05_ai_consultation.sql`](docs/database/05_ai_consultation.sql) melalui phpMyAdmin pada database yang sudah memiliki skrip 04. Skrip 05 hanya menambah kolom/index deduplikasi; jumlah tabel tetap 21. Tidak dijalankan otomatis dan belum diterapkan oleh perubahan kode ini.
2. Simpan kedua kunci hanya di **`backend/.env`**: `GEMINI_API_KEY` untuk utama dan `GEMINI_API_KEY_FALLBACK` untuk cadangan. Contoh aman ada di [`backend/.env.example`](backend/.env.example). Pertahankan konfigurasi database lokal Anda.
3. Pertahankan `GEMINI_MODEL` yang sudah dikonfigurasi serta gunakan `AI_ENABLED=true` dan `AI_EXTERNAL_MODE=demo`.
4. Untuk mengaktifkan Aiones, simpan `RAG_API_KEY` di `backend/.env`, set `AI_PRIMARY_PROVIDER=rag`, `AI_FALLBACK_PROVIDER=gemini`, `AI_LOCAL_FALLBACK_ENABLED=true`, `RAG_ENABLED=true`, dan `RAG_MODE=full_first`. Mulai ulang backend. CMS **Pengaturan → Integrasi AI & RAG** punya uji manual Full RAG, pencarian Aiones, Hybrid RAG, dan Gemini.

Pertanyaan teks mencoba Full RAG, lalu pencarian Aiones dengan Gemini (Hybrid RAG), Gemini tanpa referensi, dan panduan lokal ketika jalur sebelumnya tidak tersedia. Konsultasi foto hanya mengirim keterangan teks ke Aiones. Gemini menerima WebP dan cuplikan referensi terpilih. Pilih `RAG_MODE=hybrid_first` untuk melewati Full RAG. Untuk kembali ke konfigurasi awal, gunakan `AI_PRIMARY_PROVIDER=gemini`, `AI_FALLBACK_PROVIDER=local`, dan `RAG_ENABLED=false`. Perubahan mode berlaku setelah backend dimulai ulang.

Full RAG dan pencarian memakai batas waktu serta pemutus sirkuit yang terpisah. Cache pencarian tersimpan sementara per akun untuk pertanyaan budidaya umum yang memenuhi syarat. Tanya Tani menampilkan pertanyaan anggota saat dikirim dan memberi tanda tunggu selama jawaban disiapkan. Metadata teknis disembunyikan secara bawaan. Admin dapat menguji percakapan, foto, rute penyedia, dan referensi di **Uji Tanya Tani** (`/admin/ai-playground`). Basis pengetahuan pilot mencakup kangkung, lele, dan ayam petelur. [Panduan dan pengukuran Phase 10E](docs/phase-10e-ai-playground-and-consultation-refinement.md) · [Panduan backend](backend/README.md)

Jika aplikasi melaporkan jadwal belum tersedia karena kontrak lama Phase 9C/9G, periksa status di CMS **Pengaturan → Kesiapan jadwal dan pengingat**. Prosedur perbaikan manual hanya berlaku untuk enam tabel terkait yang masih kosong. [Perbaikan jadwal Phase 10E](docs/database/10e-schedule-repair.md)

**Skema:** pelengkap [`04_member_auth.sql`](docs/database/04_member_auth.sql) memperluas `users` dan menambah `member_sessions`, sehingga total menjadi **21 tabel**. Pada pemeriksaan 26 November 2026, MySQL lokal sudah memiliki perluasan tersebut. Bila belum tersedia di lingkungan lain: **phpMyAdmin → dewi_sri → SQL → Paste SQL → Go**. Bagian `ALTER TABLE` hanya dijalankan sekali. Jangan menjalankan ulang schema/seed atau skrip 04 pada database yang sudah diperluas. Aplikasi tidak menjalankan DDL otomatis.

Data prototipe lama di LocalStorage tetap dipertahankan tanpa dimuat, diunggah, atau dikaitkan dengan akun. Hanya cache katalog publik yang masih digunakan aplikasi aktif. Prosedur cadangan data lama, matriks pengujian, dan batas verifikasi tersedia di [`docs/member-auth-verification.md`](docs/member-auth-verification.md).

## Backend dan CMS internal

Backend Express/TypeScript tersedia di [`backend/`](backend/README.md), dengan autentikasi administrator melalui cookie HttpOnly, hash Argon2id, sesi MySQL, validasi Zod, CSRF, dan audit perubahan. CMS React tersedia di `/admin/login` dan `/admin`; navigasi aplikasi KWT tetap memakai `?screen=beranda` dan halaman yang sudah ada.

Tabel sesi admin berasal dari [`docs/database/03_admin_sessions.sql`](docs/database/03_admin_sessions.sql). Jangan ulangi pemasangan pada database yang sudah lengkap. Pelengkap anggota dan pemeriksaan kesiapan dijelaskan di atas; aplikasi tidak menjalankan DDL/seed atau membuat administrator otomatis.

Dari `backend`, jalankan `npm install`, sesuaikan `.env` lokal yang sudah ada, lalu `npm run admin:create` untuk membuat akun melalui terminal dan `npm run dev` untuk API di port 3001. Jalankan `npm install` dan `npm run dev` dari root dalam terminal lain untuk frontend di port 3000. Gunakan **http://localhost:3000/admin/login** untuk masuk. Perintah pengelolaan lain: `npm run admin:list`, `npm run admin:reset-password`, dan `npm run admin:disable`.

Katalog publik memuat kategori, Pet terbit, ilustrasi, tindakan, dan panduan dari MySQL melalui `/api/v1/catalog`. Jenis baru dapat muncul tanpa perubahan konstanta TypeScript. Cache katalog publik menjadi fallback dengan pemberitahuan jika katalog server tidak tersedia; akses pribadi tetap memerlukan sesi server. Ilustrasi bawaan berada di `public/assets/generated`; unggahan berada di `backend/storage/uploads` yang tidak ikut Git dan memerlukan penyimpanan persisten saat hosting.

Panduan langkah awal, API, CLI, keamanan, dan hosting tersedia di [backend/README.md](backend/README.md). Hasil pengujian dan batas verifikasi langsung tercatat di [docs/cms-verification.md](docs/cms-verification.md).

## Animasi Ayam Petelur V1.2

Beranda, detail, dan perawatan Ayam Petelur dengan ilustrasi bawaan memakai animasi 2D berlapis. Saat Pet terlihat, segmen lima detik bergantian antara gerak tenang dan perilaku seperti menoleh kiri, mengais, membuka sayap, atau merapikan bulu. Saat makan dan minum, badan ikut menunduk dan kaki menjaga pijakan. Satu ayam mewakili setiap Pet, termasuk kelompok. Thumbnail daftar dan katalog memakai ilustrasi statis. Respons makan, minum, dan pembersihan berjalan setelah backend mengonfirmasi pencatatan.

Masuk sebagai administrator untuk membuka `/admin/pet-animation-preview` atau **Katalog Pet → Edit Ayam Petelur → Visual dan Animasi**. **Simulasi Tampilan Anggota** memakai gerak otomatis yang sama dengan aplikasi. **Inspeksi Animasi** menyediakan posisi klip, panduan rig, dan perbandingan V1, V1.1, dan V1.2. Lihat [animasi V1.2](docs/pet-animation/petelur-v1.2.md), [perbandingan V1.1](docs/pet-animation/petelur-v1.1.md), dan [dokumentasi pilot V1](docs/pet-animation/petelur-v1.md).

## Animasi Lele V1.0

Lele dengan gambar katalog bawaan berenang di habitat anggota dengan lekukan badan, ekor, sirip, dan sungut yang bergerak. Segmen lima detik bergantian antara renang dasar dan perilaku seperti berbalik arah atau menjelajahi dasar. Kondisi perlu dirawat memiliki urutan yang lebih tenang. Beri makan, ganti air, dan bersihkan kolam memiliki respons visual setelah backend mencatat tindakan. Satu Lele mewakili Pet individual atau kelompok.

Pilih **Lele** di `/admin/pet-animation-preview` untuk simulasi anggota dan inspeksi klip dengan panduan badan dan lintasan. Lihat [rig, paket, dan hasil pemeriksaan Lele V1.0](docs/pet-animation/lele-v1.md).

## Animasi Nila V1.0

Nila dengan gambar katalog bawaan berenang dengan badan depan yang relatif stabil, kayuhan ekor, dan sirip dada yang menyesuaikan arah. Sembilan variasi renang bergantian dengan renang dasar dalam segmen lima detik. Beranda, detail, dan dialog perawatan memakai satu Nila untuk Pet individual maupun kelompok. Pakan, pergantian air, dan pembersihan tampil setelah tindakan tercatat.

Pilih **Nila** di `/admin/pet-animation-preview?species=nila` untuk melihat simulasi anggota dan menginspeksi 18 klip. Panduan titik kontak dan lintasan memakai ukuran dari ilustrasi Nila. Lihat [rig, pembuatan ulang, dan pemeriksaan Nila V1.0](docs/pet-animation/nila-v1.md).

## Animasi Ikan Mas V1.0

Ikan Mas berenang dengan ekor bercagak, sirip yang menyesuaikan arah, dan sungut pendek yang bergerak saat mulut membuka dan ikan menjelajahi bagian bawah kolam. Sembilan variasi bergantian dengan renang dasar dalam segmen lima detik. Ikan Mas melengkapi paket animasi berversi untuk ketiga spesies ikan dalam katalog saat ini.

Pilih **Ikan Mas** di `/admin/pet-animation-preview?species=mas` untuk simulasi anggota dan inspeksi 18 klip. Lihat [anatomi, pembuatan ulang, dan pemeriksaan Ikan Mas V1.0](docs/pet-animation/mas-v1.md).

## Animasi tanaman

Sorgum V1.1 mengayunkan malai dengan sambungan daun yang dikoreksi. Kangkung V1.1 memakai daun utuh dan gerak tunas yang lebih selaras. Sawi V1.0 menggerakkan daun lebar dari tangkai yang bertumpu di pangkal rumpun. Respons perawatan memakai kondisi yang dikembalikan backend. Tanaman yang masih berstatus layu mempertahankan warna dan postur layunya setelah disiram.

Selada V1.0 mengayunkan daun luar dari pangkal rumpun, sementara daun bagian dalam bergerak sebagai kelompok rapat. Pada Melon V1.0, cabang, bunga, dan sulur bergerak di sekitar buah yang tetap berpijak di media tanam. Kedua spesies memiliki 23 klip dengan urutan otomatis normal dan layu serta respons Siram, Beri pupuk, Cek cahaya, dan Elus. [Selada V1.0](docs/pet-animation/selada-v1.md) · [Melon V1.0](docs/pet-animation/melon-v1.md)

Pratinjau admin tersedia melalui `/admin/pet-animation-preview`, termasuk tautan langsung `?species=selada` dan `?species=melon`. **Inspeksi Animasi** menyediakan titik pangkal rumpun, lintasan daun, sambungan batang dan tangkai buah, serta pijakan buah sesuai spesies. Versi historis yang tersedia dapat dipilih di mode ini. [Sorgum](docs/pet-animation/sorgum-v1.1.md) · [Kangkung](docs/pet-animation/kangkung-v1.1.md) · [Sawi](docs/pet-animation/sawi-v1.md) · [Sistem animasi tanaman](docs/pet-animation/botanical-animation-system.md)

Semangka V1.0 mengayunkan sulur yang merambat di sekitar buah yang bertumpu pada tanah. Cabai V1.0 memberi enam buah merah gerak susulan dari cabang penyangganya. Buka `?species=semangka` atau `?species=cabai` di pratinjau admin untuk memeriksa pijakan Semangka atau memilih satu buah Cabai. [Semangka V1.0](docs/pet-animation/semangka-v1.md) · [Cabai V1.0](docs/pet-animation/cabai-v1.md) · [Cakupan sebelas spesies](docs/pet-animation/catalog-coverage.md)

Frontend React dan TypeScript untuk merawat tanaman, ikan, dan ayam. Profil dan aktivitas pengguna dimuat dari API anggota; katalog publik memiliki cache lokal.

## Menjalankan

```sh
npm install
npm run dev
```

```sh
npm run lint
npm test
npm run build
```

## Struktur

| Lokasi | Tanggung jawab |
| --- | --- |
| `src/App.tsx` | Sesi dan batas autentikasi anggota |
| `src/features/pets/` | Workspace Pet berbasis ID, formulir, care/bulk, jadwal dan jurnal |
| `src/components/garden/` | Ikon aksi beranda yang dipakai bersama |
| `src/data/species.ts` | Nama, kelompok, dan aset setiap jenis |
| `src/data/care.ts` | Label dan aksi perawatan yang dipakai bersama |
| `src/features/consultation/localGuide.ts` | Jawaban teks dan panduan foto berbasis pilihan pengguna |
| `src/hooks/usePersistentState.ts` | State browser dengan penanganan kegagalan penyimpanan |
| `src/utils/gardenState.ts` | Validator prototipe lama; tidak membuat state Pet aktif |
| `src/utils/careSchedule.ts`, `src/utils/careJournal.ts` | Validator format prototipe untuk pengujian historis; alur aktif memakai DTO API berbasis ID |
| `src/utils/chatStorage.ts` | Validasi dan penyimpanan percakapan |
| `src/styles/` | Fondasi visual dan CSS per kelompok halaman |

`src/garden.css` hanya menggabungkan fondasi dan gaya halaman kebun. Halaman konsultasi, profil, serta onboarding mengimpor gaya masing-masing.

## Menambah jenis dan aset

1. Buka **Katalog Pet & Kategori** pada CMS, buat jenis dengan kategori yang sesuai, lalu atur tindakan, ilustrasi, dan status penerbitannya.
2. Lengkapi panduan pada **Panduan Budidaya**. Jenis baru dimuat dari API tanpa mengubah union TypeScript.
3. Untuk aset bawaan yang disertakan dalam kode, simpan di `public/assets/generated/` dan catat prompt pada `prompts.json`. Gunakan WebP ringan; sumber PNG boleh disimpan.

Progres dan jadwal disimpan per ID Pet milik anggota. Jenis katalog yang baru terbit tersedia pada formulir **Pet Saya → Tambah Pet**, tanpa membuat Pet secara otomatis. Beberapa Pet sejenis dapat memiliki metrik dan jadwal masing-masing. Data prototipe lama tidak diimpor otomatis. Zona perangkat mengatur Beranda, zona yang tersimpan mengatur jadwal, dan hadiah harian memakai Asia/Jakarta.

## Batas frontend dan titik integrasi

- Kamera/galeri mendukung pratinjau, jenis yang belum diketahui, tujuan konsultasi, dan pengiriman langsung. Gemini menerima gambar sebenarnya saat layanan tersedia; fallback lokal dengan jelas menyatakan foto tidak dianalisis.
- Jawaban lokal terpisah di `localGuide.ts`, sehingga penyedia jawaban backend dapat disambungkan melalui lapisan ini dan state konsultasi tanpa mengganti tampilan.
- Panel cuaca menampilkan status belum terhubung. Lokasi profil sudah tersedia sebagai masukan layanan cuaca kelak.
- Jadwal mendukung harian, mingguan, dan interval. Anggota dapat menerima versi rekomendasi yang terbit, mengatur jadwal sendiri, atau menjeda tindakan per Pet. Penyelesaian tersedia untuk perawatan langsung pada jadwal sendiri yang berlaku.
- Profil, jadwal, jurnal, poin, dan percakapan dimuat dari MySQL setelah login; kegagalan backend ditampilkan dan tidak memberi akses luring ke data pribadi.
- Kunci AI/cuaca dan autentikasi produksi harus berada di backend. Jangan menaruh rahasia pada variabel `VITE_*` atau browser.

Hasil pemeriksaan frontend dan alur yang diperiksa tercatat di [docs/frontend-verification.md](docs/frontend-verification.md).

Arsitektur responsif aplikasi anggota dan CMS, matriks ukuran layar, hasil uji browser, serta batas pemeriksaan terbaru tercatat di [docs/responsive-ui-verification.md](docs/responsive-ui-verification.md).

---

## Rancangan backend dan database MySQL (tahap pengembangan)

> API katalog publik, CMS, autentikasi admin dan anggota, serta persistensi pribadi tersedia. Skrip 03–09D adalah perluasan manual. Untuk database terisi, periksa [migrasi Phase 9B](docs/database/09b-migration.md), [migrasi Phase 9C](docs/database/09c-migration.md), dan [verifikasi kompatibilitas serta migrasi Phase 9D](docs/database/09d-migration.md).

Anggota KWT Dewi Sri dapat mencatat budidaya dan membuka riwayatnya. Admin dapat menambah kategori atau jenis, mengganti gambar sesuai kondisi, dan mengelola tindakan serta panduan. Tanya Tani mengakses Aiones dan Gemini melalui backend. Kunci API dan kata sandi dikelola di luar repository dan pengaturan publik.

### Skrip SQL untuk phpMyAdmin (tanpa fitur Import)

Database **`dewi_sri` sudah dibuat secara manual** melalui phpMyAdmin. Karena itu kedua skrip di bawah memakai `USE dewi_sri;` dan **tidak** menjalankan `CREATE DATABASE`.

| Urutan | Skrip | Isi |
| --- | --- | --- |
| 1 | [`docs/database/01_schema.sql`](docs/database/01_schema.sql) | **DDL:** 19 tabel, foreign key, unique key, indeks, dan tipe data |
| 2 | [`docs/database/02_seed.sql`](docs/database/02_seed.sql) | **DML:** 3 role, 6 kategori, 11 jenis budidaya, 8 tindakan, 33 hubungan tindakan per jenis, dan referensi 12 aset |
| 3 | [`docs/database/03_admin_sessions.sql`](docs/database/03_admin_sessions.sql) | Sesi admin; total 20 tabel |
| 4 | [`docs/database/04_member_auth.sql`](docs/database/04_member_auth.sql) | Identitas dan sesi anggota; total 21 tabel |
| 5 | [`docs/database/05_ai_consultation.sql`](docs/database/05_ai_consultation.sql) | Kolom/index konsultasi AI; tetap 21 tabel |
| 6 | [`docs/database/06_multi_pet_management.sql`](docs/database/06_multi_pet_management.sql) | Identitas individual/kelompok, kepemilikan dan snapshot batch; tetap 21 tabel |
| 7 | [`docs/database/09b_species_care_profiles_ddl.sql`](docs/database/09b_species_care_profiles_ddl.sql) | Lima tabel standar dan jadwal hibrida; total 26 tabel |
| 8 | [`docs/database/09b_species_care_profiles_seed.sql`](docs/database/09b_species_care_profiles_seed.sql) | 11 draf, 38 template pemeriksaan untuk ditinjau |
| 9 | [`docs/database/09c_condition_engine_ddl.sql`](docs/database/09c_condition_engine_ddl.sql) | Pelacakan Pet, revisi jadwal dan kegiatan bertanggal. Total 29 tabel. |
| 10 | [`docs/database/09d_member_notifications_ddl.sql`](docs/database/09d_member_notifications_ddl.sql) | Notifikasi persisten anggota. Total 30 tabel aplikasi. |

**Cara menjalankan:**

1. Jalankan Laragon, lalu buka **phpMyAdmin**. Pilih database kosong bernama **`dewi_sri`** pada panel sebelah kiri.
2. Buka file **`01_schema.sql`** dari tautan di atas, **salin isi SQL-nya** (bukan URL atau tampilan HTML GitHub), lalu buka tab **SQL** di phpMyAdmin. Tempel seluruh skrip dan tekan **Go/Kirim**.
3. Pastikan **19 tabel** terdaftar di tab **Structure/Struktur**. Skrip DDL juga mengakhiri proses dengan `SHOW TABLES;`.
4. Buka file **`02_seed.sql`**, salin seluruh isinya, lalu tempel pada tab **SQL** di database yang sama dan tekan **Go/Kirim**.
5. Hasil awal yang diharapkan: **6 kategori, 11 jenis Pet, 8 tindakan dasar, 33 hubungan jenis–tindakan, 12 referensi media, 12 hubungan jenis–media**. Tabel aktivitas pengguna dan percakapan masih kosong, begitu pula konten panduan hingga dimigrasikan/ditambahkan.
6. Jika muncul kesalahan, **catat pesan kesalahan dan perintah yang gagal**, kemudian perbaiki perintah tersebut; jangan langsung melakukan reset database.
7. Jalankan perluasan 03–06 sesuai urutan sebelum DDL dan seed Phase 9B, lalu DDL Phase 9C dan Phase 9D. Jika tabel lama sudah ada, periksa [panduan kompatibilitas](docs/database/09d-migration.md) sebelum mengimpor DDL.

Skrip ditujukan untuk **MySQL 8.0+/8.4, InnoDB, UTF-8 (`utf8mb4`)**. Laragon dapat menggunakan mesin/versi database berbeda (misalnya MariaDB); cek versinya dengan `SELECT VERSION();` dan uji kompatibilitas bila berbeda. SQL disediakan agar **di-copy–paste dari tab SQL**, bukan melalui menu **Import**.

Kedua skrip **tidak** menjalankan `DROP TABLE`, `DELETE`, atau `TRUNCATE`. DDL menggunakan `CREATE TABLE IF NOT EXISTS`; seed bersifat **no-op pada kunci unik yang sudah ada**, sehingga pengulangan tidak otomatis mengubah data CMS yang telah diedit. **Catatan:** `IF NOT EXISTS` tidak mengubah struktur tabel yang telanjur ada, dan bukan mekanisme migrasi skema.

### ERD — A. Katalog budidaya dan CMS

```mermaid
erDiagram
    CULTIVATION_CATEGORIES |o--o{ CULTIVATION_CATEGORIES : parent_dari
    CULTIVATION_CATEGORIES ||--o{ SPECIES : mengelompokkan
    SPECIES ||--o{ SPECIES_MEDIA : memiliki
    MEDIA_ASSETS ||--o{ SPECIES_MEDIA : digunakan
    SPECIES ||--o{ SPECIES_CARE_ACTIONS : mengizinkan
    CARE_ACTIONS ||--o{ SPECIES_CARE_ACTIONS : mendefinisikan
    SPECIES ||--o{ CULTIVATION_GUIDES : dipandu
    USERS |o--o{ MEDIA_ASSETS : mengunggah
    USERS |o--o{ CULTIVATION_GUIDES : menyunting
    USERS |o--o{ APP_SETTINGS : mengubah
    USERS |o--o{ ADMIN_AUDIT_LOGS : tercatat
    SPECIES ||--o{ SPECIES_CARE_PROFILES : memiliki_versi
    USERS |o--o{ SPECIES_CARE_PROFILES : menerbitkan
    SPECIES_CARE_PROFILES ||--o{ SPECIES_DEFAULT_SCHEDULES : berisi
    SPECIES_CARE_ACTIONS ||--o{ SPECIES_DEFAULT_SCHEDULES : menentukan_tindakan
```

`cultivation_categories` menyimpan hierarki **Tanaman → Sayuran/Buah/Biji-bijian**, serta kategori **Ikan** dan **Ayam**. `species` adalah **master katalog**, bukan Pet pribadi. `species_media.state_key` dapat mengacu ke `normal`, `wilted`, `sick`, dan keadaan tambahan dari CMS; `species_care_actions.slot_key` sementara mempertahankan kompatibilitas `action1`–`action3` frontend.

### ERD — B. Pengguna, perawatan, poin, dan Tanya Tani

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : memiliki
    ROLES ||--o{ USER_ROLES : memberikan
    USERS ||--o| USER_PREFERENCES : mengatur
    USERS ||--o{ ADMIN_SESSIONS : sesi_admin
    USERS ||--o{ MEMBER_SESSIONS : sesi_anggota
    USERS |o--o{ USERS : membuat_anggota
    USERS ||--o{ USER_CULTIVATIONS : merawat
    SPECIES ||--o{ USER_CULTIVATIONS : menjadi_jenis
    USER_CULTIVATIONS ||--o| CULTIVATION_CARE_PLANS : menerima
    SPECIES_CARE_PROFILES ||--o{ CULTIVATION_CARE_PLANS : memilih_versi
    USER_CULTIVATIONS ||--o{ CULTIVATION_CARE_ACTION_PREFERENCES : mengatur
    SPECIES_CARE_ACTIONS ||--o{ CULTIVATION_CARE_ACTION_PREFERENCES : mengubah_mode
    USER_CULTIVATIONS ||--o{ CARE_SCHEDULES : menjadwalkan
    SPECIES_CARE_ACTIONS ||--o{ CARE_SCHEDULES : dilakukan
    CARE_SCHEDULES ||--o| CARE_SCHEDULE_RULES : memiliki_aturan
    USER_CULTIVATIONS ||--o{ CARE_LOGS : mencatat
    SPECIES_CARE_ACTIONS ||--o{ CARE_LOGS : direkam
    CARE_SCHEDULES |o--o{ CARE_LOGS : penyelesaian
    USER_CULTIVATIONS ||--o| CULTIVATION_CONDITION_TRACKING : melacak
    USER_CULTIVATIONS ||--o{ CARE_SCHEDULE_REVISIONS : memiliki_revisi
    SPECIES_CARE_ACTIONS ||--o{ CARE_SCHEDULE_REVISIONS : menetapkan_tindakan
    CARE_SCHEDULES |o--o{ CARE_SCHEDULE_REVISIONS : sumber_sendiri
    SPECIES_DEFAULT_SCHEDULES |o--o{ CARE_SCHEDULE_REVISIONS : sumber_bawaan
    SPECIES_CARE_PROFILES |o--o{ CARE_SCHEDULE_REVISIONS : versi_terkonfirmasi
    CARE_SCHEDULE_REVISIONS ||--o{ CARE_SCHEDULE_OCCURRENCES : membentuk
    USER_CULTIVATIONS ||--o{ CARE_SCHEDULE_OCCURRENCES : menerima_kegiatan
    SPECIES_CARE_ACTIONS ||--o{ CARE_SCHEDULE_OCCURRENCES : menghubungkan_tindakan
    CARE_LOGS |o--o| CARE_SCHEDULE_OCCURRENCES : mencatat_perawatan
    USERS ||--o{ MEMBER_NOTIFICATIONS : menerima_pengingat
    CARE_SCHEDULE_OCCURRENCES ||--o{ MEMBER_NOTIFICATIONS : memicu_pengingat
    USERS ||--o{ MEMBER_PUSH_SUBSCRIPTIONS : mengizinkan_perangkat
    MEMBER_NOTIFICATIONS ||--o{ MEMBER_PUSH_DELIVERIES : mengantre_pengiriman
    MEMBER_PUSH_SUBSCRIPTIONS ||--o{ MEMBER_PUSH_DELIVERIES : menerima_permintaan
    USERS ||--o{ POINT_TRANSACTIONS : menerima
    USERS ||--o{ CHAT_CONVERSATIONS : membuat
    CHAT_CONVERSATIONS ||--o{ CHAT_MESSAGES : berisi
    MEDIA_ASSETS |o--o{ CHAT_MESSAGES : melampirkan
```

Satu anggota dapat membuat **lebih dari satu `user_cultivations`** per jenis. `care_logs.batch_id` mengelompokkan log Rawat Bersama. Snapshot `pet_name_at_care` dan `quantity_at_care` mengikuti data saat dilakukan. Setelah Phase 9C siap, penyelesaian fisik menautkan maksimal satu kegiatan bertanggal ke tiap log fisik. Hasil pemeriksaan disimpan pada kegiatan. FK revisi menjaga asal jadwal sendiri, template, dan profil. Snapshot JSON menyimpan label, jam, dan pengaturan historisnya. `point_transactions` mencatat hadiah harian terpisah.

### Inventaris 32 tabel aplikasi setelah Phase 9G

| Kelompok | Tabel |
| --- | --- |
| Akun dan hak akses (4) | `users`, `roles`, `user_roles`, `user_preferences` |
| Master budidaya dan konten CMS (7) | `cultivation_categories`, `species`, `media_assets`, `species_media`, `care_actions`, `species_care_actions`, `cultivation_guides` |
| Aktivitas anggota (4) | `user_cultivations`, `care_schedules`, `care_logs`, `point_transactions` |
| Konsultasi (2) | `chat_conversations`, `chat_messages` |
| Pengaturan dan jejak admin (2) | `app_settings`, `admin_audit_logs` |
| Sesi terpisah (2) | `admin_sessions`, `member_sessions` |
| Rencana perawatan (5) | `species_care_profiles`, `species_default_schedules`, `cultivation_care_plans`, `cultivation_care_action_preferences`, `care_schedule_rules` |
| Pelacakan dan kegiatan (3) | `cultivation_condition_tracking`, `care_schedule_revisions`, `care_schedule_occurrences` |
| Pengingat aplikasi (1) | `member_notifications` |
| Notifikasi perangkat (2) | `member_push_subscriptions`, `member_push_deliveries` |

[Standar dan penerbitan](docs/care-planning/species-care-profiles.md) · [Rujukan pertanian](docs/care-planning/agricultural-references.md) · [Resolusi jadwal](docs/care-planning/effective-scheduling.md) · [Zona dan pengulangan](docs/care-planning/timezone-and-recurrence.md) · [Kontrak Phase 9C](docs/care-planning/phase-9c-contract.md) · [Penyempurnaan UI](docs/ui-refinement/phase-9b.md)

[Mesin kondisi dan keteraturan](docs/care-condition/architecture.md) · [Kontrak agenda Phase 9D](docs/care-condition/phase-9d-contract.md) · [UI Phase 9C](docs/ui-refinement/phase-9c.md)

[Agenda kalender](docs/schedule/calendar-agenda.md) · [Arsitektur notifikasi](docs/notifications/architecture.md) · [UI Phase 9D](docs/ui-refinement/phase-9d.md)

## Cuaca Tani dan lokasi kebun

Buka **Cuaca Tani** di Beranda atau **Lokasi dan cuaca** di Profil. Setelah lokasi kebun dikonfirmasi, server mengambil perkiraan saat ini, prakiraan per jam, dan prakiraan hingga tujuh hari dari Open-Meteo. Anggota dapat memilih kota atau kecamatan, atau mengizinkan pengambilan perkiraan lokasi perangkat pada HTTPS atau `localhost`. Lokasi yang disimpan berlaku untuk semua Pet pada akun.

Phase 9E memakai `user_preferences.preferences_json` melalui kunci `weatherLocation`, `weatherOnboardingDismissed`, dan `weatherSkyMode`. ERD dan jumlah tabel aplikasi tetap sama. Kolom zona perawatan dan waktu jadwal menggunakan pengaturan yang sudah ada. Saran cuaca membantu pemeriksaan budidaya. Berbagi fakta cuaca di Tanya Tani memerlukan pilihan untuk setiap pertanyaan.

Backend mengaktifkan Open-Meteo dengan konfigurasi nonkomersial melalui [contoh lingkungan](backend/.env.example). Gunakan `WEATHER_ENABLED=false` untuk menonaktifkan permintaan. [Arsitektur](docs/weather/architecture.md) · [Ketentuan penyedia](docs/weather/provider-integration.md) · [Pengaturan lokasi](docs/weather/location-management.md) · [Privasi](docs/weather/privacy-and-permissions.md) · [UI Phase 9E](docs/ui-refinement/phase-9e.md)

### Aturan perubahan struktur selama PKM

- **Perubahan data** (mis. nama Pet, status panduan, gambar) dilakukan memakai `INSERT`, `UPDATE`, atau CMS setelah terbangun. Menjalankan ulang seed **bukan** cara memperbarui baris lama.
- **Perubahan struktur** dilakukan melalui perintah **`ALTER TABLE`** baru pada tab SQL dan dicatat dalam skrip perubahan berikutnya, misalnya:

  ```sql
  -- Contoh PENAMBAHAN kolom, hanya dijalankan sekali apabila belum ada.
  ALTER TABLE species ADD COLUMN harvest_days INT UNSIGNED NULL;
  ```

- Hindari `DROP TABLE`, `TRUNCATE`, atau penghapusan foreign key tanpa menilai dampaknya. Cadangkan data sebelum migrasi yang berisiko meskipun masih lokal.
- `species_care_actions.species_id` harus sesuai dengan `user_cultivations.species_id` pada jadwal/jurnal; **backend wajib memvalidasi kesesuaian tersebut** karena foreign key masing-masing saja belum menjamin keduanya sejenis.
- Seluruh kunci rahasia RAG/cuaca disimpan di **environment server Node.js** (misalnya `.env` yang di-`gitignore`), bukan di `app_settings`, `VITE_*`, atau browser.
- Metadata gambar disimpan di `media_assets`, sedangkan file fisiknya di penyimpanan server. Aset katalog bersifat publik; foto konsultasi pribadi harus mempunyai kontrol akses.
- Data lama `localStorage` dipertahankan tanpa dimuat ke akun; verifikasi pemilik diperlukan sebelum migrasi yang dibantu pengembang. Akun administrator diprovisi melalui CLI; **tidak ada password atau akun admin dummy di seed**.
- Jenis CMS dibaca melalui katalog dinamis. Slug hanya mengidentifikasi jenis; progres pribadi dan jadwal menggunakan ID cultivation. Jenis katalog arsip tidak ditawarkan untuk pembuatan baru; identitas Pet lama, referensi media dan riwayatnya tetap tersimpan.

## Panduan interaktif Phase 9F

Buka **Panduan** di Beranda atau **Cara memakai Dewi Sri** di Profil. Anggota dapat mengikuti panduan awal, memilih satu dari sembilan bab fitur, atau membaca panduan tertulis. Sorotan mengikuti layar dan dialog aplikasi yang digunakan sehari-hari. Formulir latihan dan interaksi penjelasan menjaga catatan budidaya tetap utuh.

Progres tersimpan pada akun dalam `user_preferences.preferences_json.guidedTutorial`. Anggota dapat melanjutkan, mengulang, atau menutup panduan kapan saja. Fitur ini menggunakan tabel preferensi yang sudah ada. [Arsitektur](docs/tutorial/architecture.md) · [Bab](docs/tutorial/chapter-registry.md) · [Penyimpanan](docs/database/09f-tutorial-progress.md) · [UI Phase 9F](docs/ui-refinement/phase-9f.md)

### Tutorial Budidaya

Buka **Beranda → Panduan & catatan → Tutorial Budidaya**, atau **Pelajari cara budidaya** dari Informasi Pet. Ada 42 demonstrasi dalam tujuh tutorial tanaman. Lele, Nila, Ikan Mas, dan Ayam Petelur tersedia sebagai panduan tertulis. Anggota dapat mulai belajar sebelum menambahkan Pet.

Kemajuan belajar mengikuti akun. Simulasi berjalan dengan aset lokal dan tidak mencatat kegiatan kebun. CMS menyediakan **Panduan Budidaya → Tutorial animasi** untuk memeriksa adegan yang sama dengan anggota. Phase 11A memakai skema yang sudah ada. [Arsitektur, cakupan, sumber, dan verifikasi](docs/phase-11a-cultivation-tutorials.md)

## Pemasangan dan notifikasi perangkat Phase 9G

Buka **Profil → Aplikasi di perangkat** untuk melihat petunjuk pemasangan dan mengelola perangkat yang terhubung. **Pengingat perawatan** mengatur pengingat akun. Anggota memberi izin notifikasi melalui browser untuk setiap perangkat. Ketukan pada pengingat meminta rincian terbaru setelah akun diperiksa.

Untuk menguji pemasangan lokal, jalankan `npm run build` lalu `npm run preview:pwa`. Preview berjalan di `http://localhost:3010` dan meneruskan `/api` ke backend lokal. Shell publik menyediakan layar sambungan saat perangkat luring. Data akun dan pencatatan perawatan memerlukan server.

Operator menjalankan migrasi aditif 9G melalui phpMyAdmin. Web Push memakai proses worker yang berjalan terus. Jalankan `npm run worker:push:dev` di folder backend untuk pengembangan, atau `npm run worker:push` setelah build backend. API dan worker memakai konfigurasi database dan kredensial yang sama. [Migrasi](docs/database/09g-migration.md) · [Instalasi](docs/pwa/installation.md) · [Web Push](docs/push/architecture.md) · [Deployment](docs/deployment/production-readiness.md)
