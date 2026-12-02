# PWA anggota

Dewi Sri dipasang dari origin yang sama dengan aplikasi anggota. Manifest memakai ID, scope, dan halaman awal `/`. Profil menyediakan petunjuk pemasangan dan menampilkan apakah jendela yang sedang dipakai berjalan sebagai aplikasi.

Vite membangun aplikasi React, lalu plugin lokal menjalankan esbuild untuk menyusun satu Service Worker dengan daftar aset publik yang diketahui pada saat build. `vite-plugin-pwa` 2.0.0 mencantumkan dukungan Vite 8. Proyek memakai integrasi lokal karena esbuild sudah tersedia dan kebijakan cache membutuhkan verifikasi isi aset serta daftar rute yang ketat. [Metadata paket vite-plugin-pwa](https://registry.npmjs.org/vite-plugin-pwa/2.0.0)

| Komponen | Tugas |
| --- | --- |
| `public/manifest.webmanifest` | Identitas aplikasi, mode standalone, dan ikon |
| `scripts/pwa-build.ts` | Membuat daftar aset dan membundel worker setelah Vite menyusun HTML |
| `src/pwa/service-worker.ts` | Cache publik, fallback navigasi, pembaruan, dan penanganan push |
| `src/features/pwa/PwaProvider.tsx` | Registrasi worker, status perangkat, pembaruan, dan dialog pemasangan |
| API anggota | Sesi, data budidaya, pengingat, dan izin perangkat |
| Worker push backend | Evaluasi kegiatan dan pengiriman saat aplikasi tertutup |

Worker browser aktif dari build produksi pada HTTPS atau origin localhost yang dipercaya browser. Aplikasi dapat dibuka dari browser biasa. Empat tujuan navigasi tetap tersedia di mode standalone. Insets perangkat diterapkan pada konten, navigasi, composer ponsel, dan dialog. Lihat [kebijakan cache](cache-policy.md) dan [instalasi](installation.md).
