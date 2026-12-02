# Kontrak Phase 9C

Phase 9B menyimpan definisi. Phase 9C dapat membuat `care_schedule_occurrences` idempoten dengan snapshot ID cultivation, kunci sumber, versi profil atau ID aturan sendiri, ID tindakan, label dan jenis tugas, tanggal dan jam lokal, zona IANA, waktu jatuh tempo UTC, batas toleransi UTC, hasil, relasi rekaman perawatan, dan status historis. Kunci idempotensi perlu membedakan definisi, tanggal lokal, dan revisi efektif selama perubahan konfigurasi.

Kejadian historis mempertahankan snapshot ketika waktu diganti, jadwal dinonaktifkan, profil baru terbit, zona Pet berubah, atau Pet diarsipkan. Generasi dibatasi horizon yang dibutuhkan untuk evaluasi. Jadwal bawaan baru berlaku setelah waktu konfirmasi, termasuk saat tanggal setempat sama dengan tanggal mulai. Aturan DST mengikuti pilihan terdokumentasi di [zona waktu](timezone-and-recurrence.md). Gunakan pelaporan hasil pemeriksaan yang berbeda dari perawatan fisik. Pencocokan Rawat Bersama dan individual perlu menentukan satu kejadian yang tepat, mengelola retry, dan menjaga riwayat.

```ts
interface PetCareCondition {
  status: 'unknown' | 'up-to-date' | 'due' | 'needs-care' | 'needs-attention';
  visualState: 'normal' | 'wilted' | 'sick';
  reasons: readonly {code: string; message: string; occurrenceId?: string}[];
  evaluatedAt: string;
}
```

Kontrak ini untuk API mendatang. Evaluasi berkaitan dengan rekaman perawatan dan pengamatan anggota. Log yang belum ada tidak menyatakan status biologis. Indikator virtual Phase 9A dan ekspresinya tetap mengikuti perawatan aktual. Phase 9B tidak membangun histori kejadian, mencatat hasil pemeriksaan, mengurangi metrik, atau mengirim notifikasi.
