# Phase 10E · Tanya Tani dan Uji Tanya Tani

Pesan dan pratinjau foto muncul segera setelah anggota mengirim pertanyaan. Gelembung tunggu mengikuti kondisi unggahan atau pemrosesan jawaban. Penyelesaian memakai riwayat server dan mencocokkan UUID permintaan. Draf yang diketik saat menunggu tetap ada. Untuk pertanyaan yang belum terkonfirmasi, gunakan **Coba lagi**. Untuk pertanyaan yang tersimpan, gunakan **Lanjutkan**. Saat API memberi `CHAT_PENDING`, aplikasi membaca status percakapan secara terbatas dan mempertahankan UUID untuk pemulihan.

Sapaan singkat ditambahkan ke jawaban pertama yang berhasil menurut riwayat server. Backend memakai zona waktu budidaya anggota dan menggunakan Asia/Jakarta sebagai cadangan. Sapaan ikut tersimpan bersama jawaban. Jawaban lanjutan mengikuti konteks tanpa sapaan otomatis. Full RAG dan Gemini memakai panduan gaya yang sama, termasuk jawaban langsung, paragraf singkat, dan pertanyaan balik yang spesifik. Jenis budidaya adalah subjek konsultasi. Penyedia tidak menerima nama anggota untuk sapaan, dan tidak ada panggilan AI tambahan untuk menyusun salam.

## Konfigurasi

Pertahankan kunci Aiones dan Gemini, model Gemini, serta strategi utama yang sudah dipilih. Phase 10E menggunakan `AI_PRIMARY_PROVIDER=rag`, `AI_FALLBACK_PROVIDER=gemini`, `AI_LOCAL_FALLBACK_ENABLED=true`, `RAG_ENABLED=true`, dan `RAG_MODE=full_first` pada konfigurasi pilot.

```dotenv
RAG_MEMBER_SHOW_STATUS=false
RAG_MEMBER_SHOW_LATENCY=false
RAG_MEMBER_SHOW_SOURCES=false
RAG_ADMIN_SHOW_STATUS=true
RAG_ADMIN_SHOW_LATENCY=true
RAG_ADMIN_SHOW_SOURCES=true
```

Mulai ulang backend setelah mengubah flag. Flag anggota berlaku pada serialisasi API dan riwayat yang ditampilkan. Metadata yang ada tetap tersimpan di `rag_metadata_json`. Flag admin berlaku pada rincian jawaban di playground. Jika flag admin baru belum diatur, admin memakai nilai `RAG_SHOW_STATUS`, `RAG_SHOW_LATENCY`, dan `RAG_SHOW_SOURCES` yang lama. Flag lama tidak mengaktifkan rincian anggota. Diagnostik koneksi infrastruktur di **Pengaturan** tetap tersedia bagi admin.

## Uji Tanya Tani

1. Masuk sebagai admin dan buka **Uji Tanya Tani** di `/admin/ai-playground`.
2. Biarkan mode **Ikuti konfigurasi aplikasi** untuk menguji urutan anggota. Untuk pengujian terpisah, pilih Full RAG saja, Hybrid RAG, Gemini tanpa RAG, atau panduan lokal. Mode terpisah berlaku pada satu pesan. Hybrid terisolasi melaporkan kekurangan rujukan jika pencarian tidak menghasilkan konteks yang dapat dipakai.
3. Gunakan data contoh dan centang persetujuan untuk bahan yang akan diproses layanan eksternal. Coba pertanyaan kode dan versi panduan kangkung, lalu tanyakan komposisi medianya. Coba lele serta dokumen semangka yang belum ada di pilot.
4. Uji satu foto contoh JPEG, PNG, atau WebP, maksimal 5 MB. Foto diproses di memori. Aiones hanya menerima teks, sedangkan Gemini dapat menerima foto dan cuplikan dalam satu permintaan. Foto tanpa keterangan bermakna atau jenis yang tersedia memakai jalur multimodal langsung.
5. Buka rincian jalur, waktu, dan referensi pada hasil uji. Skor pencarian adalah sinyal relevansi. Referensi dapat dilaporkan penyedia, disertakan sebagai konteks, atau benar-benar ditandai Gemini. Pemilihan cuplikan dan perujukan Gemini dicatat terpisah.

