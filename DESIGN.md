# Dewi Sri — Arah Visual

## Identitas

Dewi Sri adalah teman digital bagi petani rumahan dan petani kecil di Indonesia. Ia membantu merawat kebun, tanaman, ikan, dan ayam dengan panduan yang terasa dekat, jelas, dan membumi.

## Karakter

Hangat, telaten, optimistis, dan akrab dengan keseharian tani Indonesia. Humor dan ekspresi maskot boleh hadir secukupnya; informasi perawatan tetap mudah dibaca dan tidak meremehkan pengalaman petani.

## Warna dan bentuk

- Hijau daun `#006A3E` untuk tindakan utama dan status berhasil.
- Hijau muda `#E8F4E9` untuk ruang kebun dan status tenang.
- Gading hangat `#FFF8F5` sebagai latar utama.
- Persik `#FFEADB` untuk aksen, batas, dan elemen yang terasa ramah.
- Cokelat tanah `#2B1704` untuk teks utama; abu-hijau `#6E7A70` untuk teks pendamping.
- Sudut membulat menandai kartu dan kontrol yang disentuh; ilustrasi kebun memberi suasana tanpa mengurangi kontras dan keterbacaan.

## Tipografi dan tata letak

Gunakan sans-serif bulat yang sudah tersedia di proyek, dengan bobot tegas untuk judul dan ukuran nyaman untuk isi. Aplikasi mengutamakan alur satu tangan di ponsel: navigasi bawah tetap mudah dijangkau, area sentuh lega, dan isi tidak tertutup bilah tetap. Pada layar lebar, pertahankan lebar baca yang terukur.

### Multi-Pet

Pet adalah budidaya nyata milik anggota. Spesies berasal dari katalog bersama. Beranda mempertahankan kartu habitat dan tiga aksi Rawat, Foto kondisi, Jadwal. Kategori mengikuti Pet aktif dengan urutan Tanaman, Ikan, Ayam, dan Hewan Ternak. Nol atau satu kategori menyembunyikan tab. Tombol Pilih Pet muncul saat kategori memiliki beberapa Pet aktif. Nama Pet menjadi judul habitat, sedangkan jenis, representasi, jumlah, dan lokasi tersedia pada detail. Pet Saya menyediakan ringkasan empat kartu, diikuti jumlah tanaman dan hewan yang diwakili dan jumlah yang perlu konfirmasi bila ada. Daftar mendukung pencarian nama, jenis, atau lokasi, serta filter kategori dan Aktif/Arsip.

Formulir tambah memakai kategori dan subkategori katalog, jenis terbit, nama panggilan opsional, mode, jumlah, lokasi opsional dan konfirmasi kepemilikan. Rawat Bersama membatasi satu jenis dan membedakan jumlah rekaman Pet dari jumlah tanaman atau ekor. Tombol simpan melaporkan sukses sesudah respons backend. Indikator dilabeli catatan virtual. `PetVisual` memilih rig Layered 2D untuk sebelas spesies awal dengan gambar katalog yang kompatibel. Jenis tambahan memakai ilustrasi statis. Jika gambar gagal, tampilkan simbol kategori dan nama jenis yang benar.

Formulir tambah memakai radio kategori dan thumbnail jenis dari katalog, lalu satu pratinjau animasi normal dengan habitat kategori. Thumbnail lain tetap statis. Preview senyap dan tidak membuat rekaman Pet. Pilihan satu tanaman/ekor menyembunyikan isian jumlah dan menyimpan nilai satu; isian jumlah hanya tampil untuk kelompok. Formulir ubah dan tinjau mempertahankan identitas jenis dengan pratinjau statis serta pengganti netral bila ilustrasi belum tersedia.

Katalog menampilkan Spesies Utama dan Spesies Tambahan sesuai penanda server di dalam kategori terpilih. Gunakan label teks berwarna hijau untuk Utama dan aksen hangat untuk Tambahan di kartu, pratinjau, Pet Saya, dan detail. Pencarian tetap di kategori yang dipilih dan mencakup kedua kelompok. Formulir Pet memakai satu area gulir, termasuk saat papan ketik memperkecil area layar.

