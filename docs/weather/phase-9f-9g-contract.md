# Kontrak Phase 9F dan Phase 9G

## Phase 9F

Gunakan [registri target tutorial](../tutorial/tutorial-target-contract.md) untuk membuka Cuaca Tani, menjelaskan pilihan lokasi, berpindah dari hasil pencarian ke konfirmasi, membaca prakiraan, lalu meninjau bagian cuaca di agenda. Gunakan contoh atau akun uji yang jelas bila latihan perlu meminta lokasi atau menyimpan perubahan. Tunggu target yang benar-benar terlihat. Pertimbangkan keadaan tanpa lokasi, penolakan izin, prakiraan tersimpan, dan lokasi yang baru dihapus.

Panduan Phase 9F membuka Cuaca Tani dan pemilih lokasi melalui adapter, lalu menjelaskan opsi perangkat, pencarian, prakiraan, sumber, dan saran menurut ketersediaan. Meminta izin GPS, menyimpan lokasi, menghapus lokasi, memilih berbagi konteks AI, dan mengirim pesan tetap merupakan aksi anggota di alur biasa. Lihat [kontrak interaksi](../tutorial/safe-interactions.md).

## Phase 9G

Cache cuaca pribadi berada di memori sesi dan API memakai `Cache-Control: private, no-store`. Service worker mendatang dapat menyimpan aset statis publik sesuai versinya. Untuk API anggota, teruskan ke jaringan dan hormati logout, perubahan akun, serta batas waktu. Rencana dukungan prakiraan luring persisten memerlukan rancangan tersendiri untuk cakupan akun, masa simpan, dan penghapusan.

Saran cuaca dibuat dari respons prakiraan saat diminta. Tabel notifikasi dan alur pengingat perawatan tetap mengikuti kegiatan terjadwal. Kontrak [notifikasi Phase 9G](../notifications/phase-9g-contract.md) melanjutkan siklus hidup notifikasi perawatan.
