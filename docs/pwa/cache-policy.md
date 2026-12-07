# Kebijakan cache

| Sumber | Kebijakan |
| --- | --- |
| Navigasi anggota | Jaringan terlebih dahulu, HTML build publik sebagai fallback |
| HTML build, manifest, halaman sambungan | Precache dari konten publik yang dibundel ke dalam worker |
| Script/style entry, favicon, ikon | Precache dengan ukuran dan hash SHA-256 persis |
| Aset publik terdaftar, termasuk gambar Pet, habitat, langit, dan font lokal yang tersedia | Cache saat aset diminta dan isi sesuai build |
| API, respons akun, obrolan, foto anggota, katalog API | Jaringan |
| Navigasi dan permintaan dari admin | Jaringan |
| Aset lintas origin, URL dengan query, file di luar allowlist | Jaringan |

Permintaan aset cache harus GET pada origin yang sama tanpa header Authorization atau Range. Worker meminta file publik tanpa cookie dan menolak pengalihan. Respons berkode selain 200, cache-control privat atau no-store, jenis konten yang salah, atau ukuran/hash berbeda tidak disimpan. File .json runtime terdaftar hanya untuk manifest animasi Pet. Katalog dan respons API tetap memakai jaringan.

Build menghentikan pembuatan shell jika total precache melebihi 5 MiB. Cache runtime satu versi mencakup sampai 220 file dan 40 MiB. File publik yang lebih besar dari 4 MiB tidak masuk daftar cache runtime. Usia pakai file cache 30 hari. Tanggal dan ukuran dipakai untuk membuang file lama dan menutup anggaran cache. Jika cache tidak tersedia, aset runtime tetap diminta dari jaringan.

Cache Storage menyimpan shell publik yang cocok dengan build serta aset terdaftar ketika benar-benar dibutuhkan. Paket Pet tetap dimuat sesuai kebutuhan. Folder bukti uji, private uploads, dan direktori admin tidak masuk daftar. Font web lintas origin mengikuti browser dan fallback jenis hurufnya.
