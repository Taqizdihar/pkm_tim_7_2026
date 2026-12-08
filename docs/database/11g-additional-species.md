# Katalog Pet tambahan

Anggota memilih spesies terbit melalui **Pet Saya → Tambah Pet**. Katalog global membaca `species`, kategori aktif, media, dan tindakan perawatan. Setiap Pet yang ditambahkan menjadi baris `user_cultivations` milik akun yang sedang masuk. Jika nama panggilan kosong, nama tampilan mengikuti nama spesies. Kelompok tetap memakai jumlah yang diisi anggota.

## Pemeriksaan produksi Phase 11G.1

Pada 8 Desember 2026, `GET /api/v1/catalog` produksi mengembalikan 25 spesies terbit, termasuk 14 jenis di bawah ini. Semua 14 memiliki tautan ilustrasi `normal` dan tiga tindakan aktif. Keempat kategori ternak memakai `kandang` pada data yang dipasang, sehingga pemetaan lama memasukkan enam jenis ternak ke Ayam. Aplikasi sekarang mengikuti induk `hewan-ternak` dan menerima `kandang` maupun `ternak` untuk cabang itu. Ayam tetap memakai kategorinya sendiri.

Endpoint kesiapan database, Multi-Pet, dan kondisi perawatan melaporkan siap. Endpoint database mencocokkan schema yang telah dikonfigurasi di backend dan merahasiakan namanya. Untuk mengecek nama produksi, baca `DB_NAME` di konfigurasi backend Kroombox dan bandingkan dengan `SELECT DATABASE()` di tab SQL phpMyAdmin. Tidak ada koneksi langsung ke database produksi dalam pemeriksaan ini.

Saat diperiksa, katalog produksi masih mengembalikan `additional: false` untuk keempat belas jenis karena SQL pemasangan awal tidak mengisi `config_json`. SQL itu meninggalkan catatan peninjauan khusus pada standar perawatan versi 1. Backend memakai penanda tersebut bila `additionalPet` belum diset. Setelah backend diperbarui, pemasangan awal yang masih memiliki penanda langsung menampilkan **TAMBAHAN** tanpa penyuntingan CMS atau impor SQL. Jika catatan itu sudah diubah sebelum pembaruan ini, [11g1_additional_pet_metadata.sql](11g1_additional_pet_metadata.sql) dapat mengisi flag yang belum ada secara sekaligus. Script tersebut mempertahankan nilai yang sudah diset.

## Data dan ilustrasi

MySQL → repositori katalog → `/api/v1/catalog` → kategori dan subkategori Tambah Pet → `POST /api/v1/member/cultivations` → bootstrap anggota. Repositori menerbitkan jenis yang berstatus `published` dan memiliki rantai kategori aktif. Formulir membaca respons server, dan server memeriksa status serta kategori kembali ketika menyimpan. Ilustrasi diambil dari hubungan `species_media`; `PetVisual` memakai gambar itu di pratinjau, koleksi, habitat, detail, jadwal, dan jurnal. Riwayat tetap memakai nama dan jumlah yang tercatat saat perawatan.

| Kategori | File di `public/assets/generated/` |
| --- | --- |
| Hewan Ternak → Unggas | `bebek.webp`, `puyuh.webp` |
| Hewan Ternak → Ruminansia | `kambing.webp`, `domba.webp`, `sapi.webp` |
| Hewan Ternak → Hewan Kecil | `kelinci.webp` |
| Tanaman → Sayuran | `tomat.webp`, `terong.webp`, `mentimun.webp`, `bayam.webp`, `kacang-panjang.webp`, `bawang-merah.webp`, `pakcoy.webp` |
| Tanaman → Biji-bijian | `jagung.webp` |

