# Phase 10D · Integrasi Aiones dan Gemini

Untuk konfigurasi visibilitas anggota dan admin saat ini, lihat [Phase 10E](phase-10e-ai-playground-and-consultation-refinement.md).

Setiap konsultasi menyimpan satu jawaban akhir. Tanya Tani menampilkan jalur yang menghasilkan jawaban, waktu pemrosesan, dan sumber yang tersedia. Basis pengetahuan pilot `kb_dewi_sri` memuat panduan kangkung, lele, dan ayam petelur serta satu dokumen informasi proyek. Panduan pilot masih menunggu validasi pertanian akhir.

## Aktivasi

Pertahankan `GEMINI_API_KEY`, `GEMINI_API_KEY_FALLBACK`, dan `GEMINI_MODEL` yang telah dikonfigurasi. Simpan `RAG_API_KEY` di `backend/.env`. Terapkan pengaturan berikut dan mulai ulang backend.

```dotenv
AI_ENABLED=true
AI_EXTERNAL_MODE=demo
AI_PRIMARY_PROVIDER=rag
AI_FALLBACK_PROVIDER=gemini
AI_LOCAL_FALLBACK_ENABLED=true
RAG_ENABLED=true
RAG_MODE=full_first
RAG_API_URL=https://rag.aiones.app/api/v1
RAG_KNOWLEDGE_BASE_ID=kb_dewi_sri
```

Gunakan `RAG_MODE=hybrid_first` untuk memulai teks dari pencarian Aiones. Gunakan `RAG_MODE=gemini_only` untuk menghentikan semua panggilan Aiones, termasuk uji CMS, atau pulihkan konfigurasi awal dengan `AI_PRIMARY_PROVIDER=gemini`, `AI_FALLBACK_PROVIDER=local`, dan `RAG_ENABLED=false`. Mulai ulang backend setiap kali konfigurasi berubah. Semua opsi dan nilai bawaan tercantum di [contoh environment backend](../backend/.env.example).

## Urutan pemrosesan

```mermaid
flowchart TD
    Q[Pertanyaan teks] -->|Full First| F[Aiones Full RAG]
    F -->|Jawaban valid| A[Jawaban Aiones]
    F -->|Gagal dan Hybrid diizinkan| R[Pencarian Aiones dan pemilihan konteks]
    F -->|Gagal dan langsung ke Gemini| G[Gemini tanpa referensi]
    Q -->|Hybrid First| R
    Q -->|Gemini Only| G
    P[Foto dengan keterangan atau jenis] --> R
    P -->|Konteks teks tidak cukup| G
    R -->|Cuplikan relevan| H[Gemini dengan referensi dan foto bila ada]
    R -->|Gagal atau referensi tidak relevan| G
    H -->|Gemini gagal| L[Panduan lokal]
    G -->|Gemini gagal| L
```

- `AI_ENABLED=true` dan `AI_EXTERNAL_MODE=demo` diperlukan untuk panggilan eksternal. Aiones ikut rute anggota jika `AI_PRIMARY_PROVIDER=rag`, `RAG_ENABLED=true`, dan mode Full First atau Hybrid First. `AI_PRIMARY_PROVIDER=local` mencoba panduan lokal terlebih dahulu jika tersedia.
- `RAG_FALLBACK_TO_HYBRID` mengatur transisi dari Full RAG yang gagal. Hybrid First dan pencarian untuk foto adalah jalur awal. `RAG_FALLBACK_TO_GEMINI` mengatur peralihan dari tahap Aiones ke Gemini tanpa cuplikan. Jika tidak ada masukan yang sesuai untuk Aiones, Gemini dapat menjadi satu-satunya jalur eksternal, misalnya untuk foto tanpa keterangan atau jenis. `AI_LOCAL_FALLBACK_ENABLED` mengatur ketersediaan panduan lokal. Kegagalan Gemini dalam Hybrid langsung menuju panduan lokal bila tersedia.
- Gemini mempertahankan kebijakan kunci utama dan cadangan. Respons pembatasan kuota berlaku pada penyedia dan tidak memicu pergantian kunci. Penolakan keamanan menghentikan alur. Panduan lokal menjelaskan jika foto belum dianalisis.
- Full RAG dan pencarian memiliki pemutus sirkuit terpisah. Bawaan dua kegagalan dan 60 detik jeda, dengan satu percobaan saat jeda habis. Pembatasan kuota dapat membuka sirkuit lebih cepat. Gemini memakai masa jeda kredensial/kuota sendiri. Pencarian tanpa cuplikan relevan dianggap respons layanan yang selesai.
- Batas waktu awal 2.000 ms untuk Full RAG, 2.200 ms untuk pencarian, dan 20.000 ms per permintaan Gemini. Anggaran AI bersama 30.000 ms menyisakan waktu bagi fallback yang memenuhi syarat. Latensi yang terlihat di pesan hanya mengukur tahap AI. Endpoint pengiriman pesan juga melaporkan waktu backend dalam `Server-Timing`, termasuk pengambilan konteks dan penyimpanan.

