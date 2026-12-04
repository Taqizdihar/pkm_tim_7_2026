# Kontrak target tutorial

## Registri

`src/features/tutorial/targets.ts` menjadi daftar ID semantik dan menyediakan `TutorialTarget` serta `tutorialTargetSelector`. Atribut `data-tour` menempel pada fungsi antarmuka yang sebenarnya. ID tetap sama saat CSS mengubah posisi komponen.

Phase 11C memakai target `cultivation.*` pada daftar Tutorial Budidaya, pengantar tanaman, tombol putar/jeda/ulang, petunjuk, bilah posisi, navigasi, dan penyelesaian. `cultivation.species` menunjuk satu tanaman terbit sebagai contoh. Ketika pengurangan gerak aktif atau adegan gagal dimuat, target gerak memakai keterangan pada area yang sama. Target `pet-list.tutorial-item` memisahkan satu contoh Pet aktif atau arsip dari daftar normal. Target lain yang ditambahkan mencakup `journal.records`, `journey.*`, dan tindakan Profil.

| Kelompok | Target | Ketersediaan |
| --- | --- | --- |
| Kepala Beranda | home.header, home.notifications, home.sound, home.profile | Beranda sesudah bootstrap anggota |
| Kategori | home.category-navigation | Dua atau tiga kategori dengan Pet aktif |
| Pet fokus | home.focused-pet, home.pet-interaction, home.pet-information | Pet aktif yang terpilih |
| Pemilih | home.select-pet | Lebih dari satu Pet aktif dalam kategori terpilih |
| Pet kosong | home.add-pet-empty-state, home.pet-unavailable | Akun tanpa Pet aktif ketika fitur siap atau pengumuman pengelolaan Pet sedang disiapkan |
| Pengelolaan | home.my-pets, home.bulk-care | Beranda, Rawat Bersama dapat disabled |
| Kegiatan | home.care, home.photo-condition, home.schedule | Beranda, Rawat dapat disabled |
| Agenda | home.today-agenda | Ringkasan Beranda termasuk keadaan kosong |
| Panduan | home.cultivation-guide, home.care-journal, home.consultation-history, home.weather | Beranda. Tutorial Budidaya dapat dibuka tanpa Pet |
| Daftar | pet-list.add-pet, pet-list.pet-item | Pet Saya ketika fitur siap, item mengikuti hasil filter |
| Tambah | add-pet.category, add-pet.species | Sheet Tambah Pet, katalog dapat masih dimuat |
| Pratinjau | add-pet.preview | Sheet dengan jenis yang sudah tersedia |
| Isian | add-pet.name, add-pet.representation, add-pet.submit | Sheet tambah/ubah/tinjau |
| Jumlah | add-pet.quantity | Mode kelompok |
| Detail | pet-detail.condition, pet-detail.care | Detail, tindakan care mengikuti status/konfirmasi |
| Gerak | pet-detail.animation-control | Pet aktif dengan paket animasi produksi yang berhasil dimuat |
| Rencana | pet-detail.care-plan | Detail dengan kepemilikan terkonfirmasi dan modul Phase 9B siap |
| Rekomendasi | pet-detail.recommended-plan, pet-detail.accept-plan | Dialog rencana ketika ada versi terbit yang bisa diterima |
| Jadwal sendiri | pet-detail.custom-plan | Dialog rencana untuk Pet aktif yang terkonfirmasi |
| Jadwal | schedule.add, schedule.pet-filter, schedule.status-filter, schedule.activity-list | Halaman Jadwal dengan pengelolaan Pet siap |
| Sumber | schedule.source-filter | Halaman Jadwal dengan Phase 9B siap |
| Pengulangan | schedule.recurrence, schedule.weekdays, schedule.interval | Editor Phase 9B, hari dan interval mengikuti pilihan pengulangan |
| Pengaturan jadwal | schedule.timezone, schedule.grace-period | Panel Pengaturan tambahan di editor Phase 9B setelah dibuka |
| Simpan jadwal | schedule.submit | Formulir tambah atau ubah jadwal |
| Zona akun | profile.cultivation-timezone | Profil anggota dengan preferensi zona dari server |
| Kondisi pet | home.pet-condition, home.condition-reason | Ringkasan Pet fokus setelah Phase 9C siap, alasan mengikuti data server |
| Rincian kondisi | pet-detail.condition-summary, pet-detail.condition-reasons, pet-detail.next-care, pet-detail.adherence | Detail Pet yang telah dilacak. Alasan dan kegiatan berikutnya hanya muncul bila tersedia. |
| Pencatatan | care.complete-occurrence, care.inspection-outcome, care.performed-time, care.confirmation | Dialog kegiatan, pemeriksaan, atau perawatan. Pilihan mengikuti jenis tugas dan dukungan Phase 9C. |
| Agenda | schedule.occurrence-list, schedule.occurrence-complete, schedule.manage-definitions | Jadwal Phase 9C dan kartu kegiatan yang dapat dicatat. Tombol kegiatan juga dapat tampil di Beranda. |
| Jurnal | journal.inspection-records | Jurnal pemeriksaan setelah Phase 9C siap |
| Minggu | schedule.month-navigation, schedule.previous-week, schedule.next-week, schedule.week-strip, schedule.today | Kalender agenda Phase 9D |
| Tanggal | schedule.month-calendar, schedule.selected-date, schedule.progress | Dialog kalender, tanggal aktif, dan ringkasan progres |
| Linimasa | schedule.activity-filter, schedule.timeline, schedule.occurrence | Filter status serta kegiatan bertanggal yang tersedia |
| Kotak masuk | notifications.bell, notifications.inbox, notifications.filter, notifications.unread, notifications.mark-all-read | Bel Beranda dan kontrol kotak masuk anggota |
| Pengingat | notifications.item, notifications.open-activity, profile.in-app-reminders | Kartu yang tersedia dan kontrol preferensi di Profil |
| Cuaca di Beranda | home.weather, home.weather-summary | Tombol di Panduan & catatan dan isi ringkasnya, termasuk keadaan kosong |
| Cuaca Tani | weather.page, weather.location, weather.change-location, weather.current, weather.advisory, weather.hourly, weather.daily, weather.refresh, weather.source | Isi Cuaca Tani. Nilai prakiraan, saran, dan aksi tersedia sesuai lokasi, koneksi, serta kesegaran data. |
| Pemilih lokasi | location.device, location.search, location.results, location.confirm, location.remove | Aksi perangkat, pencarian, hasil, konfirmasi, dan penghapusan mengikuti langkah pemilih |
| Lokasi dan langit | profile.weather-location, profile.weather-sky-mode | Profil, setelah sesi anggota dimuat |
| Cuaca agenda | schedule.weather-summary, schedule.weather-advisory | Tanggal agenda tercakup oleh prakiraan, saran memerlukan data segar dan kategori yang relevan |
| Konsultasi | chat.weather-context | Komposer atau formulir foto ketika AI dan prakiraan segar tersedia |
| Formulir perawatan | care.action-list, care.bulk-selection, care.bulk-confirmation | Dialog Rawat atau Rawat Bersama ketika Pet memiliki pilihan perawatan |
| Kalender bulanan | schedule.calendar-picker, schedule.tutorial-date | Tombol pembuka dan tanggal latihan pada dialog kalender |
| Tanya Tani | chat.question-input, chat.photo, chat.photo-options, chat.send, chat.history, chat.history-page, chat.new | Komposer, pilihan lampiran, atau halaman riwayat. Percakapan baru tampil saat percakapan sudah terbuka. |
| Profil | profile.text-size, profile.sound, profile.tutorial | Pilihan ukuran tulisan, suara, dan pintu masuk panduan |
| Panduan | home.tutorial, tutorial.start, tutorial.chapter-list, tutorial.previous, tutorial.next, tutorial.skip, tutorial.exit, tutorial.progress, tutorial.finish | Tombol Panduan di Beranda dan kontrol pada alur panduan sesuai langkah |
| Navigasi | navigation.home, navigation.schedule, navigation.tanya-tani, navigation.profile | Navigasi utama anggota, satu elemen yang sama menjadi sidebar desktop |

