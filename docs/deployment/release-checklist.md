# Checklist rilis

- [ ] Konfirmasi domain HTTPS, server frontend, jalur API, sumber header proxy, akses Node 24 LTS dan MySQL yang didukung.
- [ ] Konfirmasi akun DDL terpisah, akun runtime dengan hak minimum, pengaturan UTC, kebijakan TLS database, volume upload persisten, dan prosedur pemulihan host.
- [ ] Jalankan paket SQL untuk database kosong atau verifikasi database terisi. Simpan hasil verifikasi. Buat admin melalui CLI. Buat anggota pertama melalui CMS dan periksa perubahan kata sandi wajib.
- [ ] Pilih mode Web Push inti atau worker. Untuk worker, siapkan supervisi yang mendukung proses panjang, HTTPS keluar, kunci stabil, dan perangkat uji nyata.
- [ ] Pemilik proyek menyetujui penyedia AI, akun/tingkat layanan serta praktik penyimpanan penyedia, jenis data yang diizinkan, periode retensi foto/riwayat, akses operator, penghapusan dan pemberitahuan anggota sebelum onboarding. Penyaringan pola tidak mengenali semua informasi pribadi. Foto dapat memuat orang, dokumen, atau lingkungan pribadi. [Perilaku payload dan penyimpanan](../../backend/README.md#persistence-retries-and-privacy)
- [ ] Tinjau batas sumber KWT dan penyuluh. Jika data atau ketentuan penyedia belum disetujui, gunakan `AI_EXTERNAL_MODE=off` pada uji awal. Selesaikan uji Aiones dan Gemini menggunakan materi demonstrasi yang disetujui.
- [ ] Tinjau dan terbitkan Standar Perawatan yang disetujui di CMS apabila rekomendasi jadwal akan dipakai.
- [ ] Arsipkan artefak, hasil CI, hasil tes, serta catatan rollback. Jalankan [uji host](hosted-smoke-test.md) pada domain dan perangkat yang ditetapkan sebelum mengundang anggota.
