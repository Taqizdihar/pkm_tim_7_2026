# Phase 11B · Pengetahuan lokal dan ketahanan Tanya Tani

Tanya Tani sudah menyimpan percakapan dan metadata jawaban melalui backend. Router sebelumnya menjalankan Full RAG atau Hybrid RAG, memakai Gemini untuk foto, dan menyediakan jawaban lokal berbasis aturan. Phase 11B memakai jalur itu untuk memberikan cuplikan dari basis pengetahuan Dewi Sri kepada Gemini dan untuk menyusun jawaban beraturan ketika model tidak tersedia.

## Urutan penyedia

| Jalur | Pencarian | Pembuat jawaban |
| --- | --- | --- |
| Full RAG | Aiones | Aiones |
| External Hybrid RAG | Aiones | Gemini |
| Local RAG | Indeks leksikal Dewi Sri | Gemini |
| Gemini Standalone | Tanpa cuplikan pengetahuan | Gemini |
| Local Fallback | Indeks lokal bila relevan | Backend, dengan kutipan terpilih atau panduan umum |

`full_first` tetap mode bawaan saat jalur Aiones diaktifkan. `hybrid_first` melewati Full RAG. `local_first` mencoba Local RAG sebelum Aiones, lalu tetap memakai jalur yang sesuai jika pencarian lokal tidak memadai. `gemini_only` melewati kedua pencarian saat meminta Gemini. Tombol diagnostik Gemini murni hanya memakai Gemini. Flag lama untuk fallback, kredensial, pemutus sirkuit, dan failover kunci tetap berlaku.

Timeout, HTTP 401/403/429/5xx termasuk 524, respons cacat, hasil kosong, dan referensi yang tidak relevan dapat memicu perpindahan jalur. Penolakan keamanan menghentikan jalur. Budget total tetap mengikuti `AI_TOTAL_TIMEOUT_MS`, dengan cadangan untuk Gemini dan panduan lokal. Satu permintaan tidak mengulang Gemini setelah percobaan sebelumnya gagal di tingkat penyedia. Failover kunci yang sudah ada tetap terjadi di dalam percobaan Gemini.

Foto dikirim hanya ke Gemini. Aiones dan indeks lokal memakai pertanyaan teks serta jenis yang dapat diandalkan. Foto tanpa teks bermakna atau jenis yang diketahui dapat langsung diteruskan ke Gemini. Ketika Gemini gagal, anggota mendapat keterangan bahwa foto belum dianalisis dan diminta menjelaskan gejalanya.

## Korpus dan peninjauan

Arsip `Dewi_Sri_KB_V1.0_TXT_Audited.zip` berisi **30 dari 30** TXT yang diharapkan. Semua disalin byte demi byte ke `backend/knowledge/documents/v1/`. Manifest mencatat kode dan SHA-256. Pemeriksaan menemukan nol berkas hilang, duplikat, Pilot V0.1, atau TXT yang ditolak. Isi sumber memakai status draf terkurasi yang menunggu tinjauan lokal. Manifest, integritas, dan pencarian diuji tanpa mengubah Aiones.

Indeks dasar memuat **41 dokumen dan 279 potongan**. Selain 30 TXT, ada tujuh dokumen tutorial tanaman serta empat panduan tertulis ikan dan ayam dari paket kanonis Phase 11A. Indeks mengambil instruksi, tips, metode, dan rujukan. `GROW_GUIDES` tetap dipakai sebagai panduan cadangan lama. Gambar, rig, dan naskah evaluasi tidak masuk indeks.

Panduan CMS bergantung pada status terbit panduan, status terbit spesies, dan seluruh rantai kategori aktif. Perubahan panduan, spesies, atau kategori membatalkan hasil indeks CMS lama setelah transaksi CMS berhasil. Setiap proses memeriksa ulang sumber dinamis setelah paling lama 60 detik ketika ada aktivitas. Kegagalan membaca MySQL membiarkan indeks bundel tersedia. Batas indeks CMS adalah 100 dokumen dan 250.000 karakter yang diterima, dengan dokumen melebihi anggaran dilewati secara utuh.

Basis data pengembangan yang diperiksa menghasilkan nol panduan tambahan yang memenuhi syarat. Pengujian pada skema MySQL 8.0.30 terisolasi memverifikasi panduan terbit ikut terbaca dan draf, arsip, serta panduan di bawah kategori nonaktif tersaring.

**Cakupan penuh** berarti terdapat dokumen dasar budidaya dan dokumen pengamatan gejala. Dosis, diagnosis, dan metode khusus di luar cakupan sumber tetap memerlukan pemeriksaan lapangan.

