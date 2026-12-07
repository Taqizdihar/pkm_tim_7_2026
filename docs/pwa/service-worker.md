# Service Worker

Build menghasilkan satu `/service-worker.js` klasik pada scope `/`. HTML build memberikan ID rilis untuk URL registrasi `/service-worker.js?v=<rilis>`. Pendaftaran dilakukan oleh entry anggota hanya saat build produksi berjalan pada secure context. Middleware Vite menyediakan API proxy untuk preview.

Fase install menyimpan HTML publik, manifest, dan halaman sambungan yang dibundel ke dalam worker. Dependensi entry dan ikon diunduh lalu diperiksa jenis konten serta SHA-256 dari build. HTML menunjuk ke salinan manifest `.json` yang memakai identitas dan ikon yang sama. Fase activate merapikan cache Dewi Sri dan mengambil alih halaman di scope. Worker yang menunggu menerima pesan aktivasi hanya dari jendela rute anggota pada origin yang sama.

Fetch hanya menangani rute navigasi anggota dan URL statis pada allowlist. Rute admin dan API menggunakan jaringan. Worker tidak menyimpan respons HTML navigasi. Lihat [cache](cache-policy.md).

Peristiwa push menerima payload kecil bertipe sesuai versi. Worker memilih kalimat Indonesia yang umum, ikon, badge, dan tag lokal. ID pengingat yang valid hanya menjadi parameter untuk proses autentikasi saat membuka Dewi Sri. Pesan yang rusak menghasilkan pengingat umum. Worker tidak meminta data anggota untuk mengisi notifikasi. Klik menutup notifikasi, mencari jendela anggota yang sesuai, atau membuka rute anggota pada origin yang sama.

### Reset pada origin uji

Di DevTools, buka **Application → Service Workers** pada origin uji, pilih registrasi `/service-worker.js`, lalu **Unregister**. Dari **Cache Storage**, hapus cache berawalan `dewi-sri-shell-v1-` atau `dewi-sri-assets-v1-` pada origin uji. Tutup semua tab uji di origin tersebut, lalu buka kembali. Registrasi, cookies, dan cache aplikasi lain dikelola terpisah.
