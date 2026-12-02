# Phase 9A — Beranda adaptif dan lingkungan Pet

## Baseline dan keputusan desain

Audit dimulai dari `b91c86f76b2f4095394e59fb19b99e0823659aee` pada branch `main`. Working tree berisi perubahan pengguna dari pekerjaan sebelumnya. Snapshot diff awal serta checksum aset disimpan di `.artifacts/ui-refinement/phase-9a/baseline/`. Daftar berkas fase ini diidentifikasi melalui diff terhadap snapshot tersebut. Refaktor API playback anggota yang sudah berjalan ikut diintegrasikan karena kontrol jeda per Pet dan preview baru memakainya. Perubahan login, Tanya Tani, merek, favicon admin, dan konfigurasi lokal dari pekerjaan sebelumnya tetap di luar commit fase ini.

Berkas yang ditinjau meliputi AGENTS.md, README.md, DESIGN.md, package scripts, MemberGarden, PetsHome, PetDialogs, PetLibrary, PetPlayback, PetVisual, PetSchedules, controller/registry renderer, useJakartaClock, dateTime, API/type anggota, backend data/pets/care/scheduling/routes, dan test fixture Playwright. MCP codebase-memory tidak tersedia dalam sesi ini sehingga audit menggunakan pencarian kode.

Identitas hijau-krem, font aplikasi, permukaan terang, dan sudut komponen dipertahankan. ENERGY 2 / RHYTHM 2 / MOTION 1 mengikuti DESIGN.md. Langit memberi konteks waktu, tiga habitat menguatkan kategori, dan ilustrasi Pet tetap menjadi fokus. Revisi kepala Beranda menampilkan nama aplikasi, subtitle, sapaan, dan tanggal langsung di atas langit. Hijau pekat dipakai pada pagi hingga senja, lalu putih gading dengan tepi huruf tipis saat malam untuk area awan atau bulan. Tombol kondisi terpisah memberi akses detail tanpa mengganggu interaksi Pet.

Ponsel mengikuti satu kolom dan navigasi bawah. Urutan DOM menempatkan habitat, pengelolaan Pet, tiga kegiatan utama, agenda, panduan, lalu perjalanan tani. Mulai 768 px, dua tumpukan mandiri menjaga habitat dan kegiatan di kiri serta agenda/panduan/progres di kanan. Sidebar tetap mulai 1024 px. Ukuran teks besar mengubah tiga kegiatan menjadi baris satu kolom di ponsel.

## Waktu dan lingkungan

Browser `Intl.DateTimeFormat().resolvedOptions().timeZone` memberi zona perangkat. Utility memvalidasi IANA dan memakai Asia/Jakarta ketika pembacaan gagal. Tanggal Indonesia, sapaan, dan lima fase langit memakai waktu perangkat. Satu hook menjadwalkan pembaruan saat batas fase/tengah malam dan memeriksa perubahan perangkat paling lambat satu menit selama terlihat. Foreground, focus, dan pageshow memperbarui tampilan. Logout melepas hook.

Backend yang tersedia membuat jadwal Asia/Jakarta dan menyimpan zona pada tabel jadwal. Endpoint preferensi belum mendukung pembedaan nilai zona awal dan pilihan manual. Nilai budidaya yang sudah tersimpan dipertahankan. Konfirmasi zona budidaya awal menunggu Phase 9B. Deteksi zona tidak meminta lokasi maupun izin browser.

Empat langit baru dan tiga habitat dibuat dengan image_gen, kemudian dioptimalkan ke WebP. Langit pagi yang disetujui dipakai ulang. Dimensi, byte, prompt, pemetaan kategori, transisi 900 ms, fallback, dan batas perluasan cuaca tersedia di dokumen sistem lingkungan. [Sistem lingkungan](environment-system.md)

Malam memakai ilustrasi asli dengan satu bulan purnama dekoratif. Peninjauan pertama menemukan bulan fallback bersamaan dengan bulan gambar dan crop yang bertabrakan dengan kategori. Fallback kini hanya muncul saat gambar belum termuat/gagal, dan crop malam disesuaikan. Kartu, kontrol, navigasi, dan tekstur Pet tetap terang.

## Kepemilikan dan Pet fokus

Kategori berasal dari budidaya aktif anggota dengan urutan Tanaman, Ikan, Ayam. Katalog tetap menyediakan semua kategori pada Tambah Pet. Akun kosong mendapat Tambah Pet yang membuka form nyata. Satu kategori tidak memerlukan tab, dua kategori berbagi lebar, dan tiga kategori memakai tiga pilihan setara.

