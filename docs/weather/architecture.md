# Arsitektur cuaca Dewi Sri

Beranda, Cuaca Tani, Jadwal, Profil, dan Tanya Tani membaca satu `WeatherProvider` React di bawah sesi anggota. Node/Express memeriksa sesi anggota dan CSRF, membaca lokasi terkonfirmasi dari MySQL, lalu memeriksa kode desa atau kelurahan melalui BIG bila diperlukan. BMKG menjadi sumber prakiraan utama. Open-Meteo melayani pencarian manual dan menjadi cadangan prakiraan. Peramban memanggil API Dewi Sri.

```mermaid
flowchart LR
    UI["Aplikasi anggota"] --> API["API cuaca anggota"]
    API --> PREF["Preferensi MySQL"]
    API --> BIG["Verifikasi batas desa/kelurahan melalui BIG"]
    API --> CACHE["Cache per penyedia"]
    CACHE --> BMKG["BMKG berdasarkan adm4"]
    CACHE --> OM["Cadangan Open-Meteo berdasarkan koordinat"]
    API --> RULES["Aturan saran perawatan"]
```

| Metode dan rute di bawah `/api/v1/member/weather` | Hasil |
| --- | --- |
| `GET /` | Prakiraan dan saran sesuai lokasi tersimpan |
| `POST /refresh` | Pembaruan manual dengan batas layanan yang sama |
| `GET /location` | Nama lokasi, zona cuaca, mode langit, dan status penyiapan |
| `POST /location/search` | Kandidat area dari kueri pencarian |
| `PUT /location` | Konfirmasi kandidat manual atau posisi perangkat |
| `PATCH /location` | Mode langit dan pilihan untuk menunda penyiapan |
| `DELETE /location` | Hapus lokasi untuk akun saat ini |

Respons prakiraan memakai `ready`, `stale`, `location-required`, `disabled`, atau `unavailable`. Setiap respons berisi satu penyedia beserta atribusinya. Jika penyedia utama gagal, layanan mencoba cache segar atau prakiraan baru Open-Meteo, lalu memeriksa prakiraan lama yang masih layak ketika kedua penyedia gagal. Layanan kesehatan `GET /api/v1/health/weather` melaporkan penyedia utama yang dikonfigurasi dan status proses tanpa menghubungi penyedia.

Agenda memakai tanggal lokal yang benar-benar tercakup dalam prakiraan. Ringkasan dan saran dengan jendela waktu yang sesuai dapat muncul di samping kegiatan. Otoritas waktu, pencatatan, status Pet, poin, dan notifikasi tetap berasal dari modul perawatan. Halaman tanggal lampau serta tanggal yang belum tercakup oleh prakiraan menggunakan agenda biasa.

Pemeriksaan baca-saja pada 2 Desember 2026 menemukan kolom preferensi yang sesuai pada `dewi_sri` MySQL 8.0.30. Pemeriksaan Multi-Pet dan Phase 9B siap. Pemeriksaan Phase 9C masih `incompatible` pada skema aktif. Tabel Phase 9D tersedia dan kesiapan kotak masuk gabungan mengikuti status Phase 9C. Regresi penjadwalan dan notifikasi memakai skema kanonis terisolasi. Rincian skema lama tersedia di [migrasi Phase 9D](../database/09d-migration.md).

Tanya Tani menawarkan persetujuan per pertanyaan saat prakiraan segar dan layanan AI tersedia. Backend membaca prakiraan dari cache lokasi anggota setelah validasi sesi. Sumber, jam prakiraan, suhu, kelembapan, dan kondisi berasal dari penyedia aktif. BMKG mengirim peluang hujan sebagai `null`. Instruksi AI menyatakan bahwa data adalah prakiraan model. Gangguan cuaca membiarkan konsultasi melanjutkan alur biasa.

Rincian ada di [integrasi penyedia](provider-integration.md), [lokasi kebun](location-management.md), [cache](cache-and-rate-limits.md), dan [privasi](privacy-and-permissions.md).
