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

Setelah schema dan seed diverifikasi, jalankan `node dist/cli.js create` dari backend, lalu ikuti prompt untuk admin pertama. CLI juga mendukung `list`, `reset-password`, dan `disable`. Buat anggota dari CMS dan sampaikan kredensial sementara melalui kanal privat. Verifikasi keharusan ganti kata sandi. [Provisioning admin dan anggota](../../backend/README.md#cli-account-maintenance)

## Sajikan satu origin HTTPS

Sesuaikan nama domain, sertifikat, lokasi frontend, dan alamat API pada contoh nginx. Jalankan `nginx -t` sebelum reload. `proxy_pass` tanpa komponen URI mempertahankan `/api`. Pengaturan `try_files` memisahkan fallback SPA dari permintaan API dan media yang hilang. Terapkan pemetaan serupa pada platform lain. Periksa ulang header penerus di seluruh topologi dan isi `TRUST_PROXY` sesuai alamat proxy yang terverifikasi. [Contoh nginx](nginx.conf.example) · [Dokumentasi nginx proxy](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) · [Dokumentasi nginx try_files](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files)

- HTML, manifest PWA, dan service worker memakai `Cache-Control: no-cache` agar klien memeriksa versi terbaru.
- JS/CSS dengan sidik isi memakai cache satu tahun dan `immutable`. Simpan paket hashed rilis lama selama masa transisi tab aktif dan pembaruan service worker.
- Gunakan cache pendek untuk media publik dengan URL tetap. Media anggota diakses melalui API berotorisasi. Direktori upload tidak ikut pada web root atau fallback SPA.
- Periksa `Content-Type` manifest dan JavaScript, navigasi langsung serta muat ulang. URL tutorial anggota berbentuk `/?screen=tutorial_budidaya&species=sorgum` dan harus tetap terbawa saat anggota masuk. [Langkah uji](hosted-smoke-test.md)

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