## Kontrak dan provenance

Kedua endpoint dipanggil di origin HTTPS `rag.aiones.app` dengan header Bearer dari environment backend. Pengalihan HTTP ditolak. Contoh permintaan pencarian yang telah diverifikasi dapat dikirim tanpa daftar ID dokumen.

```http
POST /api/v1/search
Content-Type: application/json
Authorization: Bearer <server-only>

{"knowledge_base_id":"kb_dewi_sri","query":"Bagaimana cara merawat kangkung darat?","top_k":10}
```

Full RAG menerima `knowledge_base_id` dan `query` pada `POST /api/v1/query`. Adapter memeriksa `data.answer` dan mengabaikan format sumber yang tidak dikenali. Bentuk lengkap respons sukses Full RAG masih perlu dikonfirmasi dari layanan live. Pencarian memvalidasi `data.results` dan membedakan waktu `retrieval_ms` yang dilaporkan Aiones dari durasi jaringan yang diukur backend.

Pencarian memprioritaskan jenis yang disebut anggota atau terkait percakapan. Dokumen proyek disaring untuk pertanyaan budidaya. Cuplikan dibatasi hingga empat dan 6.000 karakter JSON secara bawaan. Gemini menerima cuplikan sebagai rujukan yang tidak tepercaya. Daftar referensi menunjukkan nama dokumen yang dilaporkan Aiones, disertakan sebagai konteks, atau ditandai Gemini dengan ID rujukan yang valid. Label rujukan Gemini tidak memverifikasi kebenaran setiap klaim.

Cache LRU dalam memori menyimpan hasil yang menyediakan konteks relevan untuk pertanyaan umum yang memenuhi syarat. Identitas cache mencakup lingkup akun, basis pengetahuan, kueri normal, pilihan jenis, dan pengaturan pencarian. Bawaan 200 entri selama 300 detik. Foto, percakapan lanjutan, hasil tanpa konteks yang bisa dipakai, dan jawaban Gemini tidak masuk cache. Pada hit, durasi pencarian menunjukkan akses cache dan waktu Aiones tetap berasal dari permintaan asal.

Keterangan yang dikirim ke Aiones terbatas pada pertanyaan yang sudah disaring dan jenis yang relevan. Gemini dapat menerima riwayat percakapan milik anggota, konteks cuaca yang dipilih, dan gambar WebP yang lolos validasi. Hindari memasukkan informasi sensitif ke pertanyaan atau foto. `rag_metadata_json` menyimpan asal jawaban, status tahap, latensi, dan nama rujukan. Lease dan UUID permintaan menjaga penyimpanan tetap satu jawaban per giliran. Riwayat lama masih dapat dibuka. MySQL lokal memiliki kolom JSON yang diperlukan dan Phase 10D tidak memerlukan migrasi.

## Uji manual