Daftar Pet memakai satu kolom di ponsel, dua pada layar menengah dan tiga ketika ruang cukup. Dialog mengikuti panel bawah yang sama, bergulir pada konten panjang dan terpusat pada desktop. Semua pilihan memakai input native, label terlihat, tombol minimal 44 px dan fokus keyboard. Konsep individual/kelompok dan kebijakan kegiatan bersama masih menunggu tinjauan pembimbing PKM.

### Tata letak adaptif

- Di bawah 768 px, layar anggota memakai alur satu kolom dan navigasi bawah selebar ruang yang tersedia, termasuk ponsel lanskap.
- Mulai 768 px, Beranda memakai dua tumpukan mandiri. Habitat dan tindakan berada di kolom utama. Jadwal hari ini, panduan, dan catatan berada di kolom pendamping. Di Profil, ringkasan anggota merentang selebar konten, lalu pengaturan dikelompokkan dalam dua tumpukan. Riwayat konsultasi dan formulir dapat memakai kolom tambahan.
- Mulai 1024 px, navigasi utama berpindah menjadi sidebar tetap. Header, pesan, pengantar, dan composer Tanya Tani memakai pusat dan lebar baca yang sama di area isi setelah sidebar.
- CMS internal memakai sidebar pada layar lebar dan menu yang dapat dibuka serta ditutup dengan keyboard pada layar hingga 860 px. Warna merek tetap sama, tetapi bidang kerja lebih tenang dan padat informasi daripada aplikasi anggota.

Ruang untuk navigasi bawah dan composer Tanya Tani mengikuti tinggi elemen yang sebenarnya, termasuk perubahan ukuran tulisan. Pada ponsel, composer menyambung langsung ke navigasi agar isi tidak terlihat melalui celah di antaranya. Kolom teks tumbuh mengikuti pertanyaan sampai batas tinggi layar, lalu dapat digulir di dalamnya. Ikon daftar CMS tetap berukuran tetap dan berada di tengah; nama, tanggal, serta status diberi ruang terpisah.

Tanya Tani memakai header dan tombol lampiran/kirim yang ringkas dengan nama aksesibel. Kartu sambutan mempertahankan ilustrasi tanaman. Pertanyaan dan foto yang dikirim langsung muncul di percakapan, disusul gelembung tunggu yang menghormati pengurangan gerak. Anggota melihat jawaban dan keterangan singkat jika aplikasi memakai panduan lokal. Rincian penyedia, latensi, dan referensi tersedia di Uji Tanya Tani pada CMS. Anggota yang masuk dapat langsung mengirim pertanyaan atau foto saat AI diaktifkan, termasuk foto dengan jenis yang belum diketahui. CMS mempertahankan uji koneksi manual dan menyediakan percakapan uji yang terpisah dari riwayat anggota.

Rincian perubahan dan hasil pemeriksaan ada di [penyempurnaan responsif V1.1](docs/responsive-refinement-v1.1.md) dan [verifikasi UI responsif](docs/responsive-ui-verification.md).

## Rasa gerak

Halaman publik menampilkan satu lanskap kebun yang memenuhi layar. Judul Virtual Farm bergaris tepi hijau. Tautan Masuk dan Daftar berada di langit dengan bentuk pil. Kangkung dan Sorgum tumbuh di lereng, Ayam Petelur berada di kiri depan, dan Ikan Mas berenang di kolam kanan bawah. Ilustrasi potret dan lanskap menjaga posisi Pet pada beragam ukuran layar. Pada layar lanskap pendek, kedua tautan tampil sejajar. Keempat Pet memakai rig yang sama dengan aplikasi dan mengulang gerak idle. Pengaturan pengurangan gerak menampilkan ilustrasi diam.

Gerakan singkat menegaskan aksi pengguna—merawat, memilih peliharaan, atau membuka konsultasi. Hormati `prefers-reduced-motion`; animasi dekoratif tidak boleh menghalangi isi atau kontrol.

