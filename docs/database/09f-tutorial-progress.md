# Penyimpanan panduan Phase 9F

Phase 9F memakai kolom JSON `user_preferences.preferences_json` yang sudah tersedia. Basis data dengan skema anggota yang aktif dapat menerima versi ini tanpa DDL, seed, atau perubahan ERD. Akun yang belum pernah mengikuti panduan mendapat keadaan awal dari API saat dibaca dan menulis preferensi saat menyimpan progres pertama.

Satu jalur JSON, `$.guidedTutorial`, memuat `schemaVersion`, `contentVersion`, `invitationDismissed`, `intro`, dan `chapters`. Progres tiap panduan memuat status, ID langkah semantik, ID sesi belajar, nomor checkpoint, waktu pembaruan, serta waktu dan versi terakhir saat selesai. API tidak menyimpan pilihan Pet, data kegiatan, lokasi, draf, atau koordinat sorotan di jalur ini.

PATCH memakai transaksi anggota dan mengunci baris preferensi. `JSON_SET` memperbarui jalur panduan sambil mempertahankan kunci JSON lain. Simpan preferensi biasa melalui alur anggota yang sudah ada agar perubahan pada akun yang sama tetap terurut. Progres terakhir dapat diperiksa dari [API progres](../tutorial/progress-persistence.md).

Uji HTTP pada skema sintetis MySQL 8.0.30 mencakup penulisan bersamaan untuk panduan dan mode langit, isolasi anggota, dan pembandingan baris Pet, perawatan, jadwal, kegiatan, pengingat, poin, serta konsultasi sebelum dan sesudah penulisan progres. Uji tersebut menggunakan variabel `PHASE9F_TEST_SCHEMA` yang harus menunjuk skema terpisah dengan awalan `dewi_sri_phase9f_`.

Untuk uji browser dengan database yang sama, isi `PHASE9F_BROWSER_SCHEMA` dengan nama skema sintetis dan jalankan `backend/node_modules/.bin/tsx backend/tests/phase9f-browser-fixture.ts` dari akar proyek. Isi `PHASE9F_BROWSER_SUFFIX` di terminal pengujian dengan nilai yang dicetak fixture, kemudian jalankan `npm run test:browser -- tests/browser/tutorial-mysql.spec.ts`. Fixture menyediakan dua anggota uji dan prakiraan lokal pada port 3113. Hentikan fixture setelah pengujian.
