# Cadangan dan rollback

Simpan satu set cadangan pada titik waktu yang sama terdiri dari data MySQL, seluruh `UPLOAD_DIR`, dan versi aplikasi. Gunakan snapshot konsisten atau jendela pemeliharaan yang menghentikan penulisan API serta worker saat database dan media disalin. Simpan konfigurasi sensitif dan kunci Web Push terpisah dengan kontrol akses dan enkripsi. Cadangan memuat data anggota. Jangan masukkan ke Git atau direktori publik.

| Penyimpanan | Isi dan akses |
| --- | --- |
| `UPLOAD_DIR` | Gambar katalog WebP. API memeriksa baris media publik sebelum menyajikannya |
| `UPLOAD_DIR/private` | Foto konsultasi dan avatar anggota. API memeriksa sesi, tujuan penggunaan dan kepemilikan |
| Proyek CDN Kroombox | Foto konsultasi dan avatar yang dienkripsi jika CDN dikonfigurasi |
| MySQL | Referensi dan kunci foto CDN, sesi, akun, riwayat, jadwal, preferensi, dan aktivitas |
| `backend/dist/knowledge` | TXT dan manifest rilis. Deploy kembali dengan versi backend yang cocok |

Buat direktori sebelum menyalakan layanan. Jalankan API dengan pengguna layanan terbatas yang memiliki izin baca/tulis pada upload. Sebagai contoh Linux, batasi direktori privat ke mode `0700` untuk satu pengguna layanan atau `0750` dengan grup yang dipercaya. Jangan beri izin tulis ke direktori rilis. Pasang ulang volume yang sama saat redeploy. Uji bahwa media baru tetap bisa diakses setelah API restart dan media akun lain tetap ditolak.

Untuk foto CDN, simpan cadangan objek terenkripsi dan database dari waktu yang sama. Backend yang dipakai saat pemulihan perlu mendukung penyimpanan CDN dan memiliki akses ke proyek yang menyimpan objek.

## Pulihkan atau mundurkan rilis

1. Simpan log dan identitas rilis tanpa mengekspor payload, foto, atau rahasia. Hentikan worker apabila pengiriman bermasalah. In-app reminder tetap dapat digunakan bila API dan MySQL siap.
2. Jika kontrak database kompatibel dengan rilis sebelumnya, arahkan kembali frontend dan backend secara berpasangan ke artefak yang tervalidasi. Pertahankan aset hashed rilis sebelumnya dan biarkan service worker mengambil versi yang sesuai.
3. Bila pemulihan data diperlukan, hentikan penulisan. Pulihkan database dan volume media dari set yang cocok ke lingkungan terisolasi, verifikasi hubungan media serta schema, lalu alihkan sesuai prosedur hosting.
4. Pastikan konfigurasi rahasia, kunci enkripsi, jam UTC, izin direktori dan origin cocok. Jalankan ulang pemeriksaan kesehatan, login, akses media dan uji singkat sebelum membuka akses kembali. [Uji host](hosted-smoke-test.md)

Pulihkan kredensial dan VAPID hanya dari penyimpanan rahasia yang sah. Jika kunci enkripsi langganan hilang, siapkan penonaktifan langganan yang tidak dapat dipulihkan dan minta anggota mengaktifkan kembali perangkat melalui alur yang tersedia.
