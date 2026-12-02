# Serah terima Phase 9A–9G

| Phase | Fungsi anggota | Rujukan |
| --- | --- | --- |
| 9A | Beranda adaptif, habitat, ekspresi Pet, dan interaksi langsung | [Beranda](phase-9a.md) |
| 9B | Rencana rekomendasi, jadwal sendiri, pilihan ulang, dan zona waktu | [Rencana](phase-9b.md) |
| 9C | Kondisi berdasarkan jadwal, pencatatan perawatan, inspeksi, dan keteraturan | [Kondisi](phase-9c.md) |
| 9D | Kalender agenda dan pengingat dalam aplikasi | [Agenda](phase-9d.md) |
| 9E | Lokasi budidaya, prakiraan, saran, dan langit adaptif | [Cuaca](phase-9e.md) |
| 9F | Panduan lintas layar dan progres per akun | [Panduan](phase-9f.md) |
| 9G | Pemasangan, layar tanpa sambungan, dan notifikasi perangkat | [Aplikasi perangkat](phase-9g.md) |

Urutan pemasangan server mengikuti [migrasi MySQL](../database/09g-migration.md) dan [persiapan deployment](../deployment/production-readiness.md). Sistem pengingat perangkat memakai proses worker yang terus berjalan. Pilihan domain, layanan hosting, kredensial produksi, serta verifikasi Android dan iOS fisik menjadi bagian dari pemeriksaan sebelum peluncuran.

## Catatan pengujian

Suite browser terfokus memeriksa alur 9A–9G, katalog Pet, cuaca, autentikasi, konsultasi, dan CMS. Dua pemeriksaan animasi melewati batas tunggu saat dijalankan bersama suite. Keduanya lulus saat dijalankan ulang sendiri pada build produksi, termasuk render sebelas paket di habitat anggota dan pratinjau admin. Tiga skenario browser MySQL lama memerlukan fixtures browser khusus untuk Phase 9B, 9C, dan 9D. Suite backend berjalan dengan skema MySQL sintetis dan mencakup integrasi fase tersebut.

Suite lengkap Phase 9F sebelumnya mencatat tes pratinjau animasi admin yang tertahan pada pemeriksaan sesi saat jam browser dijeda. Periksa pengujian lama tersebut pada peninjauan CMS. Laporan suite dan uji ulang Phase 9G tersedia lokal di `.artifacts/phase-9g/test-results/`.
