# Perluasan panduan Phase 9G

Phase 9G menambah **Memasang Dewi Sri** (`app-installation`) dan **Mengaktifkan notifikasi perangkat** (`device-notifications`). Bab tampil di hub panduan yang sama. Langkah mengikuti keadaan perangkat dan layanan, termasuk browser tanpa prompt pemasangan dan akun tanpa perangkat aktif.

Adapter dapat membuka dua dialog informasi internal, yaitu petunjuk pemasangan dan daftar perangkat. Sorotan pada instalasi, izin, aktivasi, pengujian, pencabutan, perubahan pengingat, dan pembaruan service worker bersifat penjelasan. Persetujuan dan perubahan perangkat berlangsung melalui alur biasa setelah keluar dari panduan. Penjaga API mengizinkan pembacaan konfigurasi dan daftar perangkat.

Konten baru memakai `9g-v1`. ID lama dan catatan selesai 9F tetap dapat dimuat. Klien lama dapat menyimpan progres 9F untuk bab lama, sedangkan ID kedua bab baru memerlukan versi 9G. Progres disimpan pada preferensi per akun dan berisi metadata belajar.
