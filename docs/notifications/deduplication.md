# Deduplikasi dan penggantian

Identitas fisik pengingat adalah `(user_id, occurrence_id, notification_kind)`. Refresh, pemeriksaan serentak, atau pengiriman ulang tindakan tidak mengubah waktu pemicu, pembuatan, baca, tutup, dan penyelesaian yang sudah disimpan.

Ketika kegiatan beralih dari due ke overdue, pengingat due berakhir dan pengingat overdue dapat dibuat satu kali. Jika pengguna pertama kali membuka aplikasi setelah masa toleransi dan kegiatan masih dapat ditangani, hanya pengingat overdue dibuat.

Setiap rekonsiliasi membandingkan kandidat dari evaluasi lengkap dengan riwayat yang masih aktif. Dengan demikian, agenda satu hari atau satu Pet tidak bisa menghapus pengingat Pet lain. Pet yang diarsipkan dan aturan yang dibatalkan berhenti menghasilkan pengingat. Pemulihan Pet memakai kegiatan yang sah setelah pemulihan.
