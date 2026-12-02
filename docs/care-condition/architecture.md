# Mesin kondisi perawatan

Phase 9B menyediakan definisi jadwal aktif dan permintaan konfirmasi anggota. Phase 9C menyimpan mulai pelacakan, revisi definisi, dan kegiatan yang jatuh pada tanggal tertentu. Mesin kondisi membaca kegiatan dan hasilnya untuk menghitung alasan, tampilan, dan keteraturan perawatan.

1. Transaksi anggota memakai kunci baris anggota. Inisialisasi memasukkan Pet aktif yang kepemilikannya terkonfirmasi dengan awal pelacakan dan versi kebijakan. Tanggal `started_at` tetap menentukan riwayat identitas Pet.
2. Sinkronisasi mencocokkan definisi efektif dengan revisi terbuka. Perubahan menutup revisi lama dan membuat snapshot baru bila diperlukan.
3. Materialisasi menghasilkan kegiatan dalam jendela terbatas. Status waktu diturunkan saat dibaca. Database menyimpan status siklus hidup dan hasil.
4. Transaksi perawatan memasangkan maksimal satu log fisik dengan satu kegiatan per Pet, atau menyimpan hasil pemeriksaan langsung pada kegiatan.
5. Pembacaan batched menyertakan kondisi, kegiatan operasional, waktu evaluasi, dan waktu pemeriksaan berikutnya. Antarmuka memakai data server dan satu penjadwal refresh.

`metrics_json` dan `visual_state` terdahulu tetap tersedia untuk kompatibilitas. Pet yang dilacak menerima `condition` dan `visualState` hasil evaluasi server. Perawatan tercatat setelah aktivasi tanpa menaikkan stat lama. Perhitungan turunan berlangsung di memori. Jurnal fisik tetap memakai `care_logs`; hasil pemeriksaan tersedia melalui endpoint tersendiri. Gemini dan cuaca berada di luar penilaian deterministik ini.

Dokumentasi terkait [revisi](schedule-revisions.md), [materialisasi](occurrence-generation.md), [kebijakan](condition-policy.md), [keteraturan](adherence-metrics.md), [pencatatan](care-completion.md), dan [kontrak Phase 9D](phase-9d-contract.md).
