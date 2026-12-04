# Phase 11D.1 · Pendaftaran mandiri anggota

Dewi Sri ditujukan untuk KWT Dewi Sri dan pendaftaran akun anggota terbuka untuk umum. Sebelumnya, pengelola harus membuat setiap akun di CMS. Sekarang calon anggota dapat memilih **Daftar** dari `/login` atau membuka `/register` langsung. Akun aktif segera setelah pendaftaran dan anggota masuk ke Beranda tanpa menunggu persetujuan pengelola.

## Alur anggota

Formulir memakai **Nama lengkap**, **Nomor HP**, **Email (opsional)**, **Kata sandi**, dan **Ulangi kata sandi**. Nomor memakai keypad ponsel, kedua isian sandi memiliki tombol tampilkan sendiri, dan kesalahan isian tampil di dekat kolom terkait. Anggota dapat kembali ke login melalui tautan **Masuk**. Login menerima nomor HP, email, dan username lama. Bantuan perubahan identitas atau pemulihan akses tersedia melalui pengelola KWT.

Setelah pendaftaran, aplikasi memeriksa bahwa browser dapat memakai cookie baru, mengganti CSRF di memori, membatalkan permintaan sesi lama, lalu memuat bootstrap Beranda. Jika akun sudah terbentuk tetapi cookie gagal digunakan, aplikasi mengarahkan anggota ke login dengan pemberitahuan bahwa akun sudah dibuat. Akun baru dimulai tanpa Pet, jadwal, poin, atau progres tutorial. Undangan Panduan Aplikasi dapat dilewati dan dibuka lagi. Tutorial Budidaya, Tanya Tani, dan Profil tersedia dari alur aplikasi yang ada.

## Kontrak API

`POST /api/v1/auth/register` menerima `Content-Type: application/json` dan `Origin` yang sama dengan `FRONTEND_ORIGIN`. Permintaan memakai kontrak berikut.

```json
{
  "name": "Nama Anggota",
  "phone_number": "081234567890",
  "email": null,
  "password": "contoh kata sandi",
  "confirm_password": "contoh kata sandi"
}
```

- Nama wajib diisi, maksimal 100 karakter. Nomor HP wajib berupa string. Format `08…`, `+628…`, dan `628…` dengan spasi atau tanda hubung yang didukung disimpan sebagai nomor lokal `08…`.
- Email boleh dihilangkan atau dikirim sebagai `null` atau kosong. Nilai itu disimpan sebagai SQL `NULL`. Email yang diisi dipangkas, dijadikan huruf kecil, divalidasi, dan dibatasi sampai 191 karakter.
- Kata sandi dan ulangan wajib sama, 8–200 karakter, dan spasi dipertahankan. Server menolak properti di luar kontrak, termasuk status, username, peran, dan atribut administratif.
- HTTP `201` mengembalikan `{success: true, data}` dengan identitas aman yang sama seperti login dan `data.csrfToken`. Cookie `dewi_member` memakai HttpOnly, SameSite=Lax, path `/api/v1`, Secure di produksi, dan durasi `MEMBER_SESSION_HOURS` yang sudah ada.

Kesalahan memakai `{success: false, error: {code, message}}`. JSON yang rusak mendapat `400`, asal yang ditolak `403`, konflik identitas `409`, isi di atas 200 KiB `413`, tipe isi selain JSON `415`, isian yang tidak sesuai `422`, batas percobaan `429`, dan kontrak database atau peran yang belum siap `503`.

## Database, CMS, dan perlindungan

- Transaksi yang sama membuat `users`, menetapkan satu peran `member` di `user_roles`, mengisi `user_preferences`, dan menerbitkan `member_sessions`. Akun lokal berstatus `active`, dengan username, pembuat, verifikasi email, dan batas waktu sandi sementara bernilai `NULL`. Akun tidak wajib mengganti kata sandi. Waktu login, pembuatan, pembaruan, dan perubahan kata sandi memakai waktu UTC MySQL. Preferensi awal sama dengan pembuatan melalui CMS.
- Unique index MySQL menangani konflik nomor dan email, termasuk permintaan bersamaan. Pesan konflik tidak menyebut akun yang ada. Kontak dipakai untuk login dan belum terverifikasi sebagai identitas atau keanggotaan KWT. Pengelola dapat menyelesaikan konflik dari CMS.
- Kata sandi diproses dengan Argon2id dan hanya digest sesi yang disimpan di database. API tidak mengirim kata sandi, konfirmasi, hash, atau token sesi mentah di JSON. Mutasi anggota yang sudah masuk tetap memerlukan pemeriksaan asal dan CSRF. Pendaftaran tidak membuat catatan audit admin dan tidak memanggil penyedia AI atau cuaca. Batas permintaan dan pemutus sirkuit Tanya Tani tetap berlaku.
- CMS menampilkan pendaftar baru dalam daftar, pencarian, halaman, dan hitungan anggota yang sama. Pengelola tetap dapat membuat dan mengubah akun, mengatur status, mengatur ulang kata sandi, mencabut sesi melalui perubahan akun, dan memeriksa Pet. **Dibuat admin** ditampilkan jika `created_by` masih menunjuk pembuat. Asal akun dengan pembuat kosong tidak bisa dipastikan untuk semua data lama, sehingga tidak diberi label. Login admin tetap di `/admin/login` dan pembuatan akun admin tetap melalui CLI.
- Batas pendaftaran terpisah dari login, lima percobaan per IP per 15 menit dan maksimal empat proses pendaftaran berjalan sekaligus per proses Express. Express memakai IP dari socket atau rantai proxy yang disetujui melalui `TRUST_PROXY`. Tanpa alamat klien dari proxy tepercaya, permintaan yang sampai dari gateway yang sama berbagi batas. Penghitung di memori terpisah antarproses PM2. Verifikasi pemetaan alamat di host sebelum mengundang anggota. [Konfigurasi produksi](deployment/production-environment.md)
- Respons autentikasi memakai `Cache-Control: no-store`. Service worker menangani `/register` sebagai navigasi SPA dan tidak menyimpan atau mengulang permintaan POST. Saat luring, formulir meminta sambungan dan tidak mengirim data. Rilis PWA tetap memakai pembaruan aset berdasarkan sidik isi.

