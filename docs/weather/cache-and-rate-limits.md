# Cache dan batas permintaan

| Pengaturan server | Nilai awal |
| --- | --- |
| `WEATHER_ENABLED`, `WEATHER_PROVIDER` | `true`, `bmkg` |
| `WEATHER_REQUEST_TIMEOUT_MS` | 8.000 ms |
| `WEATHER_CACHE_TTL_SECONDS`, `WEATHER_STALE_MAX_AGE_SECONDS` | 900 detik segar, maksimum 21.600 detik sejak pengambilan |
| `WEATHER_BMKG_CACHE_TTL_SECONDS` | 14.400 detik, dapat diatur antara 10.800 dan 21.600 |
| `WEATHER_CACHE_MAX_ENTRIES` | 500 entri per cache |
| `WEATHER_MAX_REQUESTS_PER_MINUTE` | 30 akses per anggota dan 30 panggilan Open-Meteo per proses per menit |
| `WEATHER_FORECAST_DAYS` | 7 hari, batas konfigurasi 1–14 |
| `WEATHER_LOCATION_SEARCH_COUNTRY`, `WEATHER_LOCATION_SEARCH_LIMIT` | `ID`, 8 hasil |
| `WEATHER_ADVISORIES_ENABLED` | `true` |
| `WEATHER_ADVISORY_RAIN_PERCENT`, `WEATHER_ADVISORY_HEAT_C`, `WEATHER_ADVISORY_WIND_KMH` | 60%, 32°C, 35 km/jam |

BMKG memakai kunci `adm4` dan plafon 45 panggilan per menit per proses, di bawah batas resmi 60 per IP. Masa segar BMKG berakhir pada TTL atau akhir interval prakiraan terakhir, mana yang lebih dulu. Open-Meteo memakai koordinat bulat serta jumlah hari dan mempertahankan anggaran 4.500 unit per jam serta 9.000 per hari. Permintaan bersamaan untuk kunci sama memakai satu panggilan. Perbarui manual mempertahankan cache segar BMKG dan jeda minimum satu menit Open-Meteo. Terapkan anggaran bersama bila beberapa proses atau layanan berbagi IP keluar. Gunakan satu proses API pada konfigurasi Kroombox ini.

Pencocokan koordinat BIG punya anggaran 30 panggilan per menit dengan timeout maksimum tiga detik. Cache proses menyimpan kecocokan selama tujuh hari dan hasil tanpa kecocokan selama satu jam. Pencarian nama dan konfirmasi desa BIG memiliki anggaran terpisah 15 operasi per menit. Pencarian umum meminta hingga tiga tingkat wilayah. Hasil nama, konfirmasi desa, dan hasil GeoNames disimpan selama sepuluh menit. Kode yang ditolak BMKG dengan HTTP 400 atau 404 ditunda satu jam per kode.

Penyedia yang gagal memasuki jeda 30 detik atau 60 detik untuk 429, atau mengikuti `Retry-After` yang valid. Gangguan BMKG tidak menutup akses Open-Meteo. Jika kedua jalur gagal, cache terbaru yang memenuhi batas usia ditampilkan sebagai data terakhir tersedia. Batas usia paling sedikit sama dengan TTL penyedia. Setelah batas itu respons menjadi `unavailable`. Saran sensitif waktu, konteks AI, dan efek cuaca di langit memerlukan prakiraan segar. `WEATHER_ENABLED=false` menonaktifkan layanan. `WEATHER_PROVIDER=open-meteo` menyediakan mode koordinat saja.

Peramban memeriksa waktu kedaluwarsa saat aplikasi digunakan dan menahan penyegaran otomatis selama dokumen tersembunyi. Ia meminta prakiraan setelah lokasi disimpan, saat cache kedaluwarsa, atau saat anggota memilih perbarui. Pengulangan dibatasi saat koneksi bermasalah. Pencatatan kegiatan memakai jalur pembaruan tersendiri.