Semua URL produksi di atas merespons HTTP 200 dan `image/webp`. Keempat belas gambar produksi cocok dengan hash SHA-256 file repositori. Pengujian lokal mendekode file WebP dan memeriksa kanal alpha. [Ringkasan dan definisi statistik Pet Saya](../multi-pet-verification.md#phase-11g1-overview)

## Spesies Utama dan Spesies Tambahan

Phase 11G.2 menampilkan kelompok spesies dalam kategori yang sama. `species.config_json.additionalPet` dibaca oleh server dan dikirim sebagai `additional` pada katalog serta data Pet milik anggota. Nilai `true` memakai label **TAMBAHAN**, sedangkan nilai `false` memakai **UTAMA**. Kategori, penerbitan, ilustrasi dan jumlah Pet tetap memakai data masing-masing.

Anggota bisa mencari kedua kelompok sekaligus dalam kategori yang dipilih. Saat pencarian dikosongkan, filter subkategori sebelumnya kembali aktif. Label yang sama tampil pada pratinjau, kartu Pet Saya, detail dan formulir ubah. CMS menampilkan nilai bawaan dari pemasangan awal pada **Jenis tambahan** dan tetap memakai nilai yang disimpan secara eksplisit. Saat standar perawatan versi 1 disunting melalui CMS, backend menyimpan asal spesies sebelum mengganti catatan penanda.

## Pemasangan lewat phpMyAdmin

1. Pastikan database tujuan sudah memakai [skema dan data awal produksi](production/README.md). Untuk instalasi baru, selesaikan verifikasi data dasar dahulu. Siapkan cadangan sebelum memperbarui database aktif.
2. Untuk database yang belum pernah mendapat katalog tambahan, pilih database yang tepat di phpMyAdmin lalu impor [11g_additional_pet_species.sql](11g_additional_pet_species.sql). Jika sudah dipasang, gunakan pemeriksaan dan perbaikan metadata di atas.
3. Periksa hasil akhir. Pada pemasangan awal, semua 14 baris harus menunjukkan `published`, `normal_image` bernilai `1`, `care_actions` bernilai `3`, dan `profile_version_1` bernilai `draft`. Jika ada nilai kosong atau jumlah kurang, periksa benturan slug dan tindakan yang dinonaktifkan sebelum mengubah data yang sudah ada.
4. Pull `main` dan deploy frontend serta backend secara manual. Dari akun anggota, buka **Tambah Pet**, coba **Hewan Ternak** dan **Tanaman**, lalu tambah satu Pet untuk menguji gambar dan jadwal sendiri.

## Menambah spesies berikutnya

- Pilih slug unik dengan huruf kecil dan tanda hubung. Hubungkan `species.category_id` ke kategori yang aktif beserta seluruh induknya. Gunakan **Tanaman → Sayuran** atau **Tanaman → Biji-bijian** untuk tanaman yang sesuai. Untuk kategori baru gunakan `habitat_key='ternak'` pada induk **Hewan Ternak**, lalu biarkan Unggas, Ruminansia, dan Hewan Kecil mewarisinya.
- Simpan ilustrasi WebP transparan sebagai `public/assets/generated/{slug}.webp` dan catat prompt di `public/assets/generated/prompts.json`. Daftarkan `media_assets` dengan MIME `image/webp`, ukuran byte aktual, visibilitas `public` dan URL `/assets/generated/{slug}.webp`. Buat hubungan `species_media` dengan `state_key='normal'`.
- Simpan `{"additionalPet": true}` di `species.config_json`. Gunakan `short_note` yang menjelaskan ciri spesies dengan singkat. Terbitkan entri katalog ketika gambar, kategori, dan tindakan sudah siap. Hubungkan tindakan umum yang sesuai melalui `species_care_actions` dan gunakan efek metrik virtual yang sudah dikenal.
- Buat profil versi awal berstatus **Draf** di **Standar Perawatan** atau melalui seed data, dengan referensi kosong sampai bukti tersedia. Ilustrasi statis dipakai otomatis. Paket animasi khusus bisa disiapkan kemudian melalui registri animasi yang sudah ada, sementara gambar `normal` tetap dipakai apabila animasi gagal atau tidak tersedia.

## Meninjau dan menerbitkan panduan

Anggota dapat mencatat perawatan dan membuat jadwal sendiri sejak spesies tersedia. Selama panduan tertulis belum terbit, halaman panduan menampilkan pemberitahuan bahwa materi sedang disiapkan. Tanya Tani memakai nama dan kategori pilihan anggota serta menandai jawaban sebagai panduan umum selama masa ini.

Setelah isi dan sumber ditinjau, pilih spesies di CMS **Panduan Budidaya**, simpan naskah berstatus **Draf**, lalu ubah ke **Terbit** setelah persetujuan. Cantumkan rujukan yang benar-benar mendasari naskah. Standar jadwal mempunyai alur tinjauan sendiri. Gunakan **Standar Perawatan** untuk melengkapi sumber, meninjau tindakan dan pola jadwal, lalu menerbitkan versi yang siap ditawarkan kepada anggota. [Dokumentasi Standar Perawatan](../care-planning/species-care-profiles.md)

## Pengujian lokal

Buat database kosong pada MySQL 8.0.30 di `127.0.0.1` dengan nama `dewi_sri_phase11g_*`. Atur `PHASE11G_TEST_SCHEMA` ke nama tersebut dan jalankan `npm --prefix backend test`. Pengaturan koneksi uji mengikuti `PHASE9C_TEST_PORT`, `PHASE9C_TEST_USER`, dan `PHASE9C_TEST_PASSWORD`. Pengujian memasang data awal, mengimpor seed katalog dua kali, lalu menguji dua akun sintetis dengan Pet Bebek yang terpisah.

Phase 11G.1 juga menyediakan `PHASE11G1_TEST_SCHEMA` untuk menguji alur anggota pada database uji terisolasi `dewi_sri_phase11g_*` yang sudah berisi katalog. Pada MySQL 8.0.30, akun sintetis berhasil membuat Bebek, Kambing, Kelinci, Tomat, Kacang Panjang, Jagung, Lele dan Ayam Petelur. Data tetap tersedia setelah masuk ulang. Jadwal Bebek hanya tersedia bagi akun pemiliknya. Pengujian memakai database uji yang sudah diisi sehingga tidak mengimpor SQL.

Uji browser memeriksa pemetaan `kandang` lama, filter, gambar, dan statistik pada sembilan ukuran viewport. Jalankan `tests/browser/additional-species.spec.ts` dengan `PHASE11G1_CATALOG_SNAPSHOT` menunjuk ke salinan respons JSON dari endpoint katalog untuk mengulang pemeriksaan menggunakan respons produksi. Pemeriksaan pada perangkat fisik dan uji akun produksi setelah redeploy tetap merupakan pemeriksaan manual.
