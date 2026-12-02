# UI Phase 9E

Cuaca Tani memakai panel bawah pada ponsel dan dialog terpusat saat ruang cukup. Suhu model dan kondisi menjadi fokus pertama. Kelembapan, angin, hujan, serta waktu terbit dan terbenam menggunakan unit masing-masing. Prakiraan per jam memakai strip yang dapat digulir, termasuk dengan keyboard. Prakiraan harian memakai baris agar suhu dan peluang hujan dapat dipindai dengan cepat.

Beranda merangkum cuaca di Panduan & catatan. Profil mengelompokkan pengaturan lokasi, tampilan langit, dan zona waktu perawatan. Pemilih lokasi memberi waktu untuk membedakan wilayah dengan nama serupa dan meninjau hasil GPS. Agenda hanya menampilkan ringkasan untuk tanggal yang tercakup. Tanya Tani menampilkan opsi berbagi selama ada prakiraan segar.

Energy 2, Rhythm 2, Motion 1 mengikuti sistem Dewi Sri. Hijau daun menandai tindakan, permukaan gading menjaga teks terbaca di siang maupun malam, dan tipografi aplikasi menjaga keakraban dengan alur utama. Spasi membedakan prakiraan per jam, detail, dan daftar harian. Ikon garis selalu didampingi istilah cuaca. Efek langit memberi petunjuk cuaca melalui lapisan terbatas.

## Bukti peninjauan

Screenshot Playwright tersimpan di `.artifacts/phase-9e/` pada folder `location`, `weather-ui`, `dynamic-sky`, `advisory`, `schedule`, `ai-context`, `responsive`, dan `privacy`. Prakiraan dan akun pada screenshot berasal dari fixture sintetis. Smoke test adapter di `provider/smoke.json` hanya menyimpan ringkasan hasil panggilan live tanpa koordinat. Detail cara membaca efek dan batasannya ada di [integrasi langit](../weather/dynamic-sky-integration.md).

### Pemeriksaan

| Lingkup | Bukti |
| --- | --- |
| Frontend dan backend | Lint dan build frontend, typecheck dan build backend, 122 pengujian unit frontend, serta 103 pengujian backend saat seluruh fixture MySQL diaktifkan |
| Penyedia live | Prakiraan, pencarian, dan verifikasi ID mengembalikan HTTP 200. Adapter menghasilkan 168 jam, tujuh tanggal lokal dan delapan kandidat pencarian. |
| Skenario browser | 33 pengujian Phase 9E dan 129 regresi lulus sesudah uji ulang yang relevan. Phase 9B, 9C, dan 9D mencakup skema MySQL kanonis terisolasi. |
| Tampilan dan akses | 320×568, 341×760, 360×800, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1440×900, dan 1920×1080. Uji memakai ukuran teks normal dan besar serta Enter dan Escape. |
| Kontras sampel | Teks sekunder prakiraan pada warna malam paling gelap 5,28:1. Label tombol utama pada hijau daun 6,71:1. |
| Regresi | Cue dan reaksi Pet, agenda dan kotak masuk, sesi dan akses anggota, serta konsultasi teks dan foto memakai fixture. Perubahan cuaca diuji pada sebelas SVG produksi. |

Uji peramban menjalankan Edge pada Windows dengan ukuran viewport yang ditetapkan. Hasil izin geolokasi berasal dari mock. Android, iOS, dan panggilan Gemini live belum diverifikasi untuk Phase 9E.
