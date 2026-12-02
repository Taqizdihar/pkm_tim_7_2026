# Melanjutkan dan mengulang panduan

Layar Beranda dan Profil membuka panduan yang sama. Panduan awal dan sembilan bab fitur menyimpan kemajuan masing-masing. Saat melanjutkan, controller mencari ID langkah yang tersimpan dalam daftar langkah yang berlaku untuk keadaan akun saat ini. Jika langkah sudah dihapus atau fitur tidak tersedia, panduan membuka langkah awal yang sesuai.

Panduan mulai menyimpan saat anggota memilih sebuah bab. Langkah yang berdekatan digabung selama 650 ms. Keluar dan menyelesaikan panduan langsung mengantrekan checkpoint terbaru. Undangan yang ditutup dan penyelesaian bab juga disimpan. Selama sambungan belum tersedia, progres sementara tetap tersedia di dalam aplikasi dan dapat dikirim kembali saat perangkat kembali daring atau panduan dibuka. Logout mengakhiri cache sesi. Progres yang sudah disimpan dapat dilanjutkan sesudah masuk lagi atau dari perangkat lain.

## API anggota

`GET /api/v1/member/tutorial/progress` membaca progres akun yang sudah masuk. `PATCH` pada jalur yang sama menggunakan cookie sesi dan pemeriksaan asal serta token CSRF milik API anggota. Kedua respons memakai `Cache-Control: private, no-store`. Isi permintaan dibatasi hingga 1 KiB dari JSON yang sudah diparse.

| Operasi | Data khusus |
| --- | --- |
| `dismiss-invitation` | Versi konten |
| `start`, `resume` | ID bab, ID langkah, ID sesi belajar baru, dan checkpoint server yang diharapkan. Pakai `expected: null` untuk bab yang belum dimulai. |
| `checkpoint`, `complete` | ID bab, ID langkah, ID sesi belajar saat ini, dan nomor urut positif |

Klien baru memakai `contentVersion` `9g-v1`. Server menerima `9f-v1` untuk operasi bab yang sudah ada pada Phase 9F. Server memeriksa ID dalam registri bersama. Waktu simpan dan selesai berasal dari server. Pembaruan yang terlambat diabaikan jika ID sesi sudah berganti, nomor urut sudah tersalip, atau bab sudah selesai. Jika dua perangkat mulai dari checkpoint yang sama, permintaan kedua mendapat konflik dan dapat memuat keadaan terbaru. Pilihan ulang dari awal membuat sesi belajar baru setelah pemeriksaan checkpoint dan membawa informasi penyelesaian sebelumnya.

## Data tersimpan

`schemaVersion: 1` mendeskripsikan bentuk metadata. `contentVersion` mencatat versi materi yang digunakan saat penyimpanan. `intro` menyimpan panduan awal dan `chapters` memetakan ID bab ke progres. ID langkah yang berasal dari versi lama tetap terbaca agar controller dapat menentukan fallback. Bab baru dapat dipelajari terpisah, dan metadata penyelesaian menyimpan waktu serta versi yang dicontohkan pada [catatan penyimpanan database](../database/09f-tutorial-progress.md).
