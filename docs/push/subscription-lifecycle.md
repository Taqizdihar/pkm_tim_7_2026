# Siklus izin perangkat

Anggota mengaktifkan notifikasi perangkat melalui Profil. Browser menyediakan endpoint, kunci enkripsi, dan waktu kedaluwarsa jika tersedia. Server memvalidasi akun, sesi, pengajuan CSRF, identitas perangkat, serta kunci. Menyimpan ulang endpoint aktif milik akun yang sama mempertahankan ID logis. Konflik lintas akun memerlukan penghentian langganan sebelumnya. Penggantian endpoint pada instalasi yang sama mencabut izin lama dan melewati kiriman yang masih menunggu.

| Kejadian | Dampak |
| --- | --- |
| Sesi login kedaluwarsa sewajarnya | Izin perangkat tetap berlaku. Klik notifikasi yang memerlukan data pribadi meminta login biasa. |
| Logout online | API mencabut izin yang terikat sesi dan instalasi yang dikonfirmasi dalam transaksi anggota. Browser berusaha melepas langganan dan menutup notifikasi lokal. |
| Logout offline | Browser membersihkan kondisi lokal dan menyimpan tanda pencabutan tanpa rahasia. Pencabutan server baru berlangsung ketika jaringan dan autentikasi anggota yang sesuai tersedia. |
| Penonaktifan perangkat dari akun yang sama | Server mencabut satu izin. Pengaturan izin browser pada perangkat tersebut tetap berada di bawah kendali perangkat. |
| Penonaktifan akun, pergantian identitas, atau penggantian kata sandi | Transaksi yang memperbarui akses juga mencabut langganan yang terpengaruh. Worker memeriksa status akun, kata sandi, dan pencabutan sesi sebelum mengirim. |
| Penyedia mengembalikan 404 atau 410 | Server mencabut langganan, menghapus kredensialnya, dan melewati pengiriman yang masih menunggu. |
| Kedaluwarsa atau perubahan kunci VAPID | Langganan lama tidak memenuhi syarat pengiriman. Anggota dapat mengaktifkan kembali perangkat. |

ID instalasi berupa UUID lokal. Satu akun dapat memiliki beberapa perangkat, dan setiap perangkat dikelola dengan ID langganannya sendiri. Pengingat perawatan adalah preferensi akun dan menentukan kelayakan pengiriman. Persetujuan perangkat tersimpan ketika pengingat dinonaktifkan. [Privasi dan keamanan](privacy-and-security.md)
