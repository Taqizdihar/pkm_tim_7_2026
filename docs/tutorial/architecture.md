# Arsitektur panduan

Setelah mendaftar, anggota langsung tiba di Beranda dengan akun kosong. Undangan panduan muncul setelah data akun dan progres selesai dimuat. Anggota dapat memilih **Nanti** dan tetap memakai aplikasi, termasuk membuka Tutorial Budidaya sebelum memiliki Pet. **Panduan** di Beranda dan **Cara memakai Dewi Sri** di Profil membuka pilihan panduan awal, sembilan panduan fitur, dan petunjuk tertulis yang sama.

| Modul | Peran |
| --- | --- |
| `tutorialRegistry.ts` | Isi Indonesia, target, kondisi, dan aksi tiap langkah |
| `TutorialGuide.tsx` | Konfirmasi, sesi, langkah sebelumnya/berikutnya, keluar, dan selesai |
| `tutorialScene.ts` dan `MemberGarden.tsx` | Perintah bertipe yang memilih layar dan panel aplikasi |
| `TutorialOverlay.tsx` | Sorotan, gelembung, status, dan kontrol belajar |
| `useTutorialAnchor.ts` | Resolusi target, penantian terbatas, gulir, dan pengukuran |
| `useTutorialInput.ts` | Pembatasan input dan pengelolaan urutan fokus |
| `tutorialPersistence.ts` | Cache akun, antrean checkpoint, dan sinkronisasi |

Konfirmasi dibuka sebelum pemuatan modul overlay. Setelah anggota memilih mulai atau melanjutkan, pengontrol menentukan jalur yang sesuai dengan akun, memasang penjaga API, lalu memberikan adegan pertama kepada MemberGarden. Overlay mengukur target setelah layar atau panel siap. Jika target belum muncul, anggota melihat status dan dapat melanjutkan. Tiap transisi mengubah adegan dan checkpoint dalam satu perpindahan React. Penutupan menyingkirkan adegan, panel latihan, listener, dan pembatas input.

MemberGarden menyimpan layar, panel, filter jadwal, dan konteks normal di state yang terpisah dari adegan panduan. Kalender latihan memakai tanggal sementara, dan panel latihan dibangun dari komponen asli dengan isian sementara. Panduan dibuka dari Beranda atau Profil ketika dialog lain tertutup. Rute panduan tinggal di state React. Satu entri riwayat saat mulai membuat tombol Back dapat membuka konfirmasi keluar. Back tanpa sesi panduan mengikuti navigasi aplikasi. Saat keluar awal, layar asal dipulihkan bersama posisi gulir dan fokus pembuka jika masih tersedia.

- [Daftar bab dan ID stabil](chapter-registry.md)
- [Aksi yang diizinkan](safe-interactions.md)
- [Penyimpanan dan pemulihan progres](progress-persistence.md)
