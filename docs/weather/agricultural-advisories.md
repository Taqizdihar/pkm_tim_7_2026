# Saran perawatan dari prakiraan

Aturan server membaca prakiraan yang masih segar dan kategori Pet aktif milik anggota. Data per jam pada hari berjalan hanya memicu saran selama jam yang relevan belum berlalu. Untuk tanggal mendatang tanpa data per jam, prakiraan harian dapat memicu saran sepanjang tanggal setempat. Pengaturan `WEATHER_ADVISORIES_ENABLED` mengendalikan fitur; angka pada tabel hanya mengatur kapan saran tampil.

| Kondisi | Pemicu standar | Konteks pengamatan |
| --- | --- | --- |
| Petir | Kondisi model `thunderstorm` | Cek informasi resmi BMKG dan pertimbangkan keselamatan sebelum beraktivitas di luar. |
| Angin kencang | `WEATHER_ADVISORY_WIND_KMH=35` | Cek penopang atau perlengkapan yang memang terpapar. |
| Hujan | Kode hujan, termasuk gerimis dan hujan setempat | Cek media dan saluran air untuk tanaman terbuka, kondisi dan tinggi air kolam terbuka, atau kekeringan alas kandang. |
| Peluang hujan | `WEATHER_ADVISORY_RAIN_PERCENT=60` | Siapkan pengamatan yang sama dan tampilkan bahwa hujan masih berupa kemungkinan. Peluang yang kosong tetap tidak diketahui. |
| Panas | `WEATHER_ADVISORY_HEAT_C=32` | Cek tanaman dan air sesuai metode, amati ikan dan air kolam, atau pastikan air bersih dan ventilasi kandang tersedia. |

Urutan saran per tanggal dimulai dari petir, lalu angin, hujan, dan panas. Ambang peluang 60% memunculkan saran saat model lebih condong ke hujan. Angka 32 °C dan 35 km/jam menjadi pemicu awal untuk mengingatkan pemeriksaan. Ketiga angka itu adalah pilihan aplikasi yang dapat disesuaikan. Saran menyebut perkiraan model dan meminta pengamatan anggota sebelum tindakan.

Sistem memakai pesan bersyarat jika paparan budidaya belum diketahui. Ia mempertimbangkan konteks metode atau perlindungan hanya ketika nilainya terverifikasi. Data prakiraan menyediakan suhu udara dan cuaca sekitar lokasi. Pemeriksaan suhu air, pH, oksigen terlarut, kelembapan media, dan kesehatan Pet memerlukan pengamatan atau pengukuran tersendiri.

Beranda menampilkan paling banyak satu saran yang masih relevan. Cuaca Tani menampilkan beberapa saran. Jadwal menampilkan paling banyak satu saran sesuai tanggal prakiraan dan kategori yang sedang dilihat, serta dapat menampilkan jam siram jika jadwal langsung bertumpang tindih dengan prakiraan hujan. Saran memiliki `source: 'weather-rule'` dan `requiresObservation: true`. Penyimpanan kegiatan, kondisi Pet, perhitungan poin, dan notifikasi tetap mengikuti alur perawatan yang sudah ada.

## Rujukan pengamatan

- Saran tanaman memakai pemeriksaan langsung kelembapan media sebelum penyiraman. Panduan UMN membahas media tanah dan kondisi setempat. Kementerian Pertanian membahas pengamatan larutan nutrisi khusus hidroponik. [UMN Extension, penyiraman kebun sayur](https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/watering-the-vegetable-garden) · [Kementerian Pertanian, perawatan hidroponik](https://pustaka.bppsdmp.pertanian.go.id/index-berita/5-tips-merawat-tanaman-hidroponik)
- Pemeriksaan penopang berlaku saat jenis, tahap, dan cara tanam memang menggunakan penopang tersebut. [UMN Extension, penopang kebun sayuran](https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/trellises-and-cages)
- Panduan KKP mendukung pengamatan air dan perilaku ikan untuk nila dan lele pada bak bulat bioflok. Saran aplikasi meminta pengamatan dan menyerahkan tindakan pada panduan jenis serta sistem budidaya anggota. [KKP, panduan bioflok nila dan lele](https://www.kkp.go.id/unit-kerja/djpb/publikasi/materi/panduan-budi-daya-ikan-nilalele-di-bak-bulat-bioflok6982e9ada5a67.html)
- Panduan ayam petelur membahas akses air minum bersih, ventilasi, dan perlindungan kandang dari cuaca. [UMN Extension, pemeliharaan ayam petelur](https://extension.umn.edu/agriculture/animals-and-livestock/poultry/raising-chickens-for-eggs)
- Informasi resmi peringatan cuaca Indonesia tersedia di BMKG. [BMKG, peringatan dini cuaca](https://www.bmkg.go.id/peringatan-dini/curah-hujan/nowcasting)
