# Service Worker

Build menghasilkan satu `/service-worker.js` klasik pada scope `/`. Pendaftaran dilakukan oleh entry anggota dan hanya saat build produksi berjalan pada secure context. Middleware Vite tetap menyediakan API proxy untuk preview.

Fase install memuat HTML publik, dependensi entry, ikon, manifest, dan halaman sambungan. File harus memenuhi jenis konten serta SHA-256 dari build. Fase activate merapikan cache Dewi Sri dan mengambil alih halaman di scope. Worker yang menunggu menerima pesan aktivasi hanya dari jendela rute anggota pada origin yang sama.

Fetch hanya menangani rute navigasi anggota dan URL statis pada allowlist. Rute admin dan API menggunakan jaringan. Worker tidak menyimpan respons HTML navigasi. Lihat [cache](cache-policy.md).

Peristiwa push menerima payload kecil bertipe sesuai versi. Worker memilih kalimat Indonesia yang umum, ikon, badge, dan tag lokal. ID pengingat yang valid hanya menjadi parameter untuk proses autentikasi saat membuka Dewi Sri. Pesan yang rusak menghasilkan pengingat umum. Worker tidak meminta data anggota untuk mengisi notifikasi. Klik menutup notifikasi, mencari jendela anggota yang sesuai, atau membuka rute anggota pada origin yang sama.

### Reset pada origin uji

Di DevTools, buka **Application → Service Workers** pada origin uji, pilih registrasi `/service-worker.js`, lalu **Unregister**. Dari **Cache Storage**, hapus cache berawalan `dewi-sri-shell-v1-` atau `dewi-sri-assets-v1-` pada origin uji. Tutup semua tab uji di origin tersebut, lalu buka kembali. Registrasi, cookies, dan cache aplikasi lain dikelola terpisah.
