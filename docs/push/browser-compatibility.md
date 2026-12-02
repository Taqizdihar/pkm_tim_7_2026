# Dukungan browser dan perangkat

Aktivasi memerlukan origin aman, service worker aktif, dukungan Notification dan PushManager, izin pengguna, serta langganan yang diterima server. Pasang aplikasi dan buka melalui layar utama pada iOS atau iPadOS 16.4 dan versi yang lebih baru. Di macOS, WebKit mendukung Web Push pada Safari 16 dengan macOS 13 atau lebih baru. [Panduan Web Push Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)

Pada Chromium, tombol **Pasang sekarang** tampil bila browser menyerahkan prompt pemasangan. Profil menyediakan petunjuk lewat menu browser saat prompt itu belum tersedia. Dukungan instalasi, izin, dan tampilan notifikasi berbeda menurut browser serta pengaturan perangkat. [Petunjuk pemicu instalasi PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Trigger_install_prompt)

Profil menjelaskan saat izin ditolak, browser tidak mendukung, koneksi terputus, perangkat sudah terhubung, atau worker pengiriman sedang berhenti. Lonceng Beranda menjadi akses pengingat pada akun saat notifikasi perangkat tidak tersedia.

Playwright dapat memeriksa instalasi, pengaturan izin, dan pesan service worker dengan fixture. Bukti tersebut mencakup perilaku browser yang diuji. Verifikasi notifikasi saat layar terkunci, tampilan ikon pada layar utama, serta ketukan dari layar kunci memerlukan perangkat fisik dengan origin HTTPS yang dipilih operator.
