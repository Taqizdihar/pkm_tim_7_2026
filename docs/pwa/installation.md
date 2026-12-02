# Pemasangan Dewi Sri

Buka **Profil → Pasang Dewi Sri**. Ketika browser menawarkan pemasangan dari halaman, pilih **Pasang sekarang** pada dialog. Dewi Sri meneruskan pilihan itu ke prompt browser. Anda juga dapat membuka menu browser jika pilihan pemasangan tersedia. Aplikasi tidak membuka prompt saat masuk.

Pada iPhone atau iPad, buka Dewi Sri di Safari. Buka **Bagikan** dari bilah browser atau menu halaman, pilih **Tambah ke Layar Utama**, aktifkan **Buka sebagai App Web** jika pilihan itu tersedia, lalu ketuk **Tambah**. Buka Dewi Sri dari ikon layar utama. Web Push pada iOS dan iPadOS yang mendukungnya memakai aplikasi layar utama. [Apple iPhone](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27) · [Apple iPad](https://support.apple.com/en-gb/guide/ipad/ipad8f1f7a29/ipados) · [Apple Web Push](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)

Chrome desktop dan Android juga menawarkan pemasangan dari menu browser. Pilihan tepatnya mengikuti platform dan browser. Sebuah tab biasa hanya memberi informasi tentang mode saat ini. Browser dapat mengelola pemasangan di luar Dewi Sri. [Google Chrome](https://support.google.com/chrome/answer/9658361)

### Developer lokal

1. `npm run dev` memakai Vite HMR di port 3000, tanpa registrasi worker baru.
2. `npm run build` menghasilkan `dist/manifest.webmanifest` dan `dist/service-worker.js`.
3. `npm run preview:pwa` membuka build di [localhost:3010](http://localhost:3010). Untuk login dengan backend lokal, jalankan API port 3001 dengan `FRONTEND_ORIGIN=http://localhost:3010` pada proses uji itu. Preview meneruskan `/api` ke port 3001.
4. Untuk menguji ponsel, pakai HTTPS staging yang dipercaya sistem dan akun uji terpisah. HTTP alamat LAN biasa dapat menonaktifkan Service Worker dan Push API.

Ikon berasal dari [favicon Dewi Sri](../../public/favicon.svg). Untuk membuat ulang PNG, pasang dependensi backend yang memuat Sharp, lalu jalankan `node scripts/generate-pwa-icons.mjs` dari akar proyek.

Pengujian browser dapat memicu peristiwa pemasangan tiruan untuk memeriksa keputusan accepted dan dismissed. Verifikasi ikon dan mode standalone pada perangkat fisik memakai kontrol sistem operasi yang sebenarnya.