| Jenis | Cakupan dasar | Batas utama |
| --- | --- | --- |
| Sorgum | Penuh · KB-T01A/B | Sorgum pangan skala kecil. Sorgum pakan dan nira perlu materi khusus |
| Kangkung | Penuh · KB-T02A/B | Kangkung darat. Budidaya air sebagai pembanding |
| Sawi | Penuh · KB-T03A/B | Caisim di tanah dan wadah. Pakcoy sebagai pembanding |
| Selada | Penuh · KB-T04A/B | Tanah dan hidroponik dibedakan. Diagnosa tipburn memerlukan pengamatan |
| Melon | Penuh · KB-T05A/B | Tanah, pot, dan pilihan rambatan. Tanda matang bergantung varietas |
| Semangka | Penuh · KB-T06A/B | Sulur di bedengan. Perlakuan benih dan penyerbukan bergantung varietas |
| Cabai | Penuh · KB-T07A/B | Cabai merah dan rawit. Daun keriting memiliki beberapa kemungkinan |
| Lele | Penuh · KB-I01A/B | Sistem kolam berbeda. Penanganan air dan gejala mengikuti kondisi terukur |
| Nila | Penuh · KB-I02A/B | Bioflok dan kolam biasa dibedakan |
| Ikan mas | Penuh · KB-I03A/B | Ikan mas konsumsi. Gejala berat memerlukan petugas kesehatan ikan |
| Ayam petelur | Penuh · KB-A01A/B | Kelompok kecil. Pakan mengikuti fase dan gejala berat memerlukan dokter hewan |

Dokumen KB-G01–KB-G05 mencakup topik lintas jenis, cuaca, pengendalian hama, air ikan, dan indikator Pet virtual. KB-V01–KB-V03 membantu pengamatan visual awal dan pencatatan. Bagian tersebut mendukung interpretasi, termasuk status Terawat yang berasal dari catatan aplikasi.

## Cara pencarian

- Pembaca TXT memakai metadata header, bagian Markdown, dan daftar rujukan. Setiap potongan menyimpan identitas dokumen, versi, sumber, spesies, metode, bagian, status validasi, dan ID rujukan yang muncul.
- Bagian pendek dan FAQ dipertahankan. Bagian panjang dipecah pada paragraf dengan sasaran maksimal sekitar 540 kata dan paling banyak 75 kata tumpang tindih bila paragraf batas memungkinkan. Isi duplikat disaring. Kode yang tidak berubah menghasilkan ID potongan yang sama.
- BM25 memakai bentuk kata Indonesia yang dinormalisasi, padanan ejaan, dorongan judul dan heading, serta konsistensi spesies dan metode. Istilah seperti *tidak*, *jangan*, *belum*, dan *tanpa* tetap dipertahankan. Penyebutan spesies di pertanyaan mengalahkan pilihan Pet. Jika perlu, pencarian mengambil spesies dari salah satu dari tiga pesan anggota terakhir.
- Kode dan versi harus cocok. Jumlah kandidat, istilah budidaya yang cocok, cakupan perbandingan, dan dukungan bagian menentukan apakah konteks cukup. Skor adalah urutan relevansi leksikal. Pertanyaan gejala tanpa rincian mengutamakan pengamatan dan penelusuran sebelum dugaan khusus.
- Pemilih konteks mengambil cuplikan utuh yang muat dalam budget dan membuang bagian yang tumpang tindih. Gemini menerima JSON rujukan sebagai data yang tidak tepercaya. Kutipan keluaran dibatasi pada ID yang memang diberikan. Jawaban tanpa Gemini memilih paragraf utuh dari sumber, mempertahankan batas pemakaian, dan meminta rincian atau menyarankan bantuan bila sesuai.

Indeks berada di memori dan dipakai ulang. Tidak ada cache kueri lintas pengguna. Muatan indeks berasal dari bundel dan panduan CMS yang lolos validasi, tanpa foto, profil, percakapan, atau berkas lingkungan. `rag_metadata_json` menyimpan mode, sumber yang dipakai, ID korelasi, penyedia generasi, alasan fallback, versi indeks, dan latensi. Respons anggota mengikuti flag tampilan lama. **Phase 11B tidak memerlukan SQL tambahan.**

## Konfigurasi dan operasi

| Variabel opsional | Bawaan |
| --- | --- |
| `LOCAL_KB_ENABLED` | `true` |
| `LOCAL_KB_DIRECTORY` | `knowledge/documents/v1` |
| `LOCAL_KB_TOP_K` | `8` |
| `LOCAL_KB_MAX_EXCERPTS` | `5` |
| `LOCAL_KB_MAX_CONTEXT_CHARS` | `12000` |
| `LOCAL_KB_RETRIEVAL_TIMEOUT_MS` | `150` |
| `LOCAL_KB_INCLUDE_TUTORIALS` | `true` |
| `LOCAL_KB_INCLUDE_CMS_GUIDES` | `true` |

