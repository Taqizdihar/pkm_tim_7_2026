# Cakupan animasi katalog Dewi Sri

Sebelas spesies di katalog awal memiliki paket produksi Layered 2D. Registri mencocokkan slug dan URL gambar normal. Spesies tambahan dan ilustrasi pengganti dari CMS mengikuti jalur gambar statis sampai ada paket kompatibel.

| Spesies | Versi aktif | Gambar di `public/assets/generated/` | Manifest di `public/assets/pets/` | Versi historis |
| --- | --- | --- | --- | --- |
| Ayam Petelur | 1.2.0 | `ayam-petelur.webp` | `petelur/v1.2/manifest.json` | 1.0.0, 1.1.0 |
| Lele | 1.0.0 | `lele.webp` | `lele/v1/manifest.json` | |
| Nila | 1.0.0 | `nila.webp` | `nila/v1/manifest.json` | |
| Ikan Mas | 1.0.0 | `ikan-mas.webp` | `mas/v1/manifest.json` | |
| Sorgum | 1.1.0 | `sorgum.webp` | `sorgum/v1.1/manifest.json` | 1.0.0 |
| Kangkung | 1.1.0 | `kangkung.webp` | `kangkung/v1.1/manifest.json` | 1.0.0 |
| Sawi | 1.0.0 | `sawi.webp` | `sawi/v1/manifest.json` | |
| Selada | 1.0.0 | `selada.webp` | `selada/v1/manifest.json` | |
| Melon | 1.0.0 | `melon.webp` | `melon/v1/manifest.json` | |
| Semangka | 1.0.0 | `semangka.webp` | `semangka/v1/manifest.json` | |
| Cabai | 1.0.0 | `cabai.webp` | `cabai/v1/manifest.json` | |

| Kelompok | Aksi yang dikonfirmasi | Rig dan kondisi |
| --- | --- | --- |
| Ayam | `beri_makan`, `beri_minum`, `bersihkan_kandang` | Sendi tubuh, kaki dengan titik pijakan, dan perilaku normal atau perlu dirawat |
| Ikan | `beri_makan`, `ganti_air`, `bersihkan_kolam` | Gelombang tubuh, sirip, ekor, dan lintasan renang yang lebih tenang saat perlu dirawat |
| Tanaman | `siram`, `beri_pupuk`, `cek_cahaya` | Akar tetap, jaringan batang dan daun, serta buah yang bertumpu di tanah atau menggantung dari cabang. Kondisi layu mengubah warna dan postur daun. |

Satu renderer SVG mewakili satu Pet aktif. Pengontrol mengatur segmen, variasi tekstur, dan respons perawatan yang mendapatkan konfirmasi. Elus bersifat dekoratif. Keadaan akhir tanaman mengikuti data backend. Paket dan tekstur dimuat saat dibutuhkan, sedangkan thumbnail memakai ilustrasi statis. Pengurangan gerak menghentikan pemutaran otomatis dan mempertahankan pose kondisi tanaman. Kegagalan manifest atau tekstur kembali ke gambar cadangan yang cocok dengan kondisi dan ilustrasi katalog.

Di `/admin/pet-animation-preview`, **Simulasi Tampilan Anggota** memakai jalur renderer yang sama dengan anggota. **Inspeksi Animasi** menampilkan versi yang tersedia, pose netral, klip, linimasa, titik sambungan, lintasan, isolasi lapisan, dan penanda suara. Tambahkan `?species=semangka` atau `?species=cabai` untuk membuka spesies langsung.

## Reproduksi dan pengujian

```sh
python scripts/extract-semangka-v1.py
node scripts/build-semangka-v1.mjs
python scripts/extract-cabai-v1.py
node scripts/build-cabai-v1.mjs
npm run lint
npm test
npm run build
npm run test:browser
```

Artefak lokal di `.artifacts/pet-animation/final-catalog-review/` mencatat cakupan pratinjau dan habitat anggota. Rekaman spesies dibuat dengan Playwright dan FFmpeg melalui `pet-animation-botanical-review.spec.ts` ketika `BOTANICAL_REVIEW=1`. Pemeriksaan browser berlangsung di desktop, termasuk saat memakai ukuran layar ponsel. Persetujuan visual pemilik dan pengujian perangkat fisik dicatat terpisah dari cakupan implementasi.

Pemeriksaan identitas aset membandingkan isi 395 berkas sumber dan paket yang sudah dilacak pada commit `873d6f4`. Semua cocok. Klip dan urutan otomatis dari tujuh manifest botani historis juga cocok saat dibangun ulang dalam memori. Ekstraksi dari kedua PNG dan pembangunan ulang di lokasi terpisah menghasilkan 78 berkas identik, termasuk kedua geometri. Perawatan anggota, kategori katalog Cabai, dan skema basis data memakai aturan yang sama.

Pengujian katalog merender kesebelas paket di Beranda dan pratinjau admin saat pengurangan gerak aktif, serta memastikan kunjungan pertama hanya meminta manifest Pet yang sedang dipilih. Uji paritas kedua paket baru membandingkan klip, transformasi, opasitas, dan URL tekstur pada waktu yang dikendalikan di pratinjau admin, Beranda, detail, dan dialog Rawat. Pemeriksaan tata letak mencakup delapan ukuran dari 320 × 568 hingga 1440 × 900.

Lint, 107 uji unit, dan build produksi lulus dari salinan indeks Git yang terpisah. Regresi di Edge dengan server pengembangan mengalami timeout saat menunggu navigasi. Pengulangan menggunakan Chromium Headless dan Vite Preview untuk menguji bundel statis serta mengurangi pengaruh kompilasi saat navigasi. Laporan JSON dan log per putaran berada di `.artifacts/pet-animation/final-catalog-review/`.

Rekaman desktop memantau interval `requestAnimationFrame` selama urutan normal dan layu. Median kedua spesies 16,7 ms pada sesi yang diamati. Persentil ke-95 Semangka 16,8 ms pada kedua urutan. Cabai mencapai 66,7 ms pada urutan normal dan 83,3 ms saat layu dalam sesi yang berjalan bersamaan dengan regresi browser. Angka tersebut mencakup waktu penjadwalan browser dan beban rekaman pada host desktop. [Semangka V1.0](semangka-v1.md) · [Cabai V1.0](cabai-v1.md)

Untuk memperluas katalog, mulai dari gambar yang disetujui, ukur sambungan di koordinat sumber, dan buat paket versi tersendiri. Tambahkan entri registry yang spesifik terhadap gambar, profil pratinjau, dan uji alfa pada pose yang membuka bagian tertutup. [Sistem animasi tanaman](botanical-animation-system.md) · [Semangka V1.0](semangka-v1.md) · [Cabai V1.0](cabai-v1.md)
