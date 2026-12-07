# Phase 11F · Cuaca BMKG dan Virtual Farm Assistant

## Cuaca Tani

Backend memprioritaskan [API prakiraan BMKG](https://data.bmkg.go.id/prakiraan-cuaca/) saat lokasi memiliki kode desa atau kelurahan `adm4` terverifikasi. Adapter BIG menggunakan titik publik dari kandidat Open-Meteo dan memeriksa nama desa serta hierarkinya. Untuk GPS, satu poligon harus mencakup seluruh sel lokasi yang dibulatkan. Pemilih dan ID lokasi Open-Meteo tetap dipakai. Pengguna dengan hasil ambigu, wilayah yang belum terpetakan, atau penyedia yang gagal mendapat prakiraan Open-Meteo menggunakan koordinat tersimpan. Cache terakhir yang memenuhi batas usia menjadi cadangan jika kedua penyedia gagal.

Panel menyebutkan penyedia yang dipakai. Interval BMKG berlangsung tiga jam dengan cakupan hingga tiga tanggal lokal. Peluang hujan dan jadwal matahari tampil hanya jika penyedia mengirim nilainya. Integrasi Tanya Tani membawa sumber serta data prakiraan segar dari cache setelah anggota menyetujuinya untuk pertanyaan tersebut.

- `backend/src/modules/weather/` memuat adapter BMKG, pencocokan BIG, transport HTTP terbatas, serta cache dan alur cadangan.
- `src/features/weather/` dan `src/features/pets/agenda/AgendaWeather.tsx` merender kondisi, waktu, dan metrik dari penyedia aktif.
- `backend/src/integrations/ai/gemini.ts` menandai data cuaca sebagai prakiraan model dan menjelaskan metrik `null`.
- `backend/tests/bmkg-weather.test.ts` dan `tests/browser/weather-environment.spec.ts` menguji normalisasi, penyedia cadangan, batas permintaan, dan tampilan.

Lihat [arsitektur](weather/architecture.md), [sumber prakiraan](weather/provider-integration.md), [pencocokan lokasi](weather/location-management.md), [cache](weather/cache-and-rate-limits.md), dan [privasi](weather/privacy-and-permissions.md).

## Halaman publik

`src/components/WelcomeScreen.tsx` dan `src/styles/welcome.css` menempatkan logo serta judul di atas pemandangan kebun, dengan **Masuk** dan **Daftar** di bawahnya. Ayam Petelur V1.2, Kangkung V1.1, dan Selada V1.0 memakai `PetVisual` dan rig katalog yang sama. Adegan menjalankan gerak idle senyap. Pengurangan gerak dan paket yang gagal dimuat memakai ilustrasi diam. Pemuatan katalog anggota dimulai setelah sesi anggota diperiksa.

`App.tsx` dan `MemberAuthForm.tsx` memakai tautan dengan riwayat peramban untuk membuka `/login`, `/register`, dan halaman publik `/`. Permintaan tanpa sesi menuju layar anggota tetap melewati pemeriksaan masuk. Formulir memakai perilaku autentikasi yang sama.

## Penerapan Kroombox Panel

Atur environment proses Node.js 24 pada backend. Setelah build frontend dan backend, terbitkan kedua hasil build menggunakan konfigurasi deployment yang ada dan mulai ulang backend.

```dotenv
WEATHER_ENABLED=true
WEATHER_PROVIDER=bmkg
WEATHER_LOCATION_SEARCH_COUNTRY=ID
WEATHER_BMKG_CACHE_TTL_SECONDS=14400
```

Nilai TTL BMKG bersifat opsional dan default-nya 14.400 detik. `WEATHER_PROVIDER=open-meteo` dapat dipakai untuk kembali ke jalur koordinat saja. Node perlu akses HTTPS keluar ke `api.bmkg.go.id`, `geoservices.big.go.id`, `api.open-meteo.com`, dan `geocoding-api.open-meteo.com`. Konfigurasi ini memakai satu proses API. Gunakan anggaran bersama jika lebih dari satu proses atau aplikasi berbagi alamat IP keluar.

Lokasi terkonfirmasi tetap berada di `user_preferences.preferences_json` versi 1. Kolom `weatherLocation.adm4` opsional. Deployment ini tidak memerlukan migrasi SQL atau kunci BMKG.

## Pemeriksaan

Data uji cuaca dibentuk dari fixture agar pengujian dapat berjalan tanpa layanan publik. Sampel BMKG `31.71.03.1001` dan lookup poligon BIG juga diperiksa secara langsung. Sel GPS yang melintasi batas desa sengaja diteruskan ke prakiraan Open-Meteo. Lokasi lama memakai label dan koordinat yang tersimpan, sehingga beberapa kecocokan memerlukan pemilihan ulang lokasi.

| Pemeriksaan | Hasil |
| --- | --- |
| Frontend `npm run lint` dan `npm run build` | Lulus pada Node.js 24.11.1 |
| Frontend `npm test` dan `npm run test:artifacts` | 143 uji unit dan 3 uji artefak lulus |
| Backend `npm run typecheck` dan `npm run build` | Lulus |
| Backend `npm test` | 184 lulus, 12 uji integrasi opt-in dilewati pada eksekusi standar |
| Regresi cuaca backend setelah perbaikan cache | 28 lulus, termasuk masa segar pada cakupan parsial |
| Lokasi cuaca pada MySQL 8.0.30 terisolasi | 1 lulus pada Node.js 24.11.1 |
| Frontend `npm run test:browser` | 468 lulus pada eksekusi awal. Semua 15 kasus gagal lulus saat diulang. 31 uji opt-in dilewati. |

Tiga kasus awal membuka preview sebelum server siap. Rerun memeriksa kesiapan preview dan menjalankan kasus animasi tanpa beban dari pekerja paralel. Regresi label agenda Open-Meteo diperbaiki dan lulus pada build rilis bersama tampilan BMKG serta navigasi logo akun.

Playwright menyimpan tangkapan layar di `.artifacts/phase-11f/`. Berkas ini diabaikan Git.

| Tampilan | Berkas |
| --- | --- |
| Ponsel | `landing-390x844.png` |
| Tablet | `landing-768x1024.png` |
| Desktop | `landing-1440x900.png` |
| Masuk | `login-390x844.png` |
| Daftar | `register-390x844.png` |
| Cuaca BMKG | `weather-bmkg-390x844.png` |

Ukuran lain yang diuji adalah 320×568, 360×800, 430×932, 667×375, 1024×768, dan 1920×1080.
