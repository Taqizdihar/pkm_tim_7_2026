# Mesin spotlight

Satu instans TutorialOverlay melayani seluruh bab. Controller menentukan layar, panel, dan langkah. Overlay menunggu konteks tersebut, membaca target semantik, menampilkan sorotan, lalu meneruskan tindakan aman ke controller.

## Resolusi target

- Pencarian memakai registri data-tour di layar anggota atau di dialog aktif. Target harus masih terhubung ke dokumen, terlihat, dan punya ukuran.
- Untuk ID yang muncul berulang, konteks dapat mencocokkan data-pet-id, data-occurrence-id, atau data-notification-id pada elemen atau pembungkusnya. Pengukuran dan ID koleksi hanya berada di memori.
- Target disabled tetap bisa dijelaskan. Aksi interaktif memerlukan tombol atau tautan yang aktif dan callback aman dari controller. Lanjut selalu tersedia.
- Target bisa muncul setelah navigasi atau pemuatan data. Setelah lima detik, bubble mempertahankan judul dan isi langkah, menjelaskan keadaan yang tersedia, serta menyediakan Coba lagi dan Lanjut. Coba lagi membuka jendela pencarian baru. Target yang muncul kemudian juga dapat disorot tanpa mengulang bab.

## Lapisan visual

Masker SVG menutupi viewport visual dengan warna hijau kehitaman. Lubang transparan beradius 14 piksel memakai ukuran target yang tampak, penyangga 8 piksel, dan garis terang. Area sorotan menempel pada antarmuka aplikasi dan ikut bergerak ketika target berpindah. Warna gading, judul hijau tua, dan ruang di antara bagian bubble mengikuti tema Dewi Sri. Garis yang mengitari target menyatukan langkah pada Beranda, jadwal, dan panel.

Elemen dalam area sorotan mengikuti aturan interaksi yang sama dengan seluruh layar. Pada langkah penjelasan, kontrol aplikasi dibuat inert. Pada langkah interaktif, overlay mengalihkan aktivasi kontrol yang diizinkan ke callback terdaftar. Penjagaan formulir dan API anggota dijelaskan di [interaksi aman](safe-interactions.md).
