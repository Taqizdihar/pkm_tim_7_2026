# Dialog dan panel bawah

Dialog aplikasi tetap memakai showModal. Shared Dialog menyediakan host di dalam elemen dialog, sesudah konten yang dapat digulir. Tutorial memasang portal ke host tersebut selama dialog aktif. Elemen fixed pada portal memakai koordinat viewport setelah animasi pembuka selesai, sehingga bubble dapat muncul di samping panel desktop atau di atas panel bawah ponsel.

Saat portal siap, dialog mengosongkan warna backdrop bawaannya agar masker tutorial menjadi satu-satunya peredup. Selama animasi pembuka, backdrop aplikasi tetap terlihat. Panel dan bubble berada dalam top layer yang sama. Seluruh fungsi ini memakai kemampuan dialog native dan portal React.

## Urutan transisi

1. Controller membuka atau menutup panel sesuai langkah.
2. Overlay menunggu animasi panel dan mengukur kembali target yang muncul.
3. Jika target berada di bawah lipatan panel, browser menggulir panel ke target.
4. Fokus pindah ke judul bubble. Escape membuka konfirmasi keluar.

Selama portal aktif, shared Dialog menangguhkan tarikan penutup, klik backdrop, dan pembatalan native biasa. Isi panel tetap dapat digulir. Saat tour meninggalkan panel, atribut sementara dihapus dan penutupan biasa aktif kembali. Konfirmasi keluar berada di bubble yang sama. Kembali membuka konteks langkah sebelumnya melalui controller.

Referensi platform [dialog showModal](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/showModal) dan [top layer](https://developer.mozilla.org/en-US/docs/Glossary/Top_layer).
