# Privasi dan keamanan Web Push

Backend menyimpan SHA-256 endpoint kanonis untuk deduplikasi. Endpoint dan kunci browser dienkripsi dengan AES-256-GCM, nonce acak, dan autentikasi yang terikat pada hash endpoint. Versi envelope disimpan bersama baris. Penghapusan persetujuan membersihkan payload dan hash sesi. Respons perangkat mencakup label, petunjuk platform, waktu, status, dan hash endpoint untuk instalasi lokal yang diminta. Pencatatan aplikasi memakai kode kegagalan yang disanitasi.

Endpoint harus berupa URL HTTPS pada port standar dan penyedia yang diizinkan. Backend mengulangi pemeriksaan saat pengiriman, memeriksa seluruh hasil DNS, lalu memakai alamat yang sudah diperiksa untuk koneksi TLS. Permintaan memakai nama asli penyedia untuk validasi sertifikat, dengan tenggat tunggal bagi resolusi dan HTTP. Transport mengukur satu respons pada endpoint yang telah divalidasi. Konfigurasi produksi juga dapat membatasi jalur jaringan keluar ke penyedia push.

| Penyedia | Kebijakan nama host |
| --- | --- |
| Chromium | `fcm.googleapis.com` |
| Firefox | `updates.push.services.mozilla.com` dan `push.services.mozilla.com` |
| Safari dan Web Push Apple | Subdomain `push.apple.com` |
| Edge dengan WNS | Subdomain `notify.windows.com` |

Pemeriksaan alamat menolak jaringan privat, loopback, multicast, link-local, alamat bersama, blok dokumentasi, dan cakupan IPv6 khusus. Akun anggota dan CSRF diperiksa untuk mutasi. Kepemilikan dan kelayakan tetap diperiksa oleh worker sebelum mengirim. Dokumentasi penyedia menjadi acuan untuk evaluasi perubahan endpoint. [Google dan Firefox](https://web.dev/articles/push-notifications-server-codelab) · [WebKit](https://webkit.org/blog/13878/) · [Microsoft WNS](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/push-notifications/firewall-allowlist-config)
