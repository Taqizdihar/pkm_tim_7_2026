# Lingkungan Beranda Phase 9A

## Waktu perangkat

`src/features/environment/deviceEnvironment.ts` memvalidasi zona waktu dengan `Intl.DateTimeFormat`. `detectDeviceTimeZone` membaca `Intl.DateTimeFormat().resolvedOptions().timeZone` dan memakai `Asia/Jakarta` ketika nilainya hilang, tidak valid, atau browser melempar galat. Pembacaan ini memakai jam perangkat dan tidak meminta izin lokasi maupun mengambil waktu dari jaringan.

`useDeviceEnvironment` dipasang sekali pada Beranda. Hook menyediakan `timezone`, `phase`, `dateLabel`, dan `greeting`. Tanggal memakai locale `id-ID`, nama hari, tanggal, dan bulan. Hook memakai satu timeout yang dijadwalkan paling lambat satu menit atau tepat pada batas fase dan tengah malam. Pemeriksaan satu menit juga mendeteksi perubahan zona waktu dan jam ketika halaman terbuka. Timeout dihentikan saat tab tersembunyi. `visibilitychange`, `focus`, dan `pageshow` memperbarui snapshot, termasuk ketika halaman kembali dari cache navigasi. Semua listener dan timeout dibersihkan saat unmount.

| Fase | Waktu setempat | Sapaan |
| --- | --- | --- |
| `morning` | 05.00–08.59 | Selamat pagi |
| `daytime` | 09.00–14.59 | Selamat siang |
| `afternoon` | 15.00–17.29 | Selamat sore |
| `sunset` | 17.30–18.29 | Selamat sore |
| `night` | 18.30–04.59 | Selamat malam |

Batas fase ini merupakan pilihan artistik tetap. Bulan purnama pada ilustrasi malam merupakan dekorasi.

## Waktu budidaya

Hook perangkat hanya mengatur presentasi Beranda. `user_preferences.timezone`, `care_schedules.timezone`, tanggal perawatan, penyelesaian jadwal, dan reward tetap memakai implementasi yang sudah tersedia. Backend saat ini membuat jadwal dengan `Asia/Jakarta`. Nilai preferensi yang sudah tersimpan dipertahankan karena asal nilai bawaan dan pilihan manual belum dapat dibedakan dengan aman. Konfirmasi penyimpanan zona budidaya baru menunggu kontrak preferensi yang sesuai pada Phase 9B.

## Aset dan pemuatan

`environmentRegistry.ts` memetakan fase ke satu gambar langit dan kategori ke tiga habitat. `DynamicSky` memuat fase aktif, mempertahankan gambar sebelumnya selama transisi opacity 900 ms, dan menyediakan gradient CSS ketika gambar belum tersedia. Preferensi reduced motion menghilangkan transisi. Ruang langit diposisikan absolut sehingga pemuatan gambar tidak menggeser tata letak. Crop mengikuti ukuran layar. Bulan berada dekat bagian atas tengah-kanan ilustrasi agar tetap masuk crop ponsel.

`HabitatBackground` memakai warna kategori sebagai fallback dan gambar absolut yang tidak menangkap pointer. Opacity .65 diterapkan pada gambar lingkungan. Tekstur Pet dan renderer tetap tampil penuh. Komponen tidak mengubah rasio aspek, rig, manifest, atau koreografi Pet.

| Aset | Dimensi | Byte |
| --- | --- | --- |
| `public/assets/generated/sky-morning-v1.webp` | 960 × 1280 | 18736 |
| `sky/daytime-v1.webp` | 960 × 1280 | 16886 |
| `sky/afternoon-v1.webp` | 960 × 1280 | 19822 |
| `sky/sunset-v1.webp` | 960 × 1280 | 16652 |
| `sky/night-v1.webp` | 960 × 1280 | 20340 |
| `habitats/garden-v1.webp` | 960 × 720 | 26120 |
| `habitats/freshwater-v1.webp` | 960 × 720 | 16950 |
| `habitats/farmyard-v1.webp` | 960 × 720 | 31588 |

Path pada tujuh baris terakhir relatif ke `public/assets/environment/`. Tujuh aset baru dibuat memakai tool bawaan `image_gen` pada 2 Desember 2026. Langit pagi yang disetujui dipakai ulang tanpa perubahan. Empat fase langit menggunakan gambar pagi sebagai referensi gaya. Tiga habitat dibuat dengan prompt lingkungan tersendiri. Output dioptimalkan dengan sharp menjadi WebP kualitas 82 dan lebar 960 px. Detail prompt dan ukuran tersimpan pada `public/assets/environment/provenance.json` serta ditambahkan ke `public/assets/generated/prompts.json`. Semua tujuh gambar baru ditinjau secara visual setelah optimasi.

| Kategori | Habitat | Alasan komposisi |
| --- | --- | --- |
| `tunas` / Tanaman | `garden` | Tanah beige menyisakan kontras untuk daun hijau dan akar asli |
| `koki` / Ikan | `freshwater` | Air terang menyediakan ruang renang untuk ikan gelap |
| `kuning` / Ayam | `farmyard` | Tanah terang dan pagar jauh memisahkan bulu cokelat dari lingkungan |

## Pengujian dan perluasan

`src/utils/deviceEnvironment.test.ts` menguji seluruh batas fase, tengah malam, zona Indonesia, zona di luar Indonesia dengan DST, fallback input zona waktu, dan perhitungan interval. Uji ini tidak mengubah helper waktu budidaya yang sudah ada.

Phase 9E dapat memasok sunrise, sunset, atau kode cuaca melalui lapisan konteks lingkungan sesudah kontrak provider tersedia. Resolver dekoratif saat ini tidak memerlukan cuaca. Mesin kondisi backend Phase 9C tetap menjadi sumber kondisi Pet dan tidak bergantung pada jam perangkat.
