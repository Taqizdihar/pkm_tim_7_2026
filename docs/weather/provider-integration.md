# Integrasi Open-Meteo

Forecast memakai `https://api.open-meteo.com/v1/forecast`. Pencarian memakai `https://geocoding-api.open-meteo.com/v1/search` dengan `language=id`, negara bawaan `ID`, dan maksimum delapan hasil. Pemilihan manual memverifikasi ID melalui cache hasil yang singkat atau lookup `/v1/get` sebelum menyimpan. Host dan rute provider ditentukan di adapter. [Forecast API](https://open-meteo.com/en/docs) · [Geocoding API](https://open-meteo.com/en/docs/geocoding-api)

Adapter meminta kondisi saat ini, prakiraan per jam, serta prakiraan harian dengan `timezone=auto`, `forecast_days=7`, `timeformat=unixtime`, `temperature_unit=celsius`, `wind_speed_unit=kmh`, dan `precipitation_unit=mm` secara bawaan. Respons diverifikasi terhadap unit, zona, dan rentang waktu yang didukung. Metrik yang hilang tetap `null`. Tanggal harian berupa tanggal kalender kebun dan stempel waktu yang lain berupa ISO UTC. Dasbor mencantumkan perkiraan model dan waktu pemutakhiran.

Gangguan dan batas waktu prakiraan maupun geocoding memakai jeda per endpoint. Kuota bersama menangguhkan permintaan sesuai `Retry-After`. Ketika prakiraan lama masih berlaku sebagai cadangan untuk koordinat yang sama, panel menampilkan waktu pengambilan aslinya dan menandainya sebagai data terakhir tersedia. Pilihan **Coba lagi** tersedia setelah jeda. Pengujian backend memakai respons provider tiruan. Pengujian browser mencakup gangguan pencarian, percobaan ulang dengan nama yang sama, dan pemilihan manual setelah lokasi perangkat gagal.

| Bagian | Nilai terpilih yang dinormalisasi |
| --- | --- |
| Metadata | Penyedia, atribusi, label dan zona lokasi, waktu pengambilan dan validitas, batas segar dan kedaluwarsa |
| Sekarang | Suhu, suhu terasa, kelembapan, presipitasi beserta intervalnya, awan, angin, kode WMO, siang/malam |
| Per jam | Waktu valid, suhu, kelembapan, peluang hujan, presipitasi, awan, angin, kode WMO |
| Harian | Tanggal lokal, kondisi WMO, suhu min/maks, peluang hujan maksimum, jumlah presipitasi, angin maksimum, terbit dan terbenam |

| Kode WMO | Kondisi internal |
| --- | --- |
| 0 | `clear` |
| 1–2 | `partly-cloudy` |
| 3 | `overcast` |
| 45, 48 | `fog` |
| 51, 53, 55 | `drizzle` |
| 56, 57 | `freezing-drizzle` |
| 61, 63, 65 | `rain` |
| 66, 67 | `freezing-rain` |
| 71, 73, 75, 77 | `snow` |
| 80, 81, 82 | `rain-showers` |
| 85, 86 | `snow-showers` |
| 95, 96, 97, 99 | `thunderstorm` |
| Hilang atau di luar daftar | `unknown` |

Ketentuan yang ditinjau pada 2 Desember 2026 mengizinkan API bebas kunci untuk pemakaian nonkomersial dengan batas kurang dari 600 panggilan per menit, 5.000 per jam, dan 10.000 per hari. Halaman harga mencantumkan 300.000 per bulan. Permintaan dengan banyak variabel dapat dihitung sebagai beberapa panggilan. PKM komunitas memakai konfigurasi akses nonkomersial. Tinjau kembali cakupan penggunaan, kuota dan paket sebelum penerapan produksi. Atribusi menautkan penyedia dan menyatakan bahwa aplikasi menampilkan ringkasan data. GeoNames dikreditkan di pencarian lokasi. Paket komersial menggunakan host khusus dan kunci yang hanya boleh berada di server. [Ketentuan Open-Meteo](https://open-meteo.com/en/terms) · [Harga dan atribusi](https://open-meteo.com/en/pricing)

Cuaca Tani menautkan prakiraan resmi dan peringatan dini BMKG. Adapter aktif hanya Open-Meteo. ID GeoNames dan kode administrasi `adm4` adalah skema identitas terpisah. [Prakiraan BMKG](https://www.bmkg.go.id/cuaca/prakiraan-cuaca) · [Peringatan dini BMKG](https://www.bmkg.go.id/peringatan-dini/curah-hujan/nowcasting) · [API BMKG](https://data.bmkg.go.id/prakiraan-cuaca/)