Ayam Petelur bergantian antara gerak tenang dan perilaku alami dalam segmen lima detik. Ayam menoleh kiri dengan pergantian pose kepala, membuka sayap, mengais, mematuk, atau merapikan bulu. Kaki mengikuti perubahan panggul agar pijakan meyakinkan saat membungkuk. Telur, jerami, bayangan, dan wadah berpijak pada adegan. Satu ilustrasi mewakili satu Pet, termasuk kelompok yang tetap berlabel jumlah ekor. Tombol **Elus** memberi respons dekoratif. Animasi Beranda dijeda otomatis saat dialog terbuka. Gerak perawatan mengikuti respons backend. Pratinjau administrator menyediakan simulasi gerak anggota dan inspeksi klip V1, V1.1, dan V1.2 pada ukuran adegan yang dapat diatur.

Lele bergerak di dalam batas habitat kolam. Ekor mengikuti gelombang badan, sirip panjang mengikuti lekuk badan, dan sungut tetap menempel di mulut saat berbelok. Urutan normal dan perlu dirawat memakai segmen lima detik dengan intensitas gerak yang berbeda. Setelah backend mengonfirmasi perawatan, pakan, aliran pergantian air, atau sapuan pembersihan muncul sementara. **Elus** memicu respons virtual yang dekoratif. Ukuran habitat tetap stabil sepanjang gerakan.

Nila mempertahankan siluet badan yang dalam, sisik, dan sirip punggung dari ilustrasi katalog. Gerak menguat dari bagian belakang badan ke ekor. Sirip dada lebih aktif saat Nila berenang di tempat, dan kayuhan ekor melambat saat meluncur. Kondisi perlu dirawat memakai lintasan yang lebih pendek. Pratinjau administrator memakai penanda anatomi Nila untuk menginspeksi lintasan dan kontak pakan.

Ikan Mas mempertahankan sisik keemasan dan dua lobus ekor yang terhubung. Gerak pendek sungut mengikuti bukaan mulut, terutama saat ikan condong ke bagian bawah kolam. Segmen meluncur memberi jeda pada kayuhan besar, sementara sirip dan insang tetap bergerak. Efek pakan, air, dan pembersihan memakai adegan kolam yang sama dengan renang.

Sorgum, Kangkung, dan Sawi bergerak dalam segmen lima detik dengan akar dan media tanam tetap. Gerak daun mengikuti batang Sorgum, tunas Kangkung, dan tangkai dari pangkal rumpun Sawi. Daun yang beririsan memiliki tekstur sendiri hingga sambungan. Respons perawatan dimulai sesudah pencatatan berhasil. Warna dan postur tanaman hanya pulih saat backend mengembalikan kondisi normal.

Selada mempertahankan rumpun yang rapat, dengan gerak paling jelas pada helaian luar dan tepi daun yang berkerut. Pada Melon, gerak cabang diteruskan ke helaian, bunga, dan sulur. Bagian batang penyangga, tangkai buah, dan buah tetap terhubung dengan media tanam sepanjang animasi. Kedua paket menampilkan kondisi layu melalui warna dan postur daun, termasuk saat pengurangan gerak aktif.

Gerak Semangka merambat sepanjang batang mendatar. Buah, tangkai buah, dan pijakannya tetap di media tanam. Pada Cabai, cabang bergerak lebih dulu, lalu buah yang menggantung menyusul dalam busur pendek. Inspeksi admin menyediakan pemilih buah untuk menelusuri sambungan dan lintasan ujung satu buah pada satu waktu. Jumlah tanaman tetap mengikuti catatan Pet.

Pada layar hingga 600 px, semua dialog menjadi panel bawah yang meluncur naik saat dibuka. Pegangan di atas panel dapat ditarik ke bawah untuk menutup; tarikan pendek mengembalikan panel ke posisinya. Isi tetap dapat digulir, dan tarikan pada isi hanya mengambil alih saat posisi gulir berada di atas. Escape, tombol tutup, fokus keyboard, dan preferensi pengurangan gerak tetap didukung. Dialog pada layar lebih lebar tetap berada di tengah.

## Kejujuran produk