Path relatif mengikuti akar backend, lalu akar build yang memuat salinan aset. Build menyalin TXT terdaftar dan manifest ke `backend/dist/knowledge/`. File produksi bisa dipasang sebagai hanya-baca. Frontend hanya membundel materi yang memang diperlukan aplikasi, seperti tutorial yang sudah ada. TXT Phase 10F tetap di artefak backend. Semua variabel ini opsional.

Untuk merilis korpus baru, tinjau TXT, tempatkan versi yang diaudit di direktori pengetahuan backend, dan perbarui manifest dengan kode serta SHA-256. Sesuaikan path bawaan dan tahap penyalinan build jika struktur direktori berubah. Bangun kembali backend dan periksa versi, jumlah potongan, dan dokumen yang dilewati di CMS. Perubahan berkas bundel berlaku setelah backend dimulai ulang. Perubahan panduan CMS dapat terlihat tanpa restart.

Di `/admin/ai-playground`, pilih konfigurasi aplikasi atau salah satu dari lima strategi terisolasi. Bagian **Pengetahuan lokal → Periksa indeks dan cuplikan** memberi informasi korpus, daftar sumber, cakupan, alasan penolakan, dan tombol **Cari saja**. Pencarian read-only memakai indeks lokal dan tidak memakai kuota model. API pemeriksaan berada pada `GET /api/v1/admin/ai/playground/knowledge` dan `POST /api/v1/admin/ai/playground/knowledge/search` di balik sesi admin dan proteksi CSRF.

## Pertanyaan uji di CMS

| Pertanyaan | Bagian sumber yang diharapkan |
| --- | --- |
| Bagaimana cara menanam sorgum dari benih? | KB-T01A, tanam dan pertumbuhan awal |
| Bagaimana menyiapkan media tanam kangkung dalam polybag? | KB-T02A dan KB-G01, media wadah dan drainase |
| Kapan saya perlu menyiram tanaman sawi? | KB-T03A, air dan hara selama pembesaran daun |
| Mengapa daun selada bisa rusak di bagian tepinya? | KB-T04B, tepi daun muda dan faktor penyebab |
| Bagaimana cara merawat melon yang mulai berbuah? | KB-T05A, penyerbukan dan buah mulai jadi |
| Apa yang harus diperiksa sebelum memanen semangka? | KB-T06A, tanda matang dan penanganan hasil |
| Mengapa daun cabai bisa keriting? | KB-T07B dan KB-V01, gejala pucuk dan pemeriksaan |
| Apa saja yang perlu diperiksa pada kualitas air kolam lele? | KB-I01A dan KB-G04, oksigen, limbah, air dan sanitasi |
| Bagaimana merawat ikan nila di kolam? | KB-I02A, persiapan, pakan dan kualitas air |
| Apa yang perlu dilakukan apabila ikan mas menunjukkan tanda sakit? | KB-I03B, pembanding, mutu air, dan data sebelum meminta bantuan |
| Apakah ayam petelur perlu air minum sepanjang hari? | KB-A01A, akses minum dan pakan sesuai fase |
| Apakah Pet berstatus Terawat berarti tanaman asli pasti sehat? | KB-G05, arti indikator virtual dan pengamatan fisik |

Mulai dengan **Cari saja**, lalu ulangi satu pertanyaan yang sama menggunakan **Local RAG + Gemini** dan **Local Fallback tanpa AI**. Untuk foto, uji satu contoh dengan spesies dipilih dan satu tanpa keterangan. Panel sumber menunjukkan apa yang ditemukan atau dikirim. Jalur Aiones untuk produksi masih memerlukan verifikasi langsung terpisah. Uji Phase 11B memakai penyedia simulasi dan tidak menjalankan evaluasi menyeluruh Phase 10G.

## Pengukuran

`npm --prefix backend run knowledge:measure` mengukur indeks tanpa sumber CMS, dengan 600 pencarian hangat dari 12 pertanyaan dan 10 permintaan fallback tiruan. Setiap penyedia tiruan menunggu 25 ms. Angka ini mengukur perangkat pengembangan, tanpa latensi layanan eksternal.

Hasil pengukuran lokal mencatat 338.242 byte untuk TXT dan manifest, 1.732.175 byte perkiraan indeks, pemuatan 564,5 ms, pembangunan indeks 233,2 ms, pencarian p50 1,77 ms dan p95 15,57 ms. Penyusunan konteks p50 0,95 ms dan p95 12,91 ms. Fallback dari Full RAG dan pencarian Aiones ke Local RAG mencatat p50 107,67 ms dan p95 257,86 ms.

Build backend menambah 391.554 byte pada `dist` dibandingkan Phase 11A, dari 498.296 menjadi 889.850 byte sebelum kompresi. Indeks berhasil dimuat dari paket `dist` yang berdiri sendiri. Hasil build frontend memuat nol TXT Phase 10F.
