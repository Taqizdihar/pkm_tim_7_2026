# Konfigurasi VAPID

Jalankan perintah ini pada mesin pengelola dari direktori `backend` sesudah memasang dependensi.

```bash
npx web-push generate-vapid-keys
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Perintah pertama menghasilkan satu pasangan VAPID. Perintah kedua membuat kunci 32 byte untuk perlindungan langganan. Salin hasil ke penyimpanan rahasia operator dan konfigurasi API serta worker.

| Variabel | Nilai |
| --- | --- |
| `VAPID_SUBJECT` | Kontak operator yang sah dengan skema `mailto:` atau HTTPS |
| `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY` | Pasangan P-256 yang tetap sama di seluruh proses dan deployment |
| `PUSH_SUBSCRIPTION_ENCRYPTION_KEY` | Hasil perintah kedua, dalam base64url |
| `WEB_PUSH_ENABLED` | `true` sesudah skema, kunci, dan kontak siap |
| `PUSH_WORKER_ENABLED` | `true` pada konfigurasi API dan proses worker untuk sinyal kesiapan yang konsisten |
| `PUSH_TEST_NOTIFICATIONS_ENABLED` | `true` selama uji yang diizinkan, `false` secara default |

Kontak `mailto:` dapat dipakai di lingkungan lokal. Konfigurasi browser berisi kunci publik dan fingerprint VAPID. Cadangkan pasangan VAPID dan kunci enkripsi di lokasi terpisah dengan akses terbatas. Putar pasangan VAPID dengan menghentikan worker, memperbarui rahasia di seluruh proses, lalu meminta anggota mengaktifkan perangkat kembali. Kiriman yang terkait dengan versi kunci lama perlu menunggu pendaftaran ulang perangkat. [Dokumentasi library web-push](https://github.com/web-push-libs/web-push)

Jika kunci enkripsi hilang, hentikan worker dan nonaktifkan Web Push. Pemilik akun dapat memakai daftar perangkat untuk mencabut langganan lama melalui API saat penyimpanan siap. Buat kunci pengganti, muat ulang konfigurasi, dan daftarkan ulang perangkat melalui persetujuan setiap anggota. Setiap perangkat yang dicabut memperoleh ID langganan baru saat mendaftar kembali.