Data cuaca contoh, sesi lokal, saran berbasis aturan, dan diagnosis foto simulasi harus diberi label yang jujur sampai penyedia layanan benar-benar tersambung. Jangan menyatakan email terkirim, akun terverifikasi, cuaca langsung, atau AI memeriksa foto tanpa layanan tersebut.

## Pengguna dan navigasi

Fokus penggunaan pada ponsel, termasuk pengguna ibu-ibu yang memerlukan tulisan nyaman, label langsung, dan area sentuh besar. Empat tujuan utama selalu terlihat: Beranda, Jadwal, Tanya Tani, dan Profil. Rawat, Foto kondisi, dan Jadwal mendapat akses yang sama jelasnya di beranda. Tombol kategori Tanaman, Ikan, dan Ayam mengganti kategori tanpa membuat Pet; Pilih Pet membuka daftar budidaya milik anggota.

Gunakan bahasa Indonesia yang singkat dan sopan. Tulisan isi memakai ukuran sekitar 16 px, dapat diperbesar melalui Profil. Kontrol sentuh minimal 44 px. Dialog menahan fokus, dapat ditutup dengan Escape, dan mengembalikan fokus ke pembukanya.

## Aset dan komposisi

Tanaman harus dikenali jenisnya dan tidak diberi mata, hidung, atau wajah. Hewan memakai proporsi alami tanpa topi atau aksesori. Pertahankan ilustrasi spesies yang transparan. Habitat bersama memakai tanah beige untuk Tanaman, air tawar terang untuk Ikan, dan pekarangan terang untuk Ayam. Detail lingkungan diredupkan pada layer latar agar Pet tetap jelas. Tiga kartu aksi beranda memakai ikon garis hijau berbentuk penyiram tanaman, kamera, dan kalender; ikon tidak menggantikan label.

ENERGY 2 / RHYTHM 2 / MOTION 1. Warna daun, terakota, dan ilustrasi spesies memberi suasana kebun. Spesies menjadi fokus kartu habitat dan tiga tindakan utama dikelompokkan setara. Jadwal dan catatan mendapat ruang sesuai isinya. Gerak antarmuka memakai respons singkat saat hover atau tekan. Ayam bergerak cukup jelas untuk dilihat di ponsel dan siklus napasnya tetap tenang.

Ikon garis dipakai untuk mengenali tindakan dan tujuan navigasi. Latar krem di atas ilustrasi menjaga kontras nama spesies. Sorgum, Kangkung, dan Sawi berstatus layu ditampilkan dengan daun yang turun dan warna yang lebih redup, termasuk saat pengurangan gerak aktif. Tampilan ini mengikuti indikator perawatan virtual. Sudut bundar menyatukan elemen yang disentuh; lingkaran hanya untuk ikon kecil, bukan seluruh komponen.

Latar Beranda mengikuti lima fase waktu perangkat, dari pagi, siang, sore, senja, hingga malam dengan bulan purnama dekoratif. Langit memudar ke krem. Tanggal Indonesia menggantikan judul Kebun hari ini. Nama aplikasi, subtitle, sapaan, dan tanggal tampil langsung di atas langit. Teks memakai hijau pekat pada pagi hingga senja dan putih gading saat malam. Tepi tipis pada teks malam menjaga keterbacaan ketika awan atau bulan berada di belakang huruf. Kartu, navigasi, form, dan tekstur Pet mempertahankan pencahayaan terang.

Ilustrasi Pet utama dapat disentuh atau diaktifkan dengan keyboard untuk interaksi Elus. Tombol kondisi dan Informasi Pet membuka detail, termasuk kontrol jeda animasi per Pet. Bubble emoji sesekali menyampaikan ekspresi dekoratif melalui state umum atau interaksi yang tersedia. Posisi anchor mengikuti ruang adegan, tanpa mengubah anatomi Pet. Detail implementasi dan bukti pemeriksaan ada di [Phase 9A](docs/ui-refinement/phase-9a.md).

