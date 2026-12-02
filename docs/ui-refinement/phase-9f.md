# Phase 9F. Panduan interaktif

Phase 9F menambah akses **Panduan** di Beranda dan **Cara memakai Dewi Sri** di Profil, undangan yang bisa ditutup, serta panduan awal dan sembilan bab. Gelembung warna gading dan sorotan membulat mengikuti kontrol yang benar-benar tersedia di halaman. Dialog yang sudah dipakai anggota, termasuk panel bawah untuk Tambah Pet dan kalender, tetap menjadi bagian dari latihan.

Energi 1/5, ritme 2/5, gerak 1/5. Sorotan memberi satu fokus per langkah, dengan hijau daun untuk tindakan utama, jarak yang konsisten antara teks dan kontrol, serta gerak singkat ketika pengguna berpindah adegan. Ruang gulir dipertahankan saat layar pendek atau anggota memakai tulisan besar. Pengaturan pengurangan gerak mengikuti perangkat.

Kemajuan disimpan pada akun melalui `preferences_json.guidedTutorial`. Bab dapat dilanjutkan, dimulai ulang, dan diulang materi yang sudah selesai. Saat koneksi terputus, anggota masih dapat belajar. Penyimpanan dapat dicoba ulang selama sesi tetap aktif. Lihat [arsitektur](../tutorial/architecture.md), [keamanan](../tutorial/safe-interactions.md), dan [penyimpanan](../tutorial/progress-persistence.md).

Tangkapan layar dan keluaran pengujian ada di `.artifacts/phase-9f/`. Berkas ini dihasilkan dari aplikasi dengan akun sintetis dan disimpan lokal. Uji viewport Playwright mencakup ukuran ponsel, lanskap, tablet, dan desktop. Lihat [aksesibilitas](../tutorial/accessibility.md) untuk cakupan dan batas verifikasi.

Jalankan `npm run test:browser -- phase-9f` untuk tes fitur. Gunakan `PHASE9F_BROWSER=firefox` atau `PHASE9F_BROWSER=webkit` untuk memilih mesin lain setelah memasang browser Playwright. `PHASE9F_PREVIEW_URL` dapat menunjuk ke preview build lokal yang sudah berjalan. Uji browser MySQL memakai fixture pengembangan terpisah karena ia juga menguji modul API secara langsung. Lihat [petunjuk fixture MySQL](../database/09f-tutorial-progress.md).
