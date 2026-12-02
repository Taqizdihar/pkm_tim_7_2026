# Lifecycle notifikasi

`care_due` dipicu pada waktu jatuh tempo. `care_overdue` dipicu satu milidetik melewati batas toleransi inklusif Phase 9C. `care_concern` memakai waktu pemeriksaan dilaporkan dan tetap aktif sampai ditangani. Isi pengingat menangkap nama kegiatan dan Pet serta menjaga catatan pemeriksaan di halaman kegiatan.

Waktu baca, tutup, dan selesai berdiri sendiri. Pengingat yang sudah dibaca tetap dapat aktif. Pengingat yang ditutup dikeluarkan dari daftar anggota tanpa mengubah kegiatan. Pengingat yang selesai, digantikan, dibatalkan, atau berhenti relevan tetap muncul di riwayat selama belum ditutup. Jumlah pada bel hanya memuat pengingat aktif, belum dibaca, dan belum ditutup.

Daftar aktif memprioritaskan perhatian, keterlambatan utama, keterlambatan penting, dan kegiatan yang sudah waktunya. Riwayat memakai waktu pemicu lalu ID untuk urutan yang stabil. Cursor dibatasi ukuran dan diverifikasi; anggota tidak dapat memakai cursor untuk mengubah cakupan kepemilikan.
