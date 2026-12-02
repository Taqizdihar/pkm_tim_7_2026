# Cache dan batas permintaan

| Pengaturan server | Nilai awal |
| --- | --- |
| `WEATHER_ENABLED`, `WEATHER_PROVIDER` | `true`, `open-meteo` |
| `WEATHER_REQUEST_TIMEOUT_MS` | 8.000 ms |
| `WEATHER_CACHE_TTL_SECONDS`, `WEATHER_STALE_MAX_AGE_SECONDS` | 900 detik segar, maksimum 21.600 detik sejak pengambilan |
| `WEATHER_CACHE_MAX_ENTRIES` | 500 entri per cache |
| `WEATHER_MAX_REQUESTS_PER_MINUTE` | 30 akses yang dibatasi per anggota dan hingga 30 panggilan keluar per proses per menit |
| `WEATHER_FORECAST_DAYS` | 7 hari, batas konfigurasi 1–14 |
| `WEATHER_LOCATION_SEARCH_COUNTRY`, `WEATHER_LOCATION_SEARCH_LIMIT` | `ID`, 8 hasil |
| `WEATHER_ADVISORIES_ENABLED` | `true` |
| `WEATHER_ADVISORY_RAIN_PERCENT`, `WEATHER_ADVISORY_HEAT_C`, `WEATHER_ADVISORY_WIND_KMH` | 60%, 32°C, 35 km/jam |

Cache proses memakai kunci penyedia, koordinat yang sudah dibulatkan, dan periode prakiraan. Permintaan prakiraan serentak untuk kunci sama memakai satu panggilan keluar. Pembaruan manual dapat meminta penyedia setelah jeda minimum satu menit sejak pengambilan terakhir. Pembatas proses memperkirakan biaya prakiraan tiga unit per panggilan dengan plafon 4.500 unit dalam satu jam terakhir dan 9.000 unit dalam 24 jam terakhir. Terapkan anggaran kolektif bila menjalankan beberapa replika. Lokasi terverifikasi dari pencarian dapat dipakai kembali selama sepuluh menit.

Saat permintaan gagal, provider memasuki jeda singkat atau mengikuti `Retry-After` yang valid. Prakiraan yang masih dalam usia maksimum ditampilkan sebagai data terakhir. Setelah batas itu respons menjadi `unavailable`. Saran sensitif waktu, konteks AI, dan efek cuaca di langit memerlukan prakiraan segar. Cuaca dapat dinonaktifkan melalui konfigurasi server. Server dapat dimulai tanpa akses Open-Meteo.

Peramban memeriksa waktu kedaluwarsa saat aplikasi digunakan dan menahan penyegaran otomatis selama dokumen tersembunyi. Ia meminta prakiraan setelah lokasi disimpan, saat cache kedaluwarsa, atau saat anggota memilih perbarui. Pengulangan dibatasi saat koneksi bermasalah. Pencatatan kegiatan memakai jalur pembaruan tersendiri.