Pilihan fokus tetap memakai `selectedCultivations` dan endpoint selection milik anggota. Resolver memeriksa ID terhadap Pet aktif dalam kategori. Jika kategori kosong atau ID tidak berlaku, fallback memakai urutan kategori dan urutan Pet dari bootstrap. Pembacaan fallback tidak membuat Pet atau mengirim mutasi. Keberhasilan tambah memilih Pet melalui respons backend yang sudah tersedia, sedangkan kegagalan tidak mengubah fokus.

Pilih Pet hanya muncul ketika kategori fokus berisi lebih dari satu Pet aktif. Sheet memakai thumbnail statis dan menandai pilihan sekarang. Judul habitat hanya menampilkan nama Pet. Metadata jenis, representasi, jumlah, lokasi, indikator virtual, panduan, dan tindakan pengelolaan tersedia di detail.

Kondisi memakai state backend yang tersedia. `normal` berlabel Terawat, generic `sick`/`wilted` berlabel Perlu dirawat, dan state lain memakai label netral yang sesuai. Tombol Informasi Pet menyertakan ikon dan chevron. Detail menyediakan jeda/resume setelah paket berhasil dimuat, dengan pilihan jeda disimpan per Pet selama sesi. Paket yang gagal tetap menampilkan gambar asli dan tindakan detail yang tersedia.

## Interaksi dan ekspresi

Tombol ilustrasi sekarang menjalankan petting melalui gesture, keyboard, atau klik. Event dan audio memakai controller produksi. Tombol Informasi Pet membuka detail. Perawatan nyata berjalan di sheet terpisah sesudah konfirmasi server, sementara Home dijeda.

Registry bertipe memetakan kategori, state umum, petting, sukses care, istirahat, dan unknown. Satu scheduler aktif memberi jeda 18–28 detik antar-ekspresi ambient. Prioritas dan durasi tercantum pada dokumen ekspresi. Anchor memakai koordinat persentase adegan per spesies. Hidden tab, offscreen, modal, jeda manual, pergantian Pet, dan unmount membersihkan event/timer. [Ekspresi Pet](pet-expressions.md)

## Tambah Pet dan Jadwal

Satu sheet Tambah Pet menyediakan radio kategori berikon, radio jenis dengan gambar katalog asli, satu pratinjau animasi normal yang dipilih, nama, representasi, jumlah kelompok, lokasi, konfirmasi kepemilikan, serta submit. Thumbnail lain statis. Pergantian jenis melepas renderer sebelumnya menggunakan key slug. Paket dimuat melalui cache/registry produksi dan fallback statis yang tersedia. Preview senyap dan tidak membuat rekaman budidaya.

Home dijeda selama sheet terbuka, lalu kembali mengikuti preferensi jeda Pet sebelumnya. Mode satu tanaman/ekor menyimpan jumlah satu, sedangkan kelompok tetap menerima 1–1.000.000. Validasi, request ID idempoten, konfirmasi kepemilikan, dan respons berhasil/gagal tetap digunakan.

Jadwal memiliki satu tombol Tambah jadwal berlabel, filter status yang tersusun seimbang, filter Pet, dan kartu dengan waktu/kegiatan/Pet/status yang terkelompok. Label zona mengikuti zona Jakarta yang memang dipakai backend saat ini. Pembuatan, penyelesaian, penonaktifan, dan keterkaitan jurnal mempertahankan perilaku yang tersedia.

## Kontrak agenda Phase 9D

Halaman agenda mendatang akan menampilkan judul Jadwal dan Tambah, bulan dengan pemilih kalender, strip Senin–Minggu dengan tanggal terpilih hijau dan penanda hari ini, serta indikator tanggal yang memiliki data kegiatan nyata. Ringkasan perawatan mencantumkan jumlah selesai, progress, filter Pet, dan status Semua/Belum selesai/Selesai.

Isi agenda berurutan kronologis dengan waktu pada kolom sempit, titik dan garis vertikal, serta kartu kegiatan berisi tindakan, nama Pet, dan status. Desktop dapat menempatkan kalender bulanan/filter pada kolom pendamping. Implementasi memerlukan occurrence atau kontrak backend setara untuk tanggal tertentu. Navigasi tanggal, histori, dan masa depan menunggu data tersebut pada Phase 9D.

## Target tutorial

Registry semantik mencakup Home, navigasi, Pet Saya, Tambah Pet, detail, dan Jadwal. Target mengikuti elemen sebenarnya dan posisi responsif. Item daftar memiliki ID budidaya tambahan untuk disambiguasi. Kondisi kemunculan, alur controller, penanganan target hilang, pengukuran viewport, dan pemulihan state dijelaskan pada kontrak tutorial. [Kontrak target](../tutorial/tutorial-target-contract.md)

