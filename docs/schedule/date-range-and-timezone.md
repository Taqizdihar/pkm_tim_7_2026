# Rentang dan zona waktu agenda

Agenda memakai `GET /api/v1/member/care-occurrences?from=...&to=...&cultivationId=...`. Tanggal berlaku inklusif pada kalender lokal setiap kegiatan. Permintaan dibatasi 31 tanggal, dengan batas perencanaan mendatang dari Phase 9C. Strip memuat tujuh tanggal dan petik bulan mengambil tanggal dalam bulan tersebut saja, sampai batas yang berlaku. Sel tetangga masih dapat dipilih saat data penandanya belum dimuat.

Saat memilih satu Pet, label tanggal memakai zona rencana atau zona yang berlaku pada Pet. Pada **Semua Pet**, tombol **Hari ini** mengikuti zona preferensi anggota, sedangkan item dikelompokkan berdasarkan tanggal setempat masing-masing. Kartu menampilkan zona jadwal. Urutan mengikuti instan UTC, sehingga dua kegiatan pukul 09.00 dalam zona berbeda dapat mempunyai urutan berbeda.

API mengirim `earliestTrackingDate` bila ada pelacakan pada lingkup permintaan. `historyIncomplete` menandai adanya pekerjaan backlog. Rentang yang diminta dibentuk dari revisi yang berlaku. Cache delapan rentang aktif ada di memori komponen dan diinvalidasi saat bootstrap berikutnya membawa keadaan baru. Rangkaian hasil lama diabaikan saat tanggal, lingkup Pet, atau sesi berubah.
