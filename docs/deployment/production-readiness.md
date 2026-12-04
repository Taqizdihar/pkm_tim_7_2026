# Kesiapan produksi Dewi Sri

Satu origin HTTPS menyajikan frontend statis React dan meneruskan `/api` ke Express. API dan worker opsional memakai MySQL, direktori media persisten, dan basis pengetahuan bundel. Aiones, Gemini, Open-Meteo, dan layanan push merupakan dependensi eksternal yang diperiksa sesuai fitur yang diaktifkan.

| Kebutuhan MVP | Alur aplikasi |
| --- | --- |
| Pengalaman tani bergerak di ponsel | Beranda dan Pet Saya memakai Layered 2D untuk 11 jenis. CMS menyediakan pratinjau paket aktif dan versi historis |
| Pembelajaran budidaya | Tutorial Budidaya menyediakan 42 adegan untuk tujuh tanaman, ditambah panduan tertulis untuk ikan dan ayam. Panduan interaktif memperkenalkan tutorial dalam sesi latihan terpisah |
| Konsultasi dengan pengetahuan yang disiapkan | Tanya Tani memprioritaskan Aiones, lalu memakai indeks lokal dengan Gemini, Gemini mandiri atau panduan lokal sesuai hasil dan konfigurasi |
| Backend fungsional | Express melayani katalog dan CMS, autentikasi anggota, perawatan, agenda, kemajuan belajar, riwayat konsultasi, dan media. MySQL menyimpan data berakun |

- Gunakan Node.js 24 LTS dan kedua lockfile. [Jadwal rilis Node.js](https://nodejs.org/en/about/previous-releases)
- Gunakan paket SQL produksi hanya untuk basis data baru. Database terisi memerlukan pemeriksaan kontrak dan cadangan sebelum perubahan. [Instalasi MySQL](../database/production/README.md)
- Konfigurasikan origin, proxy tepercaya, koneksi MySQL, media, AI, cuaca, dan pilihan Web Push. [Konfigurasi produksi](production-environment.md)
- Bangun, uji, dan catat cara menyalakan serta memulihkan layanan. [Runbook](deployment-runbook.md) · [Cadangan dan rollback](backup-and-rollback.md)
- Tinjau keputusan onboarding dan jalankan pemeriksaan pada host yang nanti dipilih. [Checklist rilis](release-checklist.md) · [Uji host](hosted-smoke-test.md)

Phase 11C.2 memverifikasi artefak dan kontrak secara lokal. Kesiapan pada domain, perangkat, dan layanan eksternal yang dipilih diperiksa pada Phase 11D. [Hasil verifikasi Phase 11C.2](../phase-11c2-final-mvp-readiness.md)
