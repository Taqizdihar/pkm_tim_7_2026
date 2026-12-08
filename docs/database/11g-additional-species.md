# Katalog Pet tambahan

Anggota memilih spesies terbit melalui **Pet Saya → Tambah Pet**. Katalog global membaca `species`, kategori aktif, media, dan tindakan perawatan. Setiap Pet yang ditambahkan menjadi baris `user_cultivations` milik akun yang sedang masuk. Jika nama panggilan kosong, nama tampilan mengikuti nama spesies. Kelompok tetap memakai jumlah yang diisi anggota.

## Pemasangan lewat phpMyAdmin

1. Pastikan database tujuan sudah memakai [skema dan data awal produksi](production/README.md). Untuk instalasi baru, selesaikan verifikasi data dasar dahulu. Siapkan cadangan sebelum memperbarui database aktif.
2. Pilih database yang tepat di phpMyAdmin, lalu impor seluruh [11g_additional_pet_species.sql](11g_additional_pet_species.sql). Skrip memakai MySQL 8.0.30 dan menambah data katalog menggunakan tabel sementara. Menjalankan skrip lagi mempertahankan data yang sudah ada, termasuk perubahan katalog yang telah ditinjau.
3. Periksa hasil akhir. Pada pemasangan awal, semua 14 baris harus menunjukkan `published`, `normal_image` bernilai `1`, `care_actions` bernilai `3`, dan `profile_version_1` bernilai `draft`. Jika ada nilai kosong atau jumlah kurang, periksa benturan slug dan tindakan yang dinonaktifkan sebelum mengubah data yang sudah ada.
4. Pull `main` dan deploy frontend serta backend secara manual. Dari akun anggota, buka **Tambah Pet**, coba **Hewan Ternak** dan **Tanaman**, lalu tambah satu Pet untuk menguji gambar dan jadwal sendiri.

## Menambah spesies berikutnya

- Pilih slug unik dengan huruf kecil dan tanda hubung. Hubungkan `species.category_id` ke kategori yang aktif beserta seluruh induknya. Gunakan **Tanaman → Sayuran** atau **Tanaman → Biji-bijian** untuk tanaman yang sesuai. **Hewan Ternak** memakai `habitat_key='ternak'` dan diwarisi oleh Unggas, Ruminansia, serta Hewan Kecil.
- Simpan ilustrasi WebP transparan sebagai `public/assets/generated/{slug}.webp` dan catat prompt di `public/assets/generated/prompts.json`. Daftarkan `media_assets` dengan MIME `image/webp`, ukuran byte aktual, visibilitas `public` dan URL `/assets/generated/{slug}.webp`. Buat hubungan `species_media` dengan `state_key='normal'`.
- Simpan `{"additionalPet": true}` di `species.config_json`. Gunakan `short_note` yang menjelaskan ciri spesies dengan singkat. Terbitkan entri katalog ketika gambar, kategori, dan tindakan sudah siap. Hubungkan tindakan umum yang sesuai melalui `species_care_actions` dan gunakan efek metrik virtual yang sudah dikenal.
- Buat profil versi awal berstatus **Draf** di **Standar Perawatan** atau melalui seed data, dengan referensi kosong sampai bukti tersedia. Ilustrasi statis dipakai otomatis. Paket animasi khusus bisa disiapkan kemudian melalui registri animasi yang sudah ada, sementara gambar `normal` tetap dipakai apabila animasi gagal atau tidak tersedia.

## Meninjau dan menerbitkan panduan

Anggota dapat mencatat perawatan dan membuat jadwal sendiri sejak spesies tersedia. Selama panduan tertulis belum terbit, halaman panduan menampilkan pemberitahuan bahwa materi sedang disiapkan. Tanya Tani memakai nama dan kategori pilihan anggota serta menandai jawaban sebagai panduan umum selama masa ini.

Setelah isi dan sumber ditinjau, pilih spesies di CMS **Panduan Budidaya**, simpan naskah berstatus **Draf**, lalu ubah ke **Terbit** setelah persetujuan. Cantumkan rujukan yang benar-benar mendasari naskah. Standar jadwal mempunyai alur tinjauan sendiri. Gunakan **Standar Perawatan** untuk melengkapi sumber, meninjau tindakan dan pola jadwal, lalu menerbitkan versi yang siap ditawarkan kepada anggota. [Dokumentasi Standar Perawatan](../care-planning/species-care-profiles.md)

## Pengujian lokal

Buat database kosong pada MySQL 8.0.30 di `127.0.0.1` dengan nama `dewi_sri_phase11g_*`. Atur `PHASE11G_TEST_SCHEMA` ke nama tersebut dan jalankan `npm --prefix backend test`. Pengaturan koneksi uji mengikuti `PHASE9C_TEST_PORT`, `PHASE9C_TEST_USER`, dan `PHASE9C_TEST_PASSWORD`. Pengujian memasang data awal, mengimpor seed katalog dua kali, lalu menguji dua akun sintetis dengan Pet Bebek yang terpisah.
