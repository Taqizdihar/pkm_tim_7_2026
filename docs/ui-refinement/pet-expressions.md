# Ekspresi dan interaksi Pet Phase 9A

## Sumber kondisi

`expressionRegistry.ts` memakai `visualState` yang tersedia pada Pet milik anggota. `normal` memetakan ke ekspresi normal, `sick` dan `wilted` ke kebutuhan perawatan umum, state istirahat yang dikenali ke istirahat, dan nilai lain ke ekspresi tidak diketahui. Label kondisi tetap tersedia pada tombol Informasi Pet. Emoji dekoratif memakai `aria-hidden`.

`conditionReasons` merupakan titik perluasan bertipe readonly. Resolver saat ini mengabaikannya sampai kontrak alasan kondisi backend tersedia. Makanan, air, nutrisi, cahaya, kebersihan, dan kualitas air memerlukan alasan eksplisit dari mesin kondisi pada Phase 9C.

## Registri dan prioritas

| ID | Durasi | Prioritas | Tanaman | Ikan | Ayam |
| --- | --- | --- | --- | --- | --- |
| normal | 2,6 detik | 0 | 🌱✨ | 🐟❤️ | 🐔❤️ |
| needs-care | 3,6 detik | 1 | 🌱❗ | 😟❗ | 😟❗ |
| petting | 2 detik | 2 | 🌿❤️ | 😊❤️ | 🥰❤️ |
| care-success | 2,8 detik | 3 | 🌱✨ | 🐟✨ | 😄✨ |
| resting | 2,6 detik | 0 | 🌙 | 💤 | 😴 |
| unknown | 2,6 detik | 0 | ❔ | ❔ | ❔ |

Satu timeout berantai menunggu 18–28 detik sebelum ekspresi ambient. Setelah ekspresi selesai, cooldown berikutnya dimulai. Interaksi dengan prioritas lebih rendah menunggu ekspresi yang lebih tinggi selesai. State backend tetap menentukan tampilan setelah respons perawatan.

`MemberGarden` menerbitkan token umpan balik hanya setelah respons `careResult` yang berisi Pet terdampak dan jumlah perawatan berhasil. Token berlaku 15 detik, dibersihkan saat navigasi, dan dikonsumsi sekali ketika permukaan Home aktif kembali. Perawatan yang gagal atau sudah tercatat tidak menerbitkan token.

## Interaksi dan siklus hidup

Ilustrasi utama berada dalam tombol native dengan nama aksesibel `Elus {nama Pet}`. Enter, Space, klik, dan sentuhan memakai handler yang sama. Petting memakai event `petting` yang sudah didukung controller produksi. Event lokal dibatasi dua detik dan menolak ketukan berulang selama berjalan. Controller lama mengelola prioritas gerak dan pembatalan audio.

Interaksi dekoratif tidak memanggil endpoint perawatan. Suara mengikuti preferensi anggota dan konteks audio yang dipersiapkan melalui gesture. Saat sheet perawatan terbuka, Home berhenti dan renderer sheet menangani gerak perawatan yang dikonfirmasi server.

`IntersectionObserver`, `visibilitychange`, state modal, dan pilihan jeda manual menentukan apakah Home aktif. Saat permukaan berhenti aktif, event petting dibersihkan dan timeout ekspresi dibatalkan. Pergantian Pet memakai key ID budidaya sehingga renderer dan callback Pet lama dilepas. Logout melepas seluruh MemberGarden.

Kontrol Jeda animasi tersedia di detail Pet yang kompatibel. State jeda disimpan per ID Pet selama sesi MemberGarden. Di **Profil → Aplikasi di perangkat → Animasi Pet**, anggota dapat mengikuti pengaturan perangkat, mengaktifkan animasi Pet meski perangkat meminta pengurangan gerak, atau memilih pose statis. Pilihan ini disimpan di peramban per akun. Pengurangan gerak perangkat tetap menghilangkan transisi dekoratif gelembung.

## Posisi dan biaya render

Registri paket menyimpan titik ekspresi dalam koordinat kanvas masing-masing rig. Ayam Petelur, Lele, Nila, dan Ikan Mas mengikuti lapisan kepala. Sorgum, Kangkung, Sawi, Selada, Melon, Semangka, dan Cabai mengikuti malai, daun atas, atau cabang atas. Pasangan lapisan normal dan layu mengikuti lapisan yang lebih terlihat saat pose berganti. Gelembung kembali ke posisi statis saat paket tidak tersedia atau titik tidak cocok dengan rig.

Renderer memproyeksikan titik rig ke permukaan habitat, termasuk ruang kosong saat ukuran kanvas dan SVG berbeda. Variabel CSS memperbarui posisi setiap frame tanpa render React dan membatasi gelembung di dalam habitat. Daftar Pet dan kartu pilihan jenis memakai thumbnail statis.

Uji unit memeriksa titik sebelas rig, termasuk pose mematuk, berenang, dan berbalik. Suite browser renderer memeriksa perubahan koordinat pada enam spesies di 1365 × 768 dan 390 × 844, pengaturan gerak perangkat, pilihan profil, visibilitas tab, dan fallback asli ketika aset gagal.
