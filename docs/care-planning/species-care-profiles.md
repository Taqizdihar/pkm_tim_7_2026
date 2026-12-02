# Standar perawatan per spesies

**Standar Perawatan** pada CMS menampilkan spesies, kategori, thumbnail, status terkini, jumlah kegiatan, dan riwayat versi. Administrator dapat membuat draf kosong untuk spesies baru atau menyalin versi lama. Editor menyimpan catatan penerapan, metode, tahap tumbuh, referensi, tindakan yang berlaku, dan kegiatan yang berurutan.

Hanya draf yang bisa disunting. Pratinjau menampilkan label, waktu, pengulangan, jenis kegiatan, dan petunjuk. Publikasi memerlukan tindakan aktif yang sesuai spesies, petunjuk, konteks, referensi, jadwal yang valid, serta konfirmasi tinjauan administrator. Dua template aktif untuk tindakan dan waktu yang sama harus punya hari mingguan yang tidak tumpang tindih. Pada interval yang tanggal mulainya ditentukan anggota, editor memperlakukan waktu yang sama sebagai potensi konflik.

Publikasi, perpindahan versi lama ke `retired`, dan audit berjalan dalam satu transaksi. Baris spesies dikunci saat pembuatan versi, perubahan status, dan penerimaan anggota. Kunci unik pada kolom generated `published_species_id` membatasi satu versi terbit per spesies. Versi yang dipensiunkan tetap tersedia di riwayat dan pada rencana yang telah menerimanya. Endpoint penghapusan profil tidak tersedia dan referensi anggota juga dilindungi foreign key.

| Profil versi 1 | Template pemeriksaan |
| --- | ---: |
| Sorgum | 3 |
| Kangkung | 3 |
| Sawi | 3 |
| Selada | 3 |
| Melon | 3 |
| Semangka | 3 |
| Cabai | 3 |
| Lele | 4 |
| Nila | 4 |
| Ikan Mas | 4 |
| Ayam Petelur | 5 |

Semua seed berstatus draf. Pengingat pemeriksaan kelembapan, air, pakan, atau kebersihan membantu anggota mengamati dan mengambil keputusan sesuai keadaan. Pemeriksaan tidak memberi efek penyiraman, makan, pemupukan, atau pergantian air. Lihat [sumber dan batas bukti](agricultural-references.md).

Referensi disimpan sebagai JSON terstruktur. Editor menerima bentuk array dari seed lokal sebelumnya. Saat disimpan melalui CMS, `source_json` memakai objek dengan `references`, `cultivationMethod`, dan `growthStage`. Penyusun draf masa depan dapat menggunakan validasi yang sama sebelum menyerahkan hasil pada administrator. Modul ini tidak menggunakan Gemini atau RAG.
