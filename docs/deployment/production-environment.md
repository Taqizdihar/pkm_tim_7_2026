# Konfigurasi produksi

Mulai dari `backend/.env.production.example`. Simpan nilai sebenarnya pada sistem pengelola rahasia host atau berkas `.env` yang hanya dapat dibaca oleh pengguna layanan. Jalankan API, worker, dan CLI dari direktori backend, atau pasok environment melalui pengawas proses. Pengembangan lokal tetap menggunakan `backend/.env.example`.

| Pengaturan | Nilai produksi |
| --- | --- |
| `NODE_ENV`, `HOST`, `PORT` | `production`, interface privat seperti `127.0.0.1`, dan port internal seperti `3001` |
| `FRONTEND_ORIGIN` | Origin HTTPS publik persis, termasuk port nonstandar jika dipakai. Gunakan akar origin tanpa path |
| `TRUST_PROXY` | Bawaan `false`. Untuk satu nginx satu mesin melalui IPv4 loopback, gunakan `127.0.0.1` setelah memastikan API hanya bisa diakses proxy. Daftar IP/CIDR yang diverifikasi boleh dipisahkan koma |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Koneksi MySQL yang disediakan host dan akun runtime dengan hak minimum. Gunakan akun terpisah untuk DDL |
| `DB_TLS` | `true` untuk koneksi database jarak jauh atau bila host mewajibkan TLS. `false` tersedia untuk MySQL lokal terisolasi. Saat aktif, `DB_HOST` memakai DNS yang cocok dengan sertifikat |
| `DB_TLS_CA_FILE` | Opsional. Path PEM CA penyedia bila sertifikat tidak memakai trust store Node. Pengecekan sertifikat dan nama server tetap aktif |
| `SESSION_HOURS`, `MEMBER_SESSION_HOURS` | Durasi sesi admin dan anggota, masing-masing 8 dan 24 jam secara bawaan |
| `UPLOAD_DIR` | Path absolut pada volume yang persisten dan dapat ditulis, terpisah dari akar dokumen web |
| `CDN_API_KEY`, `CDN_BASE_URL`, `CDN_PROJECT_ID` | Isi ketiganya di environment backend untuk menyimpan foto profil dan Tanya Tani di Kroombox. Contoh URL bridge `https://api-cdn.kroombox.com/api/bridge`. |
| Zona waktu | Konfigurasikan proses Node dan sesi/default MySQL ke UTC sebelum membuat data dan akun. Zona waktu budidaya dipilih anggota di aplikasi |

