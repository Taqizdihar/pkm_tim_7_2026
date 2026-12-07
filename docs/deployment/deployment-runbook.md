# Runbook deployment

## Siapkan artefak

Gunakan Node.js 24 LTS pada target yang sesuai. Pasang dependensi untuk OS dan arsitektur server dari lockfile. Sharp dan Argon2 memakai modul native. Jangan menyalin `node_modules` Windows ke Linux.

```bash
npm ci
npm run lint
npm test
npm run build
npm --prefix backend ci
npm --prefix backend run typecheck
npm --prefix backend test
npm --prefix backend run build
npm run test:artifacts
```

Sajikan `dist/` frontend. Paket backend perlu memuat `backend/dist/`, `backend/package.json`, lockfile dan dependensi runtime. `npm ci --omit=dev` dapat dipakai di direktori backend artefak setelah build terpisah. Gunakan `npm start` dari direktori backend. Untuk Web Push, jalankan `npm run worker:push` sebagai layanan terpisah dengan environment dan koneksi yang sama. Gunakan `backend/dist/knowledge` yang sudah dibangun.

## Siapkan database dan akun

Buat database MySQL kosong sesuai penamaan host. Jalankan SQL `00` sampai `03` sesuai petunjuk paket pada database yang dipilih di phpMyAdmin. Untuk database berisi data, lakukan verifikasi dan cadangan terlebih dahulu. Jangan campurkan paket fresh dengan migrasi historis atau ulangi repair Phase 10E. [Paket instalasi](../database/production/README.md)

Setelah schema dan seed database baru diverifikasi, jalankan `node dist/cli.js create` dari backend, lalu ikuti prompt untuk admin pertama. CLI juga mendukung `list`, `reset-password`, dan `disable`. Anggota dapat mendaftar di `/register`. Untuk mendampingi anggota melalui CMS, sampaikan kredensial sementara melalui kanal privat dan periksa alur ganti kata sandi. [Provisioning admin dan anggota](../../backend/README.md#kwt-member-accounts)

## Sajikan satu origin HTTPS

Sesuaikan nama domain, sertifikat, lokasi frontend, dan alamat API pada contoh nginx. Jalankan `nginx -t` sebelum reload. `proxy_pass` tanpa komponen URI mempertahankan `/api`. Pengaturan `try_files` memisahkan fallback SPA dari permintaan API dan media yang hilang. Terapkan pemetaan serupa pada platform lain. Periksa ulang header penerus di seluruh topologi dan isi `TRUST_PROXY` sesuai alamat proxy yang terverifikasi. [Contoh nginx](nginx.conf.example) · [Dokumentasi nginx proxy](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) · [Dokumentasi nginx try_files](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files)

- HTML, manifest PWA, dan service worker memakai `Cache-Control: no-cache` agar klien memeriksa versi terbaru.
- Di Cloudflare, gunakan aturan **Bypass cache** untuk path `/service-worker.js` dan purging untuk URL lama bila masih tersaji dari cache edge. Jika `beacon.min.js` gagal karena sertifikat dan situs tidak memakai Web Analytics, pilih **Manage site → Disable** pada konfigurasi Web Analytics. [Aturan cache Cloudflare](https://developers.cloudflare.com/cache/how-to/cache-rules/settings/) · [Setelan Web Analytics](https://developers.cloudflare.com/web-analytics/get-started/)
- JS/CSS dengan sidik isi memakai cache satu tahun dan `immutable`. Simpan paket hashed rilis lama selama masa transisi tab aktif dan pembaruan service worker.
- Gunakan cache pendek untuk media publik dengan URL tetap. Media anggota diakses melalui API berotorisasi. Direktori upload tidak ikut pada web root atau fallback SPA.
- Periksa `Content-Type` manifest dan JavaScript, navigasi langsung serta muat ulang. `/register` harus memakai fallback SPA. `/api/v1/auth/register` tetap diteruskan ke Express. URL tutorial anggota berbentuk `/?screen=tutorial_budidaya&species=sorgum` dan tetap terbawa saat anggota masuk. [Langkah uji](hosted-smoke-test.md)

## Rilis ulang Phase 11D.1 di Kroombox

Pilih commit Phase 11D.1 pada integrasi GitHub branch `main`. Pemilik proyek menjalankan redeploy frontend dan backend dengan pengaturan Fullstack Multi-Service yang sudah dipakai. Tahap ini memakai skema dan environment yang sudah tersedia sehingga tidak perlu mengimpor SQL, menambah variabel, atau membuat ulang akun. Periksa keluaran build dan proses PM2, lalu jalankan uji host. [Laporan fase](../phase-11d1-public-member-registration.md) · [Langkah uji](hosted-smoke-test.md)

## Periksa layanan

| Endpoint GET di bawah `/api/v1/health` | Arti |
| --- | --- |
| `/api/v1/health` | Proses API menerima permintaan |
| `/database` | Database dapat dihubungi dan nama skema cocok |
| `/member-schema`, `/multi-pet-schema` | Kontrak data autentikasi dan Pet |
| `/care-condition-schema`, `/notification-schema` | Kontrak agenda, kondisi, dan notifikasi dalam aplikasi |
| `/push-schema`, `/web-push` | Penyimpanan, konfigurasi dan heartbeat opsional |
| `/weather` | Konfigurasi adaptor cuaca, tanpa uji koneksi otomatis |

Periksa HTTP sekaligus `data.ready` atau `status` bila dikembalikan. Dashboard CMS memberi ringkasan tanpa memanggil layanan AI. Jalankan uji manual provider melalui Uji Tanya Tani sesuai ruang lingkup pemilik proyek.

Pemasangan aplikasi langsung terlihat pada perangkat yang membuka aplikasi dari layar utama. Untuk menghubungkannya ke akun guna menerima pengingat, siapkan VAPID pada API dan worker, lalu periksa `/web-push` hingga `ready: true`. Anggota dapat memilih **Profil → Kelola perangkat → Aktifkan notifikasi perangkat**. [Konfigurasi VAPID](../push/vapid-configuration.md) · [Worker pengiriman](../push/background-worker.md)
