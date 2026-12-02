# Posisi spotlight dan bubble

Posisi berasal dari getBoundingClientRect. Viewport visual menyediakan posisi awal, lebar, dan tinggi area yang tampak, termasuk saat layar diperbesar atau keyboard menutup bagian layar. Overlay mengurangi posisi awal viewport dari koordinat target untuk menggambar potongan SVG. Jika VisualViewport tidak tersedia, pengukuran memakai lebar dokumen dan tinggi jendela.

## Area yang terlihat

- Potongan mengikuti irisan target dengan viewport dan pembungkus yang memotong konten. Batas ini menyisakan bagian target yang benar-benar terlihat saat panel atau halaman bergulir.
- Pegangan panel dan header sticky diperhitungkan ketika menutup target. Bilah navigasi bawah dikecualikan dari ruang baca bila langkah tidak sedang menyorot bilah tersebut dan tinggi layar cukup. Pada desktop, tombol sidebar tetap dapat disorot.
- Perubahan ukuran, orientasi, posisi viewport, gulir, animasi panel, perubahan isi, dan ukuran target memicu pengukuran ulang. Observasi digabung melalui requestAnimationFrame. Saat menunggu gulir awal, pengukuran per frame dibatasi oleh waktu stabilisasi.
- Browser menggulir target yang belum cukup terlihat saat langkah pertama kali menemukan target atau ukuran viewport berubah cukup banyak. Pengguliran berlangsung langsung ketika pengguna memilih pengurangan gerak. Pengguna bisa menggulir panel tanpa dipaksa kembali ke posisi awal selama ukuran viewport tetap sama.

## Penempatan

Bubble mengukur ukurannya sendiri setelah teks dibungkus. Algoritme mencoba sisi yang diminta langkah, posisi bawah dan atas, lalu sisi samping yang muat. Margin mengikuti area aman perangkat. Jika seluruh sisi terlalu sempit, bubble memilih tepi dengan irisan terkecil terhadap sorotan. Penunjuk hanya tampil bila dapat menunjuk ke tengah target dari tepi bubble.

Pada ruang vertikal pendek, kartu dapat digulir dari dalam. Ukuran tulisan mengikuti ukuran akar aplikasi dan pengaturan pembesaran browser. Perhitungan posisi terdapat di geometry.ts dan diuji dengan koordinat viewport yang bergeser, target di tepi layar, serta target besar.