## Rilis ulang Kroombox

**SQL tambahan tidak diperlukan. Variabel environment tambahan tidak diperlukan. Redeploy Kroombox diperlukan.** Skema konsolidasi sudah memiliki kolom, unique index, preferensi, peran anggota, dan tabel sesi yang dipakai. Pemilik proyek menjalankan redeploy frontend dan backend dari commit `main` melalui integrasi GitHub. Gunakan build, PM2, basis data, direktori upload, korpus pengetahuan lokal, dan mode Web Push yang telah dikonfigurasi. Nginx harus meneruskan `/api/v1` ke Express dan menyajikan `index.html` ketika `/register` dibuka langsung atau dimuat ulang. [Runbook](deployment/deployment-runbook.md)

Sesudah redeploy, buka `/login` dan muat ulang `/register` dari tautan langsung. Dengan akun uji yang disetujui, periksa pendaftaran, Beranda kosong, penolakan duplikat, logout dan login, lalu temukan akun di CMS. Verifikasi pencabutan sesi setelah akun dinonaktifkan, pembaruan PWA, dan pemisahan batas IP melalui gateway. [Uji host dan tangkapan layar PKM](deployment/hosted-smoke-test.md)

## Verifikasi lokal

| Pemeriksaan | Hasil |
| --- | --- |
| TypeScript dan build produksi | `npm run lint`, `npm run build`, `npm --prefix backend run typecheck`, dan `npm --prefix backend run build` lulus dengan Node.js 24. Build frontend melaporkan peringatan ukuran chunk utama Vite. |
| Unit frontend | `npm test` meluluskan 139 tes, termasuk kebijakan cache PWA dan penolakan POST saat luring. |
| Backend dan MySQL | `npm --prefix backend test` meluluskan 167 tes. Sebelas tes dengan fixture database fase lama dilewati karena skema fixture tersebut tidak disediakan. Uji skema produksi berjalan pada instans MySQL lokal terisolasi dan mencakup dua pendaftaran serentak, sesi, CMS, jadwal, kondisi Pet, konsultasi lokal, serta progres kedua jenis tutorial. |
| Artefak | `npm run test:artifacts` meluluskan tiga tes untuk 11 paket Pet, 42 langkah tutorial, shell PWA, dan 30 dokumen pengetahuan. |
| Regresi Playwright | Sebanyak 112 skenario lulus lintas beberapa putaran. Dua skenario browser MySQL Phase 9C/9D dilewati karena fixture khususnya belum disediakan. Pemeriksaan yang gagal pada putaran awal diulang setelah memperbarui assertions lama Tanya Tani, menunggu navigasi PWA, dan menyelesaikan build sebelum menjalankan browser. |
| Browser setara produksi | Edge menjalankan build frontend melalui proxy lokal ke Express dan MySQL terisolasi. Pendaftaran nyata, cookie Secure, pemulihan sesi setelah reload, isolasi CMS, penampilan akun di CMS, serta pencabutan sesi setelah penonaktifan lulus. |
| Kontrol dan tata letak | Pemeriksaan Playwright mencakup 320, 360, 390, 430, 768, 1024, dan 1440 px, navigasi keyboard, label input, visibilitas kata sandi, dan ketiadaan luapan horizontal. Tangkapan 320, 768, dan 1440 px ditinjau di layar. Pada viewport yang dipendekkan, isian terakhir dan tombol daftar dapat digulir ke tampilan. Kontras garis input terhadap krem 3,59:1, teks bantuan 5,58:1, dan tautan 6,45:1. |

Data dan kredensial pengujian bersifat sintetis. Pengujian tidak memakai kuota penyedia AI eksternal. Perilaku gateway Kroombox, pembaruan PWA pada instalasi produksi, dan keyboard ponsel fisik masih perlu diperiksa di host dan perangkat tujuan.
