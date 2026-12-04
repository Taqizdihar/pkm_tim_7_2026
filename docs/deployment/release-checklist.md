# Checklist rilis

- [ ] Konfirmasi domain HTTPS, server frontend, jalur API, sumber header proxy, akses Node 24 LTS dan MySQL yang didukung.
- [ ] Konfirmasi akun DDL terpisah, akun runtime dengan hak minimum, pengaturan UTC, kebijakan TLS database, volume upload persisten, dan prosedur pemulihan host.
- [ ] Jalankan paket SQL untuk database baru yang kosong atau verifikasi database yang sudah terisi. Untuk rilis ulang 11D.1, gunakan skema yang sudah terpasang. Periksa login admin, daftar mandiri di `/register`, dan anggota buatan CMS dengan kewajiban ganti kata sandi.
- [ ] Pilih mode Web Push inti atau worker. Untuk worker, siapkan supervisi yang mendukung proses panjang, HTTPS keluar, kunci stabil, dan perangkat uji nyata.
- [ ] Pemilik proyek menyetujui penyedia AI, akun/tingkat layanan serta praktik penyimpanan penyedia, jenis data yang diizinkan, periode retensi foto/riwayat, akses operator, penghapusan dan pemberitahuan anggota sebelum onboarding. Penyaringan pola tidak mengenali semua informasi pribadi. Foto dapat memuat orang, dokumen, atau lingkungan pribadi. [Perilaku payload dan penyimpanan](../../backend/README.md#persistence-retries-and-privacy)
- [ ] Tinjau batas sumber KWT dan penyuluh. Jika data atau ketentuan penyedia belum disetujui, gunakan `AI_EXTERNAL_MODE=off` pada uji awal. Selesaikan uji Aiones dan Gemini menggunakan materi demonstrasi yang disetujui.
- [ ] Tinjau dan terbitkan Standar Perawatan yang disetujui di CMS apabila rekomendasi jadwal akan dipakai.
- [ ] Arsipkan artefak, hasil CI, hasil tes, serta catatan rollback. Jalankan [uji host](hosted-smoke-test.md) pada domain dan perangkat yang ditetapkan sebelum mengundang anggota.
