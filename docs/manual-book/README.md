# Manual Book Virtual Farm Dewi Sri

Materi Phase 12A untuk anggota KWT Dewi Sri dan pengelola yang berwenang. Setiap PNG memuat satu tutorial dalam bahasa Indonesia. Masukkan PNG pada area isi presentasi Canva. Identitas, logo, dan nomor halaman memakai lapisan presentasi tersendiri.

[Rancangan dan urutan halaman](content-outline.md) · [Manifest](slide-manifest.json) · [Tangkapan layar](screenshots) · [PNG individual](generated) · [Pratinjau per bagian](contact-sheets) · [Laporan audit](quality-report.md)

## Ukuran dan penempatan

Canva memakai 1920 × 1080 piksel. PDF referensi berukuran 1440 × 810 point. Keduanya memiliki rasio 16:9. Setiap PNG berukuran 1760 × 800 piksel, ditempatkan pada `x=80, y=178` dengan ukuran yang sama. Nomor halaman tutorial mengikuti urutan fisik 06–38 dari total 40 halaman. Halaman pengantar, daftar isi, penutup, dan kuesioner mempertahankan tampilan dan teks asal. Nomor cetak lama pada halaman yang dilindungi ikut dipertahankan.

## Mengulangi pengambilan dan komposisi

1. Mulai MySQL uji pada `127.0.0.1:3319`. Buat skema kosong `dewi_sri_phase12a_manual`. Gunakan [paket skema dan data awal](../database/production/README.md) dan [data katalog tambahan](../database/11g_additional_pet_species.sql) pada skema uji itu. Skrip tangkapan layar mengisi akun dan rekaman budidaya fiktif.
2. Jalankan `npm --prefix backend run build`, lalu `npm --prefix backend run dev` dengan konfigurasi lokal untuk skema tersebut. Jalankan frontend dengan `npm run dev` dari akar repositori. Gunakan `FRONTEND_ORIGIN=http://localhost:3000`, `AI_PRIMARY_PROVIDER=local`, `AI_EXTERNAL_MODE=off`, dan `WEATHER_ENABLED=false`. Gunakan direktori lokal untuk media sementara. Gunakan browser Microsoft Edge atau atur `PLAYWRIGHT_CHANNEL` sesuai instalasi Playwright.
3. Dari akar repositori, jalankan `node docs/manual-book/capture.mjs`. `MANUAL_CAPTURE_SECTIONS` menerima daftar bagian dipisahkan koma untuk mengambil ulang bagian tertentu. Indeks hasil merekam lokasi layar dan posisi anotasi. Data percobaan dan laporan kegagalan sementara berada di `.artifacts/phase12a/`.
4. Gunakan Python dengan Pillow. Jalankan `python docs/manual-book/compose.py --examples` untuk empat contoh gaya, lalu `python docs/manual-book/compose.py --contact` untuk PNG individual, manifest, dan delapan lembar pratinjau.
5. Jalankan `python docs/manual-book/verify.py` untuk validasi berkas. Tambahkan `--ocr` dengan `rapidocr-onnxruntime` terpasang untuk memeriksa istilah usang pada setiap PNG. Gunakan `preview.py` dengan PDF referensi dan PyMuPDF untuk membuat PDF peninjauan lokal.

Semua tangkapan layar berasal dari antarmuka aplikasi yang berjalan lokal. Data cuaca contoh dipasok melalui respons pengujian lokal. Tanya Tani memakai Panduan lokal selama pengambilan gambar. Foto contoh berasal dari ilustrasi aset proyek. Kamera ponsel, izin notifikasi perangkat, dan penyedia AI eksternal tetap memerlukan uji perangkat atau layanan terkait.
