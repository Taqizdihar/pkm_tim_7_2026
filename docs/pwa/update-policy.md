# Pembaruan aplikasi

Worker baru mengambil shell versi yang sesuai, lalu menunggu bila worker lama masih aktif. Banner **Pembaruan Dewi Sri tersedia** menawarkan **Perbarui sekarang** dan **Nanti**.

Saat pengguna meminta pembaruan, aplikasi memeriksa form, draf Tanya Tani, unggahan dan permintaan mutasi aktif, dialog, perubahan kata sandi, serta panduan. Setelah konteks aman, jendela meminta worker yang menunggu untuk aktif dan memuat ulang sekali saat kontrol berpindah. Tab lain tidak ikut dimuat ulang. Jika draf baru dibuka sebelum worker mengambil alih, aplikasi menunggu konfirmasi muat ulang setelah selesai.

Setiap worker memiliki ID rilis yang diturunkan dari daftar aset dan isi worker. Aktivasi membuang cache runtime versi sebelumnya, menyisakan shell rilis sekarang dan satu shell sebelumnya. Simpan aset JavaScript dan CSS dengan nama hash dari beberapa rilis sebelumnya pada hosting selama tab lama masih mungkin terbuka. Cache versi lama tidak menggantikan retensi berkas pada origin.

Sajikan HTML dan worker dengan header yang memungkinkan pembaruan, seperti `Cache-Control: no-cache` pada kedua artefak tersebut. Folder aset dengan nama hash dapat memakai cache immutable. Publikasikan semua file rilis sebelum mengganti index dan worker. Untuk rollback, terbitkan worker dari build sebelumnya bersama aset yang masih sesuai.