Phase 9B memudarkan tepi atas dan bawah latar habitat ke permukaan kartu. Adegan memberi ruang untuk pose utuh dan prop perawatan dengan ilustrasi berukuran terkendali. Di Jadwal, waktu setempat, asal jadwal, dan jenis kegiatan terlihat pada kartu. Rekomendasi ditinjau di rencana masing-masing Pet dan membutuhkan konfirmasi anggota. Perawatan langsung yang memenuhi syarat memiliki tombol pencatatan. Hasil pemeriksaan menunggu Phase 9C. Pengaturan zona di Profil berlaku sebagai pilihan awal untuk jadwal baru. Lihat [Phase 9B](docs/ui-refinement/phase-9b.md).

Pada Phase 9C, Beranda menampilkan satu kondisi dari server beserta alasan terpenting. Detail Pet memisahkan kebutuhan terkini, kegiatan berikutnya, dan keteraturan 14 hari. Kartu Jadwal membedakan tugas bertanggal, definisi, dan rencana rekomendasi. Dialog perawatan mencatat tindakan yang sudah dilakukan atau hasil pemeriksaan. Warna, pose, dan ekspresi membantu membaca kondisi. Teks tetap menjadi rujukan untuk kebutuhan yang perlu dicatat. [UI Phase 9C](docs/ui-refinement/phase-9c.md)

Phase 9D menempatkan strip minggu dan tanggal terpilih di awal Jadwal. Kalender bulanan menggunakan panel yang sama dengan formulir Pet. Urutan waktu, progres harian, dan label zona menunjukkan apa yang perlu dicatat. Pada desktop kalender dan progres berada di samping linimasa. Pengelolaan definisi berulang berada dalam panel tersendiri. Bel Beranda menampilkan jumlah pengingat aktif yang belum dibaca. Kotak masuk memakai permukaan terang dengan aksen hijau dan label teks untuk keadaan belum dibaca. [UI Phase 9D](docs/ui-refinement/phase-9d.md)

Phase 9E menempatkan ringkasan Cuaca Tani di Panduan & catatan sehingga Pet tetap menjadi fokus Beranda. Panel Cuaca Tani menempatkan suhu model di awal, prakiraan per jam pada strip yang bisa digulir, dan daftar hari setelah detail cuaca. Ikon garis membantu membaca kondisi dan selalu disertai nama. Aksen hijau menandai tindakan, warna langit mengikuti waktu dan cuaca, serta permukaan aplikasi tetap terang. Pemilih lokasi memakai konfirmasi dan dapat dibuka dari Profil atau Cuaca Tani. [UI Phase 9E](docs/ui-refinement/phase-9e.md)

Phase 9F menempatkan Panduan di samping lonceng Beranda dan menyediakan akses yang sama melalui Profil. Bayangan satu layar mengarahkan perhatian ke potongan transparan membulat. Gelembung gading dengan tombol hijau mengikuti target semantik di halaman dan panel bawah. Teks mengikuti ukuran pilihan anggota. Pada layar pendek, anggota dapat menggulir isi gelembung sementara kontrol langkah tetap terjangkau. Perpindahan langkah mengikuti preferensi pengurangan gerak perangkat. [UI Phase 9F](docs/ui-refinement/phase-9f.md)

Phase 9G memakai kartu dan dialog Profil untuk pemasangan serta notifikasi perangkat. Pengingat perawatan mengatur akun, sedangkan daftar perangkat mengatur langganan satu per satu. Label menampilkan izin, status langganan, dan ketersediaan pengiriman. Shell tanpa sambungan dan mode terpasang memakai warna terang serta area aman perangkat. [UI Phase 9G](docs/ui-refinement/phase-9g.md)

Tutorial Budidaya memakai ilustrasi katalog pada daftar. Pemutar menempatkan demonstrasi di atas instruksi pada ponsel dan di sampingnya ketika ruang mencukupi. Warna hijau menunjukkan posisi belajar, sedangkan warna tanah dan naungan lembut menjaga fokus pada tindakan. Kontrol pemutaran, navigasi, dan ringkasan langkah dapat dijangkau dengan keyboard. Pengaturan kurangi gerak menampilkan cuplikan diam dari adegan yang sama. [Phase 11A](docs/phase-11a-cultivation-tutorials.md)