1. Masuk sebagai admin dan buka **Pengaturan → Integrasi AI & RAG**. Jalankan **Uji Full RAG**, **Uji Retrieval Aiones**, **Uji Hybrid RAG**, dan **Uji Gemini** sesuai kebutuhan. Batas gabungan dua uji per admin per menit. Membuka halaman hanya membaca status.
2. Masuk sebagai anggota. Tanyakan kode/versi panduan kangkung, komposisi media tanamnya, kualitas air lele, atau kebutuhan air ayam petelur. Coba pertanyaan lanjutan tentang daun kangkung menguning dan dokumen semangka yang belum tersedia.
3. Kirim gambar demonstrasi yang boleh diproses Gemini. Perhatikan label hasil foto dan asal jawaban. Muat ulang atau masuk kembali dan buka **Riwayat** untuk memeriksa metadata yang tersimpan.
4. Gunakan `RAG_SHOW_STATUS`, `RAG_SHOW_LATENCY`, dan `RAG_SHOW_SOURCES` untuk mengatur detail yang tampil pada jawaban baru dan historis. Mulai ulang backend untuk menerapkan perubahan dan muat ulang aplikasi.

## Hasil pengukuran live

Pengukuran 3 Desember 2026 WIB melalui layanan AI backend dengan konfigurasi sementara di proses pengujian. Angka dalam milidetik. Kolom Aiones pada baris cache hit mencatat durasi historis dari proses pencarian awal. Durasi HTTP anggota, penyimpanan MySQL, dan waktu render browser tidak termasuk dalam pengukuran berikut.

| Kasus | Mode hasil | Full RAG | Pencarian backend | Pencarian Aiones | Gemini | Total AI | Cache |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Kode dan versi kangkung | Hybrid | 2.040 | 1.812 | 1.602 | 934 | 4.793 | Miss |
| Media kangkung | Hybrid | 2.020 | 2.071 | 1.865 | 785 | 4.880 | Miss |
| Kualitas air lele | Hybrid | Sirkuit terbuka | 1.164 | 1.015 | 1.020 | 2.187 | Miss |
| Air minum ayam petelur | Hybrid | — | 1.387 | 1.314 | 1.082 | 2.473 | Miss |
| Dokumen semangka | Gemini | — | 1.320 | 1.254 | 1.009 | 2.330 | Miss |
| Perawatan kangkung, dingin | Hybrid | — | 1.316 | 1.257 | 1.655 | 2.974 | Miss |
| Perawatan kangkung, hangat | Hybrid | — | <1 | 1.257 | 1.894 | 1.898 | Hit |
| Daun menguning, lanjutan | Hybrid | — | 1.369 | 1.304 | 1.259 | 2.630 | Dilewati |
| Gemini langsung | Gemini | — | — | — | 1.370 | 1.370 | Dilewati |
| Ilustrasi kangkung, WebP | Hybrid | — | 1.465 | 1.397 | 2.587 | 4.055 | Dilewati |

Pencarian terpisah untuk kode panduan kangkung menghasilkan HTTP 200 dan mengembalikan lima cuplikan dalam 1.477 ms, termasuk bukti `KB-T02` dan `0.1-pilot`. Dua panggilan Full RAG melewati batas waktu sekitar dua detik. HTTP 502 terkait kuota model upstream pernah teramati pada pilot sebelumnya. Rangkaian ini hanya mengamati timeout, sehingga penyebab kedua timeout belum diketahui. Jalur sukses Full RAG diverifikasi dengan mock. Hubungan metadata, fallback lokal, dan deduplikasi diuji dengan fixture.

Fallback setelah timeout Full RAG menambah sekitar dua detik pada dua pertanyaan awal. Gemini merupakan tahap terlama pada uji gambar. Uji gambar memakai ilustrasi proyek yang diproses menjadi WebP, sehingga mengonfirmasi alur multimodal dengan masukan yang aman. Ketepatan diagnosis lapangan masih memerlukan uji tersendiri.

Untuk Phase 10E, ukur persentil Full First dan Hybrid First pada pertanyaan yang sama dengan kuota upstream yang tersedia, termasuk waktu HTTP/MySQL dan waktu tampil di perangkat anggota. Rekam contoh sukses `/query` yang bisa disanitasi untuk memverifikasi skema sumber sebelum mengubah strategi default.