## Verifikasi

Seluruh 302 skenario browser berbeda telah lulus melalui run utama dan rerun terarah. Ada 32 skenario Phase 9A, 39 skenario inti autentikasi/CMS/konsultasi, 26 skenario form/Multi-Pet, dan 205 skenario animasi/responsif yang sudah tersedia. Bukti lokal berada pada `.artifacts/ui-refinement/phase-9a/` dengan baseline, home, sky, habitats, expressions, add-pet, schedule, responsive, dan test-results.

| Pemeriksaan | Hasil akhir | Catatan run |
| --- | --- | --- |
| npm run lint | PASS | Working tree dan salinan commit terisolasi |
| npm test | 116 lulus | 0 gagal, 0 dilewati, 0 dibatalkan |
| npm run build | PASS | Build produksi working tree dan salinan terisolasi |
| Browser inti | 69 lulus | Termasuk 30 skenario Phase 9A pada waktu run ini |
| Target tutorial tambahan | 1 lulus | Dua layout, form/detail/jadwal |
| Fallback paket tambahan | 1 lulus | Gambar asli dan tindakan detail tetap tersedia |
| Form dan Multi-Pet | 26 skenario lulus | Melalui run awal dan rerun koreksi fixture/label |
| Animasi dan responsif | 205 skenario lulus | 201 utama, 3 smoke lama, 1 katalog semua spesies |
| Produksi salinan commit | 5 lulus | Ukuran teks besar, fokus stale, lifecycle ekspresi, tutorial, care Petelur |
| Checksum aset | 470 cocok | 0 perubahan pada aset yang dilindungi |

Run animasi awal menghasilkan 187 lulus dan 14 gagal pada ekspektasi UI lama. Lima pemeriksaan metadata tanaman dan satu Lele sempat membuka detail di tengah pengukuran klip berbasis fake clock, yang memang menjeda Home. Delapan kasus masih mencari jumlah kelompok pada Home. Assertion metadata dipindahkan ke detail setelah pemeriksaan gerak, dan seluruh 14 kasus lulus pada rerun. Assertion jumlah, kuantitas, serta perilaku care tetap dipertahankan.

Run form awal memiliki lima kegagalan dari label/selector lama, asumsi fokus Bulk Care, dan satu cold-navigation timeout. Rerun berikutnya menemukan satu selector tinjauan lama, lalu seluruh kasus terkait lulus setelah koreksi. Katalog gagal/retry, kategori kosong, kegagalan create, ID retry yang sama, serta pergantian preview turut lulus.

Pada pengujian edge baru, setup awal jam sempat melewati batas fase selama pemuatan halaman, upaya CDP mengganti zona yang sudah dioverride ditolak browser, dan satu snapshot test masih menahan modal ketika memeriksa resume. Fixture disesuaikan agar waktu disetel sesudah Home siap, perubahan zona perangkat disimulasikan pada pembacaan Intl, dan modal ditutup sebelum resume. Seluruh kasus tersebut lulus pada rerun. Hidden-tab diuji melalui event visibilitas yang disimulasikan.

Satu smoke responsif 1440 px mencapai batas 30 detik ketika beberapa browser berjalan bersamaan. Rerun terisolasi lulus dalam 18 detik dengan timeout yang sama. Pemeriksaan dev-server pada salinan commit juga mengalami cold-load timeout dan gangguan optimizer pada cache dependency bersama. Pemeriksaan ulang memakai build produksi melalui Vite preview, kemudian lima kasus terarah lulus. Satu eksplorasi visual awal Semangka memiliki wait lima detik yang terlalu singkat saat kompilasi, lalu kasus formal dengan preflight paket yang sudah tersedia lulus.

Tidak ada kegagalan, kasus yang dilewati, atau timeout yang belum diselesaikan pada kumpulan validasi akhir. Rincian run animasi tersimpan pada `test-results/home-regressions-summary.json`. Log unit, core browser, build, pengamatan performa, dan checksum tersedia pada direktori test-results. Backend tidak diubah sehingga pemeriksaan backend terpisah tidak dijalankan pada fase ini.

Uji baru memeriksa ukuran 320×568, 341×760, 360×800, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1440×900, dan 1920×1080. Ukuran teks besar diperiksa pada ponsel dan desktop. Fixture mencakup kosong, satu/dua/tiga kategori, beberapa Pet sejenis, arsip, fokus stale, dan seluruh sebelas spesies produksi.

