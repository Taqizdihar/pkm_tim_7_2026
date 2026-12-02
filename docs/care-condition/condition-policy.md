# Kebijakan kondisi 9c-v1

Waktu jatuh tempo sudah berlaku pada instan `dueAt`. Waktu `graceDeadlineAt` masih termasuk masa toleransi. Kegiatan terbuka lewat batas dapat berstatus belum tercatat. Deadline tersimpan pada snapshot. Prioritas berarti kepentingan pengingat dalam aplikasi.

| Kondisi | Aturan |
| --- | --- |
| Kondisi belum diketahui | Belum ada informasi yang cukup tentang rutinitas efektif yang sudah waktunya. |
| Terawat | Catatan rutinitas terkini cukup dan tidak ada kebutuhan penting yang belum tercatat. |
| Waktunya merawat | Ada kegiatan yang sudah waktunya dan masih dalam toleransi. |
| Perlu dirawat | Satu domain penting atau utama belum tercatat lewat toleransi. |
| Perlu perhatian | Dua atau lebih domain penting/utama masih terbuka atau anggota melaporkan perhatian yang belum ditangani. |

Evaluasi memakai kesempatan terakhir yang sudah waktunya atau selesai lebih awal secara sah dalam setiap domain tindakan dan jenis tugas, hingga 14 hari. Kegiatan bersamaan yang benar-benar terpisah tetap dihitung setelah waktunya berlaku. Kegiatan lebih baru dapat menggantikan keterlambatan lama dalam alasan aktif. Pengingat rutin lewat toleransi tetap muncul sebagai alasan netral. Statusnya Terawat bila catatan saat ini cukup, dan Kondisi belum diketahui bila belum ada catatan rutinitas. Riwayat keterlambatan tetap terlihat. Pause dan revisi yang ditutup menghentikan alasan penjadwalan. Laporan yang disampaikan anggota tetap dapat ditangani secara eksplisit.

Kode alasan mempertahankan keluarga Phase 9B dan memakai jenis tugas untuk membedakan ekspektasi fisik dari pemeriksaan. Pesan menyebut kegiatan yang belum tercatat atau hal yang dilaporkan anggota. `needs-care` dan `needs-attention` memakai kompatibilitas pose `wilted` untuk tanaman dan `sick` untuk hewan. Tiga status lain menggunakan pose normal. Pose dan persentase adalah representasi catatan di aplikasi.