Backend membatasi playground per admin, satu permintaan eksternal playground aktif per proses, dan berbagi kapasitas dengan konsultasi anggota. Ketika kapasitas lebih dari satu, satu slot dicadangkan untuk anggota. Percakapan uji bersifat sementara di memori dan terikat pada sesi admin. Percakapan dapat hilang saat halaman dimuat ulang, setelah logout, setelah 30 menit tidak aktif, atau setelah restart. Playground tidak menulis percakapan, Pet, jadwal, poin, maupun notifikasi anggota.

## Pengukuran 3 Desember 2026 WIB

Delapan permintaan HTTP playground memakai penyedia live melalui sesi admin fixture di loopback. Satu uji tambahan memakai halaman CMS di Chromium pada lebar 390 px dengan sesi fixture dan penyedia live. Semua angka pada tabel dalam milidetik. Kolom pencarian Aiones pada cache hit berasal dari permintaan yang mengisi cache.

| Kasus | Hasil | Full RAG | Pencarian backend / Aiones | Seleksi | Gemini | Total AI | HTTP | Cache |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: | --- |
| Kode kangkung | Hybrid | 2.079, timeout | 1.879 / 1.466 | 5 | 786 | 4.755 | 5.066 | Miss |
| Media tanam lanjutan | Hybrid | 2.034, timeout | 2.089 / 1.592 | 5 | 832 | 4.961 | 4.973 | Miss |
| Kualitas air lele | Hybrid | Sirkuit terbuka | 2.122 / 1.901 | 25 | 752 | 2.901 | 2.912 | Miss |
| Referensi semangka | Hybrid terisolasi, referensi tidak relevan | — | 1.131 / 1.040 | <1 | — | 1.132 | 1.141 | Miss |
| Kangkung, cache dingin | Hybrid terisolasi | — | 1.401 / 1.327 | 2 | 1.061 | 2.465 | 2.473 | Miss |
| Kangkung, cache hangat | Hybrid terisolasi | — | <1 / 1.327 | 4 | 1.416 | 1.420 | 1.428 | Hit |
| Kelembapan media | Gemini terisolasi | — | — | — | 1.354 | 1.355 | 1.361 | — |
| Ilustrasi kangkung | Hybrid multimodal | — | 1.134 / 978 | 2 | 2.112 | 3.249 | 4.044 | — |

Uji browser anggota dengan API fixture menampilkan pesan keluar dan gelembung tunggu dalam **18–43 ms** (n=3). Pada uji browser CMS dengan penyedia live (n=1), keduanya muncul dalam **19 ms**, lalu jawaban Hybrid tampil setelah **5.214 ms**. Percobaan Full RAG menghabiskan 2.132 ms, pencarian 2.075 ms, seleksi 4 ms, dan Gemini 730 ms. Rute keseluruhan masih dipengaruhi timeout Full RAG, waktu pencarian, dan generasi Gemini. Pada uji foto, interval antara total AI dan total HTTP juga mencakup unggahan dan konversi WebP.

Kode `KB-T02` dan versi `0.1-pilot` ditemukan. Jawaban lanjutan tetap memakai rujukan kangkung tanpa sapaan berulang. Hasil lele memakai rujukan lele, dan uji Hybrid terisolasi untuk dokumen semangka berhenti ketika rujukan tidak tersedia. Jalur sukses Full RAG terverifikasi dengan mock. Uji live tetap mengalami timeout, sehingga penyebab panggilan saat pengujian belum terkonfirmasi. Full RAG First dan batas waktu bawaan tetap dipertahankan.

## Jadwal dan kompatibilitas MySQL

Ikuti [instruksi perbaikan manual](database/10e-schedule-repair.md). Uji terisolasi mengonfirmasi hasil akhir siap untuk Phase 9B, 9C, 9D, dan penyimpanan/dependensi Web Push Phase 9G. Aplikasi tetap menampilkan pesan yang sesuai jika kontrak live masih bermasalah.

## Phase 10F

Gunakan pertanyaan pilot per spesies, pertanyaan lanjutan, dan pertanyaan tanpa rujukan untuk menilai setiap dokumen baru. Catat versi, sumber, dan validasi pertanian dalam katalog pengetahuan. Cakupan pilot saat ini terbatas pada kangkung, lele, dan ayam petelur.