Pengukuran lokal pada Vite dev server mencatat 145 request awal termasuk modul HMR. Home hanya meminta satu gambar langit aktif, habitat garden, dan manifest Sorgum V1.1. Setelah berpindah ke preview Lele, manifest tambahan hanya Lele V1.0. Preview aktif berjumlah satu renderer.

Sampel 60 interval requestAnimationFrame pada browser desktop dengan viewport 390×844 menghasilkan median 16,7 ms dan persentil 95 sebesar 18,2 ms. CLS observasi awal sebesar 0,11712 berasal dari penempatan layar pemeriksaan sesi lalu Home. Atribusi observer tidak menunjuk gambar langit/habitat. Angka ini merupakan observasi satu sesi emulasi selama pemeriksaan paralel dan tersedia bersama daftar request serta sumber shift pada `test-results/performance.json`.

Semua 470 berkas aset terdahulu yang diperiksa memiliki SHA-256 yang sama dengan baseline. Daftar ini mencakup ilustrasi PNG/WebP, tekstur, dan manifest yang tersimpan pada public/assets. Perubahan metadata prompt dicatat secara terpisah. Rig, koreografi, source layer, versi historis, dan profil inspeksi administrator tetap memakai paket yang tersedia.

Versi produksi yang diperiksa meliputi Petelur 1.2.0, Sorgum/Kangkung 1.1.0, serta Lele/Nila/Mas/Sawi/Selada/Melon/Semangka/Cabai 1.0.0. Uji unit mencakup pemilihan paket, kompatibilitas sumber, geometri, state, kontak properti care, dan profil administrator. Uji browser baru menjalankan normal, kebutuhan perawatan umum, petting keyboard, care terkonfirmasi, dan pemulihan state untuk sebelas spesies. Contact sheet habitat berasal dari crop screenshot aplikasi nyata.

## Pemeriksaan kualitas visual

| Pemeriksaan | Hasil | Bukti |
| --- | --- | --- |
| Hard Gate | PASS | Kontrol memakai alur aplikasi nyata, preview hanya presentasi, petting tidak membuat log/poin, seluruh fase dan kontrol diuji di browser |
| Purpose Gate | PASS | Alasan warna, habitat, permukaan teks, hierarki, dan pemisahan interaksi/detail dicatat pada DESIGN.md dan dokumen ini |
| Liveliness | PASS | ENERGY 2 / RHYTHM 2 / MOTION 1, fase langit dan habitat kategori dengan gerak Pet produksi serta ekspresi sesekali |
| Craftsmanship | PASS | Tata letak sepuluh viewport, ukuran teks besar, keyboard, fokus, target tutorial, fallback, dan reduced motion diperiksa melalui test dan screenshot |

Perhitungan kontras pasangan warna inti menghasilkan 16,30 untuk teks tanah pada krem, 6,71 untuk putih pada hijau utama, dan 5,47 untuk teks pendamping pada gading. Kepala Beranda memakai warna fase dan tepi huruf tipis setelah panel latar teks dihapus. Peninjauan screenshot memeriksa kepala halaman, label status, pilihan jenis, serta kontras Pet terhadap habitat. Panduan desain digunakan untuk konsistensi, keterbacaan, dan pemeriksaan browser pada alur aplikasi tani.

Revisi kepala Beranda diperiksa pada 20 kombinasi fase, viewport, dan ukuran teks. Panel merek dan sapaan bertata latar transparan. Sampling piksel latar seluruh area teks menghasilkan kontras hijau minimum 4,60 pada senja. Teks malam putih gading memakai tepi biru gelap dengan kontras 12,01 untuk bagian langit yang lebih terang. Build produksi dan 11 pemeriksaan browser fase/responsif lulus setelah revisi. Bukti lokal berada pada `.artifacts/ui-refinement/home-header/` dan screenshot fase Phase 9A.

## Batas fase dan pengujian

Perubahan database dan backend tidak diperlukan. Skema, seed, data anggota produksi, dan paket animasi tidak dibuat ulang. Pekerjaan berikutnya mencakup profil spesies dan asal preferensi zona pada 9B, mesin kondisi pada 9C, agenda pada 9D, provider cuaca pada 9E, tutorial pada 9F, dan PWA/Web Push pada 9G.

Browser memakai fixture terisolasi serta Microsoft Edge/Chromium di Windows. Pemeriksaan ponsel fisik, keyboard virtual perangkat fisik, MySQL anggota nyata, koneksi Gemini hidup, dan variasi performa ponsel murah belum dilakukan pada fase ini. Fitur cuaca mempertahankan pemberitahuan Prakiraan belum terhubung. Anchor bubble memakai posisi adegan statis, dan kondisi generik tetap mengikuti informasi backend yang tersedia.
