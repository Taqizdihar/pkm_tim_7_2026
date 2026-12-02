# Notifikasi dalam aplikasi

Bootstrap anggota mengevaluasi Phase 9C lalu merekonsiliasi notifikasi dari cakupan penuh di bawah kunci anggota yang sama. Pemanggilan inbox dan hitung belum dibaca mengikuti pola tersebut. Permintaan agenda tanggal dan kondisi satu Pet tidak mengubah lifecycle notifikasi karena cakupannya parsial.

Resolver kandidat mengikuti alasan dan status dari mesin kondisi. Repositori memverifikasi bahwa notifikasi dan Pet melalui kegiatan milik anggota yang sama. Penulisan menggunakan UPSERT deduplikasi dan pembaruan penyelesaian terlingkup anggota. Endpoint autentikasi anggota dan CSRF dipakai kembali.

- `GET /api/v1/member/notifications?filter=all|unread|active&limit=20&cursor=...`
- `GET /api/v1/member/notifications/unread-count`
- `PATCH /api/v1/member/notifications/:id/read`
- `POST /api/v1/member/notifications/read-all`
- `PATCH /api/v1/member/notifications/:id/dismiss`

Hasil membawa ID BIGINT sebagai string. Beranda menampilkan `notificationSummary`. Setelah perawatan atau mutasi jadwal berhasil, respons bootstrap membaca ulang kondisi dan notifikasi. Penyimpanan perawatan selesai dalam transaksinya sendiri dan dapat diulang dengan UUID yang sama. Rekonsiliasi bootstrap memakai savepoint agar kegagalan notifikasi satu kali dapat dicoba lagi saat refresh. Dengan skema yang belum siap, Beranda menampilkan keadaan persiapan.

Aplikasi melakukan refresh saat tenggat kondisi terdekat dan saat kembali ke foreground. Pemuatan ulang menggunakan koordinator kondisi yang sudah ada. Fase ini memakai aplikasi terbuka sebagai kanal pengingat.
