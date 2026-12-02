# Kontrak Web Push Phase 9G

`member_notifications.id` dapat menjadi referensi untuk event domain. Gunakan jenis, waktu pemicu, prioritas, serta target kegiatan sebagai masukan pengiriman. Sebelum pengiriman, periksa ulang kepemilikan, preferensi, dismissal, resolution, dan kelayakan.

Phase 9G memisahkan langganan browser dan pengiriman dari event aplikasi. Izin ditautkan pada perangkat, setiap pasangan notifikasi dan langganan mendapat satu baris pengiriman, dan endpoint yang ditolak sebagai berakhir dicabut. Catatan baca dan selesai tetap mengikuti siklus inbox.

Pengaturan perangkat berada di Profil. Ketika Badging API tersedia, aplikasi memakai jumlah pengingat aktif belum dibaca dari server dan membersihkan tanda akun ketika sesi anggota berakhir. Pengiriman latar belakang memakai [worker mandiri](../push/background-worker.md), dan ketukan membuka [rincian yang diverifikasi server](../push/notification-navigation.md).
