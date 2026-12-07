# Integrasi BMKG dan Open-Meteo

## BMKG

Server meminta `https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4={adm4}` tanpa akun atau kunci. Adapter memeriksa kode pada respons, zona IANA, dan kesesuaian waktu lokal dengan UTC sebelum menormalisasi catatan `data[].cuaca`. Urutan aslinya berinterval tiga jam dengan cakupan hingga tiga tanggal lokal. BMKG memperbarui prakiraan dua kali sehari. [Dokumentasi BMKG](https://data.bmkg.go.id/prakiraan-cuaca/) · [Contoh pengolahan resmi](https://github.com/infoBMKG/data-cuaca)

Panel memakai catatan untuk interval yang mencakup waktu sekarang. Ringkasan harian memakai min/maks suhu, angin maksimum, serta kondisi terberat dari catatan hari itu. Data yang hilang tetap `null`, termasuk peluang hujan, suhu terasa, dan waktu matahari terbit atau terbenam. Aplikasi tidak memakai `tp` sebagai peluang hujan atau mengimpor ikon dari penyedia.

Deskripsi Indonesia dipertahankan. “Cerah”, “Cerah Berawan”, “Berawan” atau “Berawan Tebal”, “Kabut”, “Hujan Ringan/Sedang/Lebat”, dan “Hujan Petir” dipetakan ke kondisi internal untuk ikon dan saran. Deskripsi yang belum dipetakan memakai ikon kondisi tak diketahui. Kode cuaca BMKG dan kode WMO adalah skema berbeda.

## Open-Meteo

Forecast memakai `https://api.open-meteo.com/v1/forecast`. Pencarian manual utama memakai daftar wilayah BIG pada konfigurasi BMKG Indonesia. Pencarian GeoNames memakai `https://geocoding-api.open-meteo.com/v1/search` dengan `language=id`, negara bawaan `ID`, dan delapan hasil secara bawaan pada jalur cadangan. Pemilihan ID GeoNames memakai cache hasil atau lookup `/v1/get` sebelum menyimpan. Host dan rute provider ditentukan di adapter. [Forecast API](https://open-meteo.com/en/docs) · [Geocoding API](https://open-meteo.com/en/docs/geocoding-api) · [Pengaturan lokasi](location-management.md)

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

Kode `adm4` yang belum terverifikasi, batas permintaan, timeout, HTTP gagal, dan respons BMKG tidak valid memicu cadangan Open-Meteo. Cuaca Tani menautkan nama sumber yang dipakai. Prakiraan resmi dan peringatan dini tetap dapat dibuka. [Prakiraan BMKG](https://www.bmkg.go.id/cuaca/prakiraan-cuaca) · [Peringatan dini BMKG](https://www.bmkg.go.id/peringatan-dini/curah-hujan/nowcasting)
