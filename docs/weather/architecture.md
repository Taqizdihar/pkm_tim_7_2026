# Arsitektur cuaca Phase 9E

Beranda, Cuaca Tani, Jadwal, Profil, dan Tanya Tani membaca satu `WeatherProvider` React di bawah sesi anggota. Node/Express memeriksa sesi anggota dan CSRF, membaca lokasi terkonfirmasi dari MySQL, menjalankan adapter Open-Meteo, dan mengirim bentuk data yang sudah dinormalisasi. Peramban memanggil API Dewi Sri.

```mermaid
flowchart LR
    UI["Aplikasi anggota"] --> API["API cuaca anggota"]
    API --> PREF["Preferensi MySQL"]
    API --> CACHE["Cache prakiraan"]
    CACHE --> OM["Open-Meteo"]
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

Respons prakiraan memakai `ready`, `stale`, `location-required`, `disabled`, atau `unavailable`. Layanan kesehatan `GET /api/v1/health/weather` menyatakan status konfigurasi atau hasil permintaan terakhir yang diketahui proses. Membuka endpoint itu tidak memanggil penyedia.

Agenda memakai tanggal lokal yang benar-benar tercakup dalam prakiraan. Ringkasan dan saran dengan jendela waktu yang sesuai dapat muncul di samping kegiatan. Otoritas waktu, pencatatan, status Pet, poin, dan notifikasi tetap berasal dari modul perawatan. Halaman tanggal lampau serta tanggal yang belum tercakup oleh prakiraan menggunakan agenda biasa.

Pemeriksaan baca-saja pada 2 Desember 2026 menemukan kolom preferensi yang sesuai pada `dewi_sri` MySQL 8.0.30. Pemeriksaan Multi-Pet dan Phase 9B siap. Pemeriksaan Phase 9C masih `incompatible` pada skema aktif. Tabel Phase 9D tersedia dan kesiapan kotak masuk gabungan mengikuti status Phase 9C. Regresi penjadwalan dan notifikasi memakai skema kanonis terisolasi. Rincian skema lama tersedia di [migrasi Phase 9D](../database/09d-migration.md).

Tanya Tani menawarkan persetujuan per pertanyaan saat prakiraan segar dan layanan AI tersedia. Backend mengambil fakta dari cache lokasi anggota setelah validasi sesi dan sebelum pemanggilan AI. Gangguan cache atau penyedia cuaca membiarkan konsultasi melanjutkan alur biasa.

Rincian ada di [integrasi penyedia](provider-integration.md), [lokasi kebun](location-management.md), [cache](cache-and-rate-limits.md), dan [privasi](privacy-and-permissions.md).