`pet-list.pet-item` sengaja berulang pada koleksi dan dapat dibedakan melalui `data-pet-id`. Tombol `schedule.occurrence-complete` dapat berulang menurut kegiatan dan dapat dibedakan melalui `data-occurrence-id` dan section asalnya. Target tunggal lainnya memiliki paling banyak satu elemen terlihat. Fieldset mengelompokkan kontrol kategori, jenis, representasi, atau filter.

`schedule.occurrence` memakai `data-occurrence-id`, dan `notifications.item` memakai `data-notification-id`. Di kotak masuk, `notifications.unread` muncul hanya pada item yang belum dibaca. Tutorial menjelaskan tanda baca, tindakan menutup pengingat, dan kaitan pengingat dengan kegiatan. Tindakan yang mengubah status pengingat dilakukan setelah keluar dari panduan.

## Kontrak controller Phase 9F

Controller memilih layar dan panel melalui state aplikasi. Setelah memasang layar, resolver menunggu target ber-ID semantik, mencari elemen terlihat pada layar atau dialog aktif, lalu menggulirkannya ke area tampak.

Hitung ulang area sorotan setelah ResizeObserver, perubahan viewport visual, orientasi, scroll, perubahan ukuran teks, pembukaan sheet, dan pergantian target. Target yang belum tersedia memerlukan penjelasan atau langkah yang dilewati. Keadaan kosong, kontrol disabled, dan beberapa item koleksi harus ditangani secara eksplisit.

Navigasi aplikasi memakai elemen yang sama di ponsel, tablet, dan desktop. Tambahkan ID pada kontrol nyata yang menjalankan fungsi yang dijelaskan. Untuk koleksi, letakkan ID pada kartu atau tombol yang semantik dan gunakan atribut konteks yang sudah tersedia ketika harus memilih item tertentu.

Pembukaan detail atau formulir menggunakan aksi bernama yang terdaftar di adapter tutorial. Elemen yang disorot untuk penjelasan tetap dapat berupa tombol Simpan, Catat, Kirim, atau kontrol disabled. ID target memberi posisi visual. Izin untuk menjalankan aksi ditentukan secara terpisah oleh langkah dan kebijakan tutorial.

Langkah memakai [registri bab](chapter-registry.md) untuk memilih konteks, urutan, dan penjelasan cadangan ketika target belum tersedia.
