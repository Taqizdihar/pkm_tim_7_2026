# Pembentukan kegiatan bertanggal

Kegiatan mewakili satu revisi dan satu tanggal kalender pada zona yang disimpan. Syaratnya pengulangan sesuai, tanggal mencapai jangkar aturan, waktu jatuh tempo berada dalam interval revisi dan setelah awal pelacakan, dan rencana bawaan sudah diterima saat jatuh tempo. Misalnya penerimaan pukul 15.00 dapat menghasilkan jadwal 17.00 pada hari yang sama, sementara jadwal 07.00 dimulai pada tanggal berikutnya yang sesuai.

Indeks unik `(revision_id, local_date)` melindungi pembentukan idempoten. Pemanggilan memakai transaksi dengan kunci anggota dan penulisan per kelompok. Proses berjalan saat inisialisasi, pembacaan kondisi, permintaan agenda, pencatatan, dan mutasi jadwal. Jendela biasa mencakup tujuh hari ke depan. Evaluasi melihat 14 hari dan pencatatan retrospektif dibatasi 30 hari. Permintaan agenda maksimal 31 hari.

Watermark `generated_through_utc` menunjukkan batas riwayat kontinu yang telah dikerjakan sejak awal pelacakan. Setiap pemanggilan dapat mengerjakan potongan backlog terbatas sekaligus memprioritaskan jendela terbaru. Pembentukan jendela terbaru atau pilihan agenda tidak menggeser watermark melewati celah lama. Respons agenda dapat menandai `historyIncomplete` untuk tanggal yang masih berada di celah.

Database menyimpan `open`, `completed`, atau `cancelled`. Saat dibaca, status menjadi `upcoming`, `due`, `overdue`, selesai tepat waktu atau terlambat, `missed`, atau `cancelled`. Jadwal dengan jendela yang telah ditutup dapat tetap tercatat sebagai riwayat. Fase kalender dapat menampilkan status dan snapshot dari endpoint yang sama.
