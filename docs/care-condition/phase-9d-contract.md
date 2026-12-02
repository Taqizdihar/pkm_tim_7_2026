# Kontrak agenda dan notifikasi Phase 9D

`GET /api/v1/member/care-occurrences?from=YYYY-MM-DD&to=YYYY-MM-DD&cultivationId=...` memakai rentang tanggal lokal inklusif, maksimal 31 hari, dengan filter Pet opsional. Hasil membawa `items`, `evaluatedAt`, perkiraan `nextEvaluationAt`, `earliestTrackingDate`, dan `historyIncomplete`. Setiap item menyertakan ID kegiatan dan revisi, Pet, tanggal dan jam setempat, zona, UTC jatuh tempo, deadline, prioritas, hasil, waktu pelaksanaan dan pencatatan, serta izin pencatatan atau penanganan.

Agenda mengurutkan `dueAt` dan menampilkan `localDate` serta zona sebagai konteks. Progres menghitung kegiatan yang selesai dan mengeluarkan kegiatan yang dibatalkan dari total. Riwayat menampilkan snapshot terlewat dan dibatalkan. Pencatatan dan penanganan memakai endpoint kegiatan Phase 9C. [Semantik kalender](../schedule/date-range-and-timezone.md)

Pengingat menggunakan keadaan dan alasan otoritatif dari evaluasi lengkap anggota. Satu notifikasi dapat dibuat per jenis dan ID kegiatan. Permintaan tanggal tunggal atau filter Pet tidak menentukan penyelesaian notifikasi. [Arsitektur](../notifications/architecture.md) · [Migrasi kompatibilitas](../database/09d-migration.md) · [Kontrak Phase 9G](../notifications/phase-9g-contract.md)