Pendaftaran memakai batas tersendiri, lima percobaan per 15 menit per alamat IP yang ditentukan Express. Gateway tepercaya harus menyaring atau mengganti `X-Forwarded-For` dan backend harus tetap berada di jalur privat. Bila Express hanya melihat alamat gateway, klien berbagi batas tersebut. Verifikasi topologi Nginx Kroombox dan pengaturan `TRUST_PROXY` yang sudah tersedia sebelum mengundang anggota. Penghitung berada di memori tiap proses PM2 dan dimulai lagi saat proses restart. [Panduan Express untuk reverse proxy](https://expressjs.com/en/guide/behind-proxies/)

### Foto anggota di Kroombox

Setelah backend dirilis dengan tiga variabel CDN, foto profil dan foto Tanya Tani baru dikirim sebagai berkas terenkripsi ke proyek yang dipilih. API anggota mengembalikan WebP melalui URL yang sama setelah memeriksa sesi dan pemilik. MySQL menyimpan referensi dan kunci enkripsi per foto, sehingga rotasi kunci API CDN tidak mengubah kunci foto. Media katalog tetap menggunakan `UPLOAD_DIR`.

Jalankan `npm run media:backfill-cdn` dari direktori backend yang sudah dibangun dan memiliki akses ke database serta `UPLOAD_DIR` produksi. Perintah ini menyalin foto profil aktif dan foto yang terhubung ke riwayat Tanya Tani, memeriksa salinan CDN, lalu memperbarui referensi internal. URL lama dan file lokal tetap tersedia. Perintah dapat dijalankan kembali untuk melanjutkan data yang belum tersalin. Periksa hasil perintah dan kapasitas proyek sebelum menghapus salinan lokal.

### Tanya Tani dan cuaca

Template menetapkan `AI_ENABLED=true`, `AI_PRIMARY_PROVIDER=rag`, `AI_FALLBACK_PROVIDER=local`, `AI_LOCAL_FALLBACK_ENABLED=true`, `AI_EXTERNAL_MODE=demo`, `RAG_ENABLED=true`, `RAG_MODE=full_first`, `RAG_FALLBACK_TO_HYBRID=true`, dan `RAG_FALLBACK_TO_GEMINI=true`. Enum `demo` adalah nilai aplikasi untuk pemrosesan eksternal pada akun anggota berizin, termasuk pada build produksi. Nilai `off` menutup jalur eksternal untuk latihan lokal atau saat persetujuan belum tersedia.

Alur teks yang berlaku adalah Full RAG Aiones → Hybrid Aiones dan Gemini → Local RAG dan Gemini → Gemini mandiri → panduan lokal. Masing-masing jalur mengikuti kelayakan permintaan, relevansi, pemutus sirkuit dan sisa deadline. Foto dikirim ke Gemini saat jalurnya tersedia. Kunci `RAG_API_KEY`, `GEMINI_API_KEY` dan `GEMINI_API_KEY_FALLBACK` berada di backend. Gunakan ID pengetahuan `kb_dewi_sri` dan hanya pakai model Gemini yang telah diverifikasi oleh pemilik proyek. Pengaturan `RAG_MEMBER_SHOW_*` bernilai `false` dan `RAG_ADMIN_SHOW_*` bernilai `true` di template. Uji koneksi penyedia melalui CMS secara sengaja setelah kredensial disetujui. [Rute, kuota, dan pemeriksaan korpus](../phase-11b-local-knowledge-and-ai-resilience.md)

`LOCAL_KB_ENABLED`, `LOCAL_KB_INCLUDE_TUTORIALS`, dan `LOCAL_KB_INCLUDE_CMS_GUIDES` aktif. Pastikan `backend/dist/knowledge` ikut dalam artefak. `WEATHER_ENABLED=true`, `WEATHER_PROVIDER=bmkg`, dan `WEATHER_LOCATION_SEARCH_COUNTRY=ID` mengaktifkan BMKG dengan cadangan Open-Meteo dan pencarian lokasi Indonesia. Izinkan HTTPS keluar ke BMKG, BIG, dan Open-Meteo. Backend menjaga waktu lokal kegiatan melalui zona IANA yang dipilih anggota. [Konfigurasi Phase 11F](../phase-11f-bmkg-and-landing-redesign.md)

### Notifikasi perangkat

| Mode | Pengaturan dan proses |
| --- | --- |
| MVP inti | `WEB_PUSH_ENABLED=false` dan `PUSH_WORKER_ENABLED=false`. Jalankan API. Pengingat dan kotak masuk dalam aplikasi tetap mengikuti penyimpanan dan agenda MySQL |
| Dengan Web Push | Aktifkan kedua flag. Pasang `VAPID_SUBJECT`, pasangan `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY`, serta `PUSH_SUBSCRIPTION_ENCRYPTION_KEY` stabil pada API dan worker. Jalankan `npm run worker:push` dengan pengawas proses. Izinkan akses MySQL dan tujuan pengiriman HTTPS |

Simpan kunci yang sama melintasi rilis. Cap waktu heartbeat menunjukkan aktivitas worker. Penerimaan pada perangkat perlu diperiksa sendiri. [Format VAPID dan enkripsi](../push/vapid-configuration.md)
