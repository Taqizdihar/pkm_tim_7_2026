# Rawat Bersama

Anggota memilih sejumlah Pet aktif dengan kepemilikan yang dikonfirmasi untuk satu jenis dan tindakan. Satu Pet kelompok dapat mewakili banyak tanaman atau hewan. Database membuat satu log fisik per Pet dan memakai `batch_id` yang sama untuk kegiatan tersebut.

Layanan mengurutkan ID Pet dan mencocokkan kesempatan masing-masing, dengan zona waktunya. Tanggal retrospektif dibaca sebagai jam setempat di zona setiap Pet yang dipilih, atau sesuai zona kegiatan saat kegiatan ditargetkan secara eksplisit. Pemetaan opsional `occurrence_ids` memilih satu ID kegiatan per Pet. Pencocokan otomatis mengikuti aturan waktu yang sama dengan perawatan sendiri.

Respons memuat jumlah Pet, jumlah yang diwakili, jumlah kegiatan yang selesai, jumlah catatan di luar jadwal, dan ringkasan hasil tiap Pet. Kegagalan validasi atau penulisan membatalkan satu batch. Retry dengan UUID yang sama tidak mengulang log, efek, progres, atau kegiatan. Jurnal menampilkan satu rangkuman Rawat Bersama dengan rincian tiap Pet.
