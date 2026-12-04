import {
  TUTORIAL_CHAPTER_STEPS,
  type TutorialChapterId,
  type TutorialStepId,
} from '../../../backend/src/modules/member/tutorial-catalog.js';
import type { ActiveScreen } from '../../types/index.ts';
import type { TutorialTarget } from './targets.ts';

export { TUTORIAL_CONTENT_VERSION, type TutorialChapterId, type TutorialStepId } from '../../../backend/src/modules/member/tutorial-catalog.js';

export type TutorialPanel =
  | 'add' | 'add-group' | 'detail' | 'care' | 'care-confirmation' | 'bulk' | 'plan'
  | 'notifications' | 'schedule-editor' | 'schedule-options' | 'calendar' | 'weather' | 'location' | 'chat-photo'
  | 'install-app' | 'push-devices' | 'edit-pet' | 'archive-pet' | 'archived-pet';

export type TutorialAction =
  | 'open-pets' | 'open-add' | 'open-detail' | 'open-care' | 'open-bulk' | 'open-plan'
  | 'open-schedule' | 'open-calendar' | 'previous-week' | 'select-calendar-day' | 'open-schedule-editor' | 'open-notifications'
  | 'open-weather' | 'open-location' | 'open-chat' | 'open-photo' | 'open-history' | 'open-profile' | 'go-home'
  | 'open-install-help' | 'open-push-devices' | 'open-edit-pet' | 'open-archive-pet' | 'open-archived-list'
  | 'open-archived-pet' | 'open-journal' | 'open-journey' | 'open-profile-editor' | 'open-cultivation' | 'advance-cultivation';

export type CultivationDemoView = 'library' | 'intro' | 'playing' | 'paused' | 'replaying' | 'second' | 'last' | 'complete';

export type TutorialPlacement = 'auto' | 'top' | 'bottom' | 'left' | 'right' | 'center';

export interface TutorialAvailability {
  hasPet: boolean;
  hasCare: boolean;
  hasBulk: boolean;
  hasPlan: boolean;
  multiCategory: boolean;
  multiPet: boolean;
  agendaReady: boolean;
  petManagementReady?: boolean;
  conditionReady?: boolean;
  planningReady?: boolean;
  scheduleEditorReady?: boolean;
  hasArchivedPet?: boolean;
}

type AvailabilityRule = keyof TutorialAvailability | 'empty-garden' | 'no-pet-management' | 'no-care' | 'no-plan' | 'no-agenda' | 'no-archived-pet';

export interface TutorialStep {
  id: TutorialStepId;
  chapterId: TutorialChapterId;
  screen: ActiveScreen;
  target?: TutorialTarget;
  title: string;
  description: string;
  panel?: TutorialPanel;
  placement?: TutorialPlacement;
  interaction?: { action: TutorialAction; target: TutorialTarget };
  fallback?: string;
  optional?: boolean;
  when?: AvailabilityRule;
  cultivationView?: CultivationDemoView;
  archivedList?: boolean;
}

type StepContent = Omit<TutorialStep, 'id' | 'chapterId'>;
type StepOptions = Omit<StepContent, 'screen' | 'target' | 'title' | 'description' | 'interaction'> & {
  action?: TutorialAction;
};

function step(
  screen: ActiveScreen,
  target: TutorialTarget | undefined,
  title: string,
  description: string,
  { action, ...options }: StepOptions = {},
): StepContent {
  return { screen, target, title, description, ...options, interaction: action && target ? { action, target } : undefined };
}

export const TUTORIAL_CHAPTERS: ReadonlyArray<{id: TutorialChapterId; title: string; description: string}> = [
  { id: 'intro', title: 'Panduan awal', description: 'Kenali Pet, perawatan, Tutorial Budidaya, jadwal, dan Tanya Tani.' },
  { id: 'introduction', title: 'Mengenal Dewi Sri', description: 'Temukan Pet dan informasi perawatan di Beranda.' },
  { id: 'pet-management', title: 'Menambah dan mengelola Pet', description: 'Pelajari cara menambah, mengubah, mengarsipkan, dan memulihkan Pet.' },
  { id: 'pet-care', title: 'Merawat Pet', description: 'Periksa kondisi Pet, lihat jurnal, dan kenali Perjalanan Tani.' },
  { id: 'cultivation-tutorial', title: 'Belajar Tutorial Budidaya', description: 'Coba panduan menanam dengan animasi, tips, dan langkah yang dapat diulang.' },
  { id: 'care-planning', title: 'Mengatur rencana perawatan', description: 'Baca saran perawatan dan kenali pilihan pengulangan jadwal.' },
  { id: 'schedule', title: 'Menggunakan jadwal', description: 'Pilih tanggal dan lihat kegiatan yang perlu dicatat.' },
  { id: 'notifications', title: 'Melihat pengingat', description: 'Kenali pengingat yang muncul saat Anda membuka Dewi Sri.' },
  { id: 'weather', title: 'Melihat cuaca kebun', description: 'Temukan pilihan lokasi dan baca prakiraan untuk tempat budidaya.' },
  { id: 'consultation', title: 'Bertanya kepada Tanya Tani', description: 'Temukan kolom pertanyaan, pilihan foto, dan riwayat percakapan.' },
  { id: 'profile', title: 'Mengatur aplikasi', description: 'Temukan pengaturan profil, foto, kata sandi, dan bantuan.' },
  { id: 'app-installation', title: 'Memasang Dewi Sri', description: 'Lihat pilihan untuk membuka aplikasi dari layar utama.' },
  { id: 'device-notifications', title: 'Mengaktifkan notifikasi perangkat', description: 'Kenali izin dan cara mengelola pengingat pada perangkat.' },
];

const missingPet = 'Tambahkan Pet untuk melihat kondisi dan pilihan perawatannya.';
const missingPlan = 'Rencana perawatan tersedia untuk Pet aktif yang sudah dikonfirmasi jika fitur ini sudah siap.';
const missingEvents = 'Belum ada kegiatan yang bisa ditampilkan pada tanggal ini. Pilih tanggal lain setelah memiliki jadwal.';
const missingForecast = 'Prakiraan muncul setelah lokasi budidaya dipilih dan data cuaca tersedia.';
const missingReminder = 'Bagian ini muncul jika ada pengingat yang sesuai. Pengaturan pengingat tersedia di Profil.';
const missingLesson = 'Contoh pelajaran belum bisa ditampilkan. Anda dapat membaca petunjuk ini dan melanjutkan.';

const content: Record<TutorialStepId, StepContent> = {
  welcome: step('beranda', 'home.header', 'Selamat datang di Dewi Sri',
    'Gunakan Dewi Sri untuk mengingat jadwal dan mencatat perawatan tanaman, ikan, atau ayam Anda.'),
  'pet.focus': step('beranda', 'home.focused-pet', 'Pet di Beranda',
    'Pet ini mewakili tanaman atau hewan yang benar-benar Anda rawat. Beranda menampilkan satu Pet dalam satu waktu.',
    { when: 'hasPet', fallback: missingPet }),
  'pet.empty': step('beranda', 'home.add-pet-empty-state', 'Pet di Beranda',
    'Pet mewakili tanaman atau hewan yang Anda rawat. Setelah menambah Pet, Anda bisa melihat kondisi dan mencatat perawatannya.',
    { when: 'empty-garden' }),
  'pet.unavailable': step('beranda', 'home.pet-unavailable', 'Pengelolaan Pet sedang disiapkan',
    'Saat pengelolaan Pet sudah siap, Anda dapat menambah tanaman atau hewan yang Anda rawat.',
    { when: 'no-pet-management' }),
  'pet.categories': step('beranda', 'home.category-navigation', 'Kategori Pet',
    'Gunakan tab untuk melihat Pet dari kategori berbeda, seperti Tanaman, Ikan, dan Ayam.',
    { when: 'multiCategory', optional: true }),
  'pet.pick': step('beranda', 'home.select-pet', 'Pilih Pet',
    'Jika ada beberapa Pet dalam kategori yang sama, gunakan Pilih Pet untuk menentukan Pet yang tampil di Beranda.',
    { when: 'multiPet', optional: true }),
  'pet.reaction': step('beranda', 'home.pet-interaction', 'Reaksi Pet virtual',
    'Ketukan ringan pada Pet menampilkan reaksi. Untuk mencatat kegiatan yang benar-benar Anda lakukan, gunakan Rawat.',
    { when: 'hasPet', optional: true }),
  'pet.info': step('beranda', 'home.pet-information', 'Informasi Pet',
    'Buka informasi Pet untuk melihat kondisi dan rincian perawatannya.',
    { when: 'hasPet', action: 'open-detail' }),
  'pet.condition': step('beranda', 'pet-detail.condition', 'Kondisi Pet',
    'Baca ringkasan kondisi untuk melihat perawatan yang sudah tercatat dan hal yang perlu diperiksa.',
    { when: 'hasPet', panel: 'detail', fallback: 'Rincian kondisi mengikuti ketersediaan catatan dan jadwal Pet.' }),
  'home.return': step('beranda', 'navigation.home', 'Beranda',
    'Gunakan menu Beranda untuk kembali ke Pet dan ringkasan kegiatan hari ini.'),
  'pet.library': step('beranda', 'home.my-pets', 'Pet Saya',
    'Buka Pet Saya untuk melihat daftar tanaman dan hewan yang Anda rawat.',
    { when: 'petManagementReady', action: 'open-pets', fallback: 'Pet Saya tersedia ketika pengelolaan Pet sudah siap.' }),
  'pet.add': step('pet_saya', 'pet-list.add-pet', 'Tambah Pet',
    'Buka formulir ini untuk melihat cara menambahkan tanaman atau hewan.',
    { when: 'petManagementReady', action: 'open-add', fallback: 'Formulir Tambah Pet tersedia ketika pengelolaan Pet sudah siap.' }),
  'pet.category': step('pet_saya', 'add-pet.category', 'Kategori budidaya',
    'Pilih kategori yang sesuai dengan budidaya Anda. Pilihan jenis di bawahnya akan ikut berubah.',
    { when: 'petManagementReady', panel: 'add' }),
  'pet.species': step('pet_saya', 'add-pet.species', 'Jenis budidaya',
    'Pilih jenis yang paling sesuai dengan tanaman atau hewan Anda.',
    { when: 'petManagementReady', panel: 'add', fallback: 'Pilihan jenis muncul setelah katalog budidaya berhasil dimuat.' }),
  'pet.preview': step('pet_saya', 'add-pet.preview', 'Pratinjau Pet',
    'Lihat bagaimana Pet dari jenis ini akan tampil di Beranda.',
    { when: 'petManagementReady', panel: 'add', optional: true, fallback: 'Pratinjau muncul untuk jenis yang tersedia di katalog.' }),
  'pet.name': step('pet_saya', 'add-pet.name', 'Nama Pet',
    'Beri nama yang mudah Anda kenali, misalnya Kangkung depan rumah.', { when: 'petManagementReady', panel: 'add' }),
  'pet.mode': step('pet_saya', 'add-pet.representation', 'Satu atau kelompok',
    'Pilih satu tanaman atau hewan, atau wakili beberapa dalam satu kelompok, seperti satu kandang atau satu kolam.',
    { when: 'petManagementReady', panel: 'add' }),
  'pet.quantity': step('pet_saya', 'add-pet.quantity', 'Jumlah dalam kelompok',
    'Pilihan kelompok menampilkan kolom ini. Isikan jumlah tanaman atau hewan yang diwakili Pet.',
    { when: 'petManagementReady', panel: 'add-group', optional: true }),
  'pet.save': step('pet_saya', 'add-pet.submit', 'Periksa sebelum menambah',
    'Saat menambah Pet, periksa kembali jenis, nama, dan jumlah. Gunakan Tambahkan Pet setelah semuanya sesuai.',
    { when: 'petManagementReady', panel: 'add' }),
  'pet.manage-active': step('pet_saya', 'pet-list.tutorial-item', 'Buka Pet yang sudah ada',
    'Pilih Pet dari daftar Aktif untuk melihat detail dan pilihan pengelolaannya.',
    { when: 'hasPet', action: 'open-detail' }),
  'pet.edit': step('pet_saya', 'pet-detail.edit', 'Ubah Pet',
    'Pilih Ubah Pet untuk membuka formulir. Panduan hanya menampilkan isinya.',
    { when: 'hasPet', panel: 'detail', action: 'open-edit-pet' }),
  'pet.edit-fields': step('pet_saya', 'add-pet.name', 'Nama dan jumlah Pet',
    'Ubah nama agar Pet mudah dikenali. Untuk Pet kelompok, sesuaikan jumlah tanaman atau hewan sebelum menyimpan.',
    { when: 'hasPet', panel: 'edit-pet' }),
  'pet.archive': step('pet_saya', 'pet-detail.archive', 'Arsipkan Pet',
    'Arsipkan Pet yang sudah dipanen atau tidak lagi dirawat. Riwayatnya tetap dapat dibuka.',
    { when: 'hasPet', panel: 'detail', action: 'open-archive-pet' }),
  'pet.archive-review': step('pet_saya', 'pet-archive.review', 'Periksa sebelum mengarsipkan',
    'Pilih alasan pengarsipan. Saat Pet benar-benar diarsipkan, jadwalnya dinonaktifkan dan catatannya tetap tersimpan.',
    { when: 'hasPet', panel: 'archive-pet' }),
  'pet.archived': step('pet_saya', 'pet-list.archived', 'Temukan Pet yang diarsipkan',
    'Pilih tab Arsip untuk melihat Pet yang sudah dipindahkan dari daftar Aktif.',
    { when: 'petManagementReady', action: 'open-archived-list' }),
  'pet.archived-item': step('pet_saya', 'pet-list.tutorial-item', 'Buka Pet di arsip',
    'Pilih satu Pet untuk melihat alasan pengarsipan dan pilihan untuk memulihkannya.',
    { when: 'hasArchivedPet', archivedList: true, action: 'open-archived-pet' }),
  'pet.restore': step('pet_saya', 'pet-detail.restore', 'Pulihkan Pet',
    'Saat mulai merawat Pet ini lagi, pilih Pulihkan Pet. Setelah itu, periksa jadwal yang masih diperlukan.',
    { when: 'hasArchivedPet', panel: 'archived-pet', archivedList: true }),
  'pet.archive-empty': step('pet_saya', 'pet-list.archived', 'Pulihkan dari tab Arsip',
    'Jika ada Pet di Arsip, buka detailnya dan pilih Pulihkan Pet. Saat ini, belum ada Pet yang diarsipkan.',
    { when: 'no-archived-pet', archivedList: true }),
  'care.home-condition': step('beranda', 'home.pet-condition', 'Pet perlu perhatian?',
    'Ringkasan ini membantu Anda melihat apakah ada kegiatan yang belum tercatat.',
    { when: 'hasPet', optional: true, fallback: 'Ringkasan kondisi muncul setelah pencatatan dan jadwal untuk Pet tersedia.' }),
  'care.record': step('beranda', 'home.care', 'Catat setelah merawat',
    'Rawat tanaman atau hewan terlebih dahulu. Setelah itu, gunakan tombol Rawat pada Pet terkonfirmasi untuk mencatat kegiatan.',
    { when: 'hasCare', action: 'open-care', fallback: 'Rawat tersedia untuk Pet aktif yang telah dikonfirmasi dan memiliki pilihan perawatan.' }),
  'care.empty': step('beranda', 'home.care', 'Perawatan Pet',
    'Untuk mencatat perawatan, Anda memerlukan Pet aktif yang sudah dikonfirmasi dan memiliki pilihan perawatan.',
    { when: 'no-care' }),
  'care.actions': step('beranda', 'care.action-list', 'Pilih kegiatan perawatan',
    'Pilih kegiatan yang sesuai dengan yang Anda lakukan, misalnya memberi pakan atau menyiram.',
    { panel: 'care', when: 'hasCare' }),
  'care.confirmation': step('beranda', 'care.confirmation', 'Konfirmasi perawatan',
    'Centang konfirmasi setelah kegiatan benar-benar dilakukan. Waktu kegiatan dapat Anda sesuaikan sebelum mencatat.',
    { panel: 'care-confirmation', when: 'hasCare', optional: true }),
  'care.summary': step('beranda', 'pet-detail.condition-summary', 'Ringkasan kondisi',
    'Periksa kegiatan yang sudah dicatat atau masih perlu diperhatikan. Status Pet mengikuti catatan perawatannya.',
    { panel: 'detail', when: 'conditionReady', optional: true }),
  'care.reasons': step('beranda', 'pet-detail.condition-reasons', 'Alasan kondisi Pet',
    'Periksa alasannya untuk mengetahui kegiatan atau laporan yang perlu ditindaklanjuti.',
    { panel: 'detail', when: 'hasPet', optional: true, fallback: 'Alasan ditampilkan ketika ada kondisi yang perlu dijelaskan.' }),
  'care.next': step('beranda', 'pet-detail.next-care', 'Perawatan berikutnya',
    'Jika sudah ada jadwal, bagian ini menampilkan kegiatan perawatan berikutnya.',
    { panel: 'detail', when: 'hasPet', optional: true, fallback: 'Perawatan berikutnya tampil setelah ada jadwal yang sesuai.' }),
  'care.adherence': step('beranda', 'pet-detail.adherence', 'Ringkasan catatan',
    'Lihat berapa kegiatan terjadwal yang telah Anda catat pada periode yang ditampilkan.',
    { panel: 'detail', when: 'hasPet', optional: true, fallback: 'Ringkasan mengikuti kegiatan terjadwal yang telah dilacak untuk Pet ini.' }),
  'care.bulk': step('beranda', 'home.bulk-care', 'Rawat Bersama',
    'Buka Rawat Bersama untuk melihat cara mencatat satu kegiatan pada beberapa Pet sejenis.',
    { action: 'open-bulk', when: 'hasBulk', optional: true }),
  'care.bulk-selection': step('beranda', 'care.bulk-selection', 'Pet yang sudah dirawat',
    'Pilih hanya Pet sejenis yang benar-benar Anda rawat dalam kegiatan yang sama.',
    { panel: 'bulk', when: 'hasBulk' }),
  'care.bulk-confirmation': step('beranda', 'care.bulk-confirmation', 'Konfirmasi perawatan bersama',
    'Catat kegiatan bersama setelah Anda memeriksa pilihan Pet dan mengonfirmasi bahwa semuanya sudah dirawat.',
    { panel: 'bulk', when: 'hasBulk' }),
  'plan.open': step('beranda', 'pet-detail.care-plan', 'Rencana perawatan',
    'Buka rencana untuk melihat rutinitas yang disarankan dan jadwal yang dapat Anda atur sendiri.',
    { panel: 'detail', action: 'open-plan', when: 'hasPlan',
      fallback: 'Rencana muncul pada Pet yang sudah dikonfirmasi. Pilih Lanjut untuk melihat rencana dari Pet lain yang sesuai.' }),
  'plan.unavailable': step('beranda', 'home.my-pets', 'Kapan rencana tersedia',
    missingPlan, { when: 'no-plan' }),
  'plan.recommended': step('beranda', 'pet-detail.recommended-plan', 'Rencana yang disarankan',
    'Baca kegiatan dan waktunya, lalu pertimbangkan mana yang sesuai dengan budidaya Anda.',
    { panel: 'plan', when: 'hasPlan', optional: true,
      fallback: 'Saran tampil jika sudah ada rencana yang diterbitkan untuk jenis Pet ini.' }),
  'plan.accept': step('beranda', 'pet-detail.accept-plan', 'Terima rencana yang sesuai',
    'Saat Anda menerima rencana yang sesuai, kegiatan dari rencana itu masuk ke Jadwal.',
    { panel: 'plan', when: 'hasPlan', optional: true,
      fallback: 'Pilihan menerima muncul ketika ada rekomendasi yang dapat diterapkan.' }),
  'plan.custom': step('beranda', 'pet-detail.custom-plan', 'Jadwal sendiri',
    'Atur jadwal sesuai waktu dan kebutuhan budidaya Anda. Pilihan ini tersedia untuk Pet yang sudah dikonfirmasi.',
    { panel: 'plan', when: 'hasPlan' }),
  'plan.schedule': step('jadwal', 'schedule.add', 'Buka formulir jadwal',
    'Buka Tambah untuk melihat pilihan jadwal perawatan.',
    { when: 'scheduleEditorReady', action: 'open-schedule-editor' }),
  'plan.recurrence': step('jadwal', 'schedule.recurrence', 'Pengulangan kegiatan',
    'Tentukan apakah kegiatan dilakukan setiap hari, pada hari tertentu, atau setiap beberapa hari.',
    { panel: 'schedule-editor', when: 'scheduleEditorReady', optional: true,
      fallback: 'Pilihan pengulangan muncul saat pengaturan rencana perawatan tersedia.' }),
  'plan.weekdays': step('jadwal', 'schedule.weekdays', 'Hari dalam satu minggu',
    'Untuk jadwal mingguan, centang hari yang sesuai, misalnya Senin dan Kamis.',
    { panel: 'schedule-editor', when: 'planningReady', optional: true,
      fallback: 'Pilihan hari muncul saat Anda memilih pengulangan mingguan.' }),
  'plan.interval': step('jadwal', 'schedule.interval', 'Jarak antar kegiatan',
    'Untuk kegiatan berkala, isikan jarak hari antara satu kegiatan dan kegiatan berikutnya.',
    { panel: 'schedule-editor', when: 'planningReady', optional: true,
      fallback: 'Kolom jarak hari muncul saat Anda memilih pengulangan setiap beberapa hari.' }),
  'plan.timezone': step('jadwal', 'schedule.timezone', 'Zona waktu jadwal',
    'Sesuaikan zona waktu dengan lokasi budidaya. Zona waktu menentukan kapan kegiatan ditampilkan.',
    { panel: 'schedule-options', when: 'planningReady', optional: true }),
  'plan.grace': step('jadwal', 'schedule.grace-period', 'Toleransi waktu',
    'Toleransi waktu memberi waktu tambahan sebelum kegiatan ditandai belum tercatat.',
    { panel: 'schedule-options', when: 'planningReady', optional: true }),
  'plan.save': step('jadwal', 'schedule.submit', 'Simpan jadwal perawatan',
    'Periksa Pet, kegiatan, dan waktu sebelum menggunakan Simpan jadwal.',
    { panel: 'schedule-editor', when: 'scheduleEditorReady' }),
  'schedule.open': step('beranda', 'navigation.schedule', 'Jadwal perawatan',
    'Buka Jadwal untuk melihat kegiatan perawatan pada tanggal yang Anda pilih.', { action: 'open-schedule' }),
  'schedule.empty': step('jadwal', undefined, 'Ketersediaan kalender',
    'Kalender kegiatan belum tersedia di akun ini. Buka Jadwal untuk melihat rutinitas yang tersedia.', { when: 'no-agenda' }),
  'schedule.week': step('jadwal', 'schedule.week-strip', 'Tanggal kegiatan',
    'Pilih tanggal pada baris minggu untuk melihat kegiatan hari itu. Jika belum ada kegiatan, ringkasannya akan memberi tahu Anda.',
    { when: 'agendaReady' }),
  'schedule.previous-week': step('jadwal', 'schedule.previous-week', 'Pindah ke minggu sebelumnya',
    'Gunakan panah kiri untuk melihat tanggal pada minggu sebelumnya.',
    { when: 'agendaReady', action: 'previous-week', optional: true }),
  'schedule.month': step('jadwal', 'schedule.calendar-picker', 'Kalender bulanan',
    'Buka kalender bulanan untuk memilih tanggal di bulan yang sama atau bulan lain.',
    { when: 'agendaReady', action: 'open-calendar' }),
  'schedule.calendar': step('jadwal', 'schedule.month-calendar', 'Tanggal dalam satu bulan',
    'Kalender membantu Anda melihat pilihan tanggal sebelum kembali ke kegiatan harian.',
    { when: 'agendaReady', panel: 'calendar' }),
  'schedule.choose-date': step('jadwal', 'schedule.tutorial-date', 'Coba pilih tanggal',
    'Pilih tanggal yang disorot untuk kembali ke daftar kegiatan pada tanggal itu.',
    { when: 'agendaReady', panel: 'calendar', action: 'select-calendar-day', optional: true }),
  'schedule.today': step('jadwal', 'schedule.today', 'Kembali ke hari ini',
    'Tombol Hari ini mengembalikan tanggal ke hari ini saat Anda sedang melihat tanggal lain.',
    { when: 'agendaReady', optional: true }),
  'schedule.progress': step('jadwal', 'schedule.progress', 'Ringkasan kegiatan harian',
    'Lihat berapa kegiatan untuk tanggal terpilih yang sudah tercatat, atau apakah hari itu masih kosong.',
    { when: 'agendaReady' }),
  'schedule.filter': step('jadwal', 'schedule.pet-filter', 'Jadwal satu Pet',
    'Gunakan pilihan Pet untuk melihat jadwal satu tanaman, hewan, atau kelompok saja.', { optional: true }),
  'schedule.activity-filter': step('jadwal', 'schedule.activity-filter', 'Status kegiatan',
    'Pilih status untuk membatasi daftar, misalnya kegiatan yang belum selesai.', { when: 'agendaReady', optional: true }),
  'schedule.timeline': step('jadwal', 'schedule.timeline', 'Urutan kegiatan',
    'Kegiatan ditampilkan menurut waktu perawatan. Buka suatu kegiatan untuk melihat rinciannya.',
    { when: 'agendaReady', optional: true, fallback: missingEvents }),
  'schedule.complete': step('jadwal', 'schedule.occurrence-complete', 'Catat kegiatan terjadwal',
    'Setelah kegiatan benar-benar dilakukan, buka pencatatan pada kegiatan tersebut.',
    { when: 'agendaReady', optional: true, fallback: 'Tombol catat tampil ketika ada kegiatan yang bisa dicatat.' }),
  'schedule.manage': step('jadwal', 'schedule.manage-definitions', 'Kelola rutinitas',
    'Buka Kelola jadwal untuk meninjau kegiatan berulang dan jadwal yang aktif.',
    { when: 'agendaReady', optional: true }),
  'schedule.add': step('jadwal', 'schedule.add', 'Tambah jadwal perawatan',
    'Atur rutinitas dengan memilih Pet, perawatan, dan waktunya.',
    { when: 'scheduleEditorReady', action: 'open-schedule-editor',
      fallback: 'Tambah jadwal tersedia setelah fitur siap dan Anda memiliki Pet terkonfirmasi dengan pilihan perawatan.' }),
  'notifications.open': step('beranda', 'notifications.bell', 'Pengingat perawatan',
    'Buka lonceng untuk melihat pengingat perawatan yang ada di Dewi Sri.', { action: 'open-notifications' }),
  'notifications.inbox': step('beranda', 'notifications.inbox', 'Kotak pengingat',
    'Buka lonceng di Beranda untuk menemukan pengingat. Saat pengingat aktif, kegiatan yang tiba waktunya atau belum dicatat dapat muncul di sini.',
    { panel: 'notifications' }),
  'notifications.filter': step('beranda', 'notifications.filter', 'Saring pengingat',
    'Gunakan pilihan Tampilkan untuk melihat semua pengingat, yang belum dibaca, atau yang masih aktif.',
    { panel: 'notifications', optional: true, fallback: missingReminder }),
  'notifications.unread': step('beranda', 'notifications.unread', 'Pengingat belum dibaca',
    'Tulisan Belum dibaca membantu Anda mengenali pengingat yang masih baru.',
    { panel: 'notifications', optional: true, fallback: 'Saat ada pengingat baru, tulisan Belum dibaca akan tampil pada kartunya.' }),
  'notifications.activity': step('beranda', 'notifications.open-activity', 'Kegiatan dari pengingat',
    'Gunakan Lihat kegiatan untuk membuka rincian perawatan yang berkaitan dengan pengingat.',
    { panel: 'notifications', optional: true, fallback: missingReminder }),
  'notifications.read-all': step('beranda', 'notifications.mark-all-read', 'Tandai semua dibaca',
    'Gunakan tombol ini setelah selesai membaca pengingat untuk menghapus tanda Belum dibaca sekaligus.',
    { panel: 'notifications', optional: true, fallback: missingReminder }),
  'weather.open': step('beranda', 'home.weather', 'Cuaca Tani',
    'Buka Cuaca Tani untuk melihat prakiraan yang membantu Anda merencanakan perawatan.', { action: 'open-weather' }),
  'weather.location': step('beranda', 'weather.location', 'Lokasi prakiraan',
    'Cuaca Tani memakai lokasi budidaya pilihan Anda. Gunakan pilihan lokasi untuk menentukan tempat yang ingin dipantau.',
    { panel: 'weather', fallback: 'Atur lokasi budidaya di Cuaca Tani untuk mulai melihat prakiraan jika layanan tersedia.' }),
  'weather.picker': step('beranda', 'weather.change-location', 'Pilihan lokasi budidaya',
    'Buka pilihan lokasi untuk melihat cara memilih tempat budidaya.',
    { panel: 'weather', action: 'open-location', optional: true,
      fallback: 'Pemilih lokasi dapat dibuka dari Cuaca Tani ketika layanan cuaca tersedia.' }),
  'weather.device': step('beranda', 'location.device', 'Lokasi perangkat',
    'Gunakan lokasi perangkat saat Anda sedang berada di tempat budidaya. Ponsel dapat meminta izin sebelum melanjutkan.',
    { panel: 'location', optional: true, fallback: 'Pilihan lokasi perangkat bergantung pada dukungan perangkat dan sambungan.' }),
  'weather.search': step('beranda', 'location.search', 'Cari lokasi dengan nama',
    'Cari nama kota atau kecamatan. Pilih hasil yang tepat dan periksa lokasinya sebelum menyimpan.',
    { panel: 'location', optional: true }),
  'weather.current': step('beranda', 'weather.current', 'Cuaca saat ini',
    'Periksa suhu dan cuaca di lokasi budidaya. Waktu pembaruan membantu Anda melihat kapan data diambil.',
    { panel: 'weather', optional: true, fallback: missingForecast }),
  'weather.hourly': step('beranda', 'weather.hourly', 'Prakiraan per jam',
    'Lihat perkiraan cuaca dan peluang hujan dalam beberapa jam ke depan.',
    { panel: 'weather', optional: true, fallback: missingForecast }),
  'weather.daily': step('beranda', 'weather.daily', 'Prakiraan beberapa hari',
    'Periksa perkiraan hujan dan suhu untuk merencanakan kegiatan beberapa hari ke depan.',
    { panel: 'weather', optional: true, fallback: missingForecast }),
  'weather.advisory': step('beranda', 'weather.advisory', 'Saran sesuai cuaca',
    'Baca saran untuk mengetahui apa yang perlu diperiksa di kebun, kolam, atau kandang.',
    { panel: 'weather', optional: true, fallback: 'Saran dapat muncul jika prakiraan masih baru dan sesuai dengan kebutuhan budidaya.' }),
  'weather.source': step('beranda', 'weather.source', 'Sumber prakiraan',
    'Perhatikan sumber dan kesegaran data. Sebelum merawat, periksa juga keadaan sebenarnya di lokasi budidaya.',
    { panel: 'weather', optional: true }),
  'schedule.weather': step('jadwal', 'schedule.weather-summary', 'Cuaca di Jadwal',
    'Jika tanggal ini tercakup prakiraan, ringkasan cuaca membantu Anda menyiapkan kegiatan di hari tersebut.',
    { when: 'agendaReady', optional: true, fallback: 'Cuaca di Jadwal mengikuti tanggal yang dipilih dan ketersediaan prakiraan.' }),
  'chat.open': step('beranda', 'navigation.tanya-tani', 'Tanya Tani',
    'Buka Tanya Tani untuk mencari informasi tentang merawat tanaman dan ternak.', { action: 'open-chat' }),
  'chat.question': step('chat_ai', 'chat.question-input', 'Tulis pertanyaan',
    'Ceritakan jenis dan kondisi yang Anda lihat. Misalnya, “Mengapa daun kangkung saya menguning?”'),
  'chat.photo': step('chat_ai', 'chat.photo', 'Foto kondisi',
    'Buka pilihan lampiran untuk melihat cara menambahkan foto kondisi tanaman atau hewan.', { action: 'open-photo' }),
  'chat.photo-options': step('chat_ai', 'chat.photo-options', 'Kamera atau galeri',
    'Saat berkonsultasi, Anda bisa mengambil foto atau memilih foto yang sudah ada.',
    { panel: 'chat-photo' }),
  'chat.weather': step('chat_ai', 'chat.weather-context', 'Sertakan prakiraan cuaca',
    'Jika pertanyaan terkait cuaca, Anda dapat memilih untuk menyertakan prakiraan kebun.',
    { optional: true, fallback: 'Pilihan ini muncul jika tersedia prakiraan baru dan konsultasi AI mendukungnya.' }),
  'chat.send': step('chat_ai', 'chat.send', 'Kirim pertanyaan',
    'Gunakan Kirim setelah pertanyaan siap. Jika AI belum tersedia, Tanya Tani menampilkan status layanan atau petunjuk lokal.'),
  'chat.new': step('chat_ai', 'chat.new', 'Percakapan baru',
    'Mulai percakapan terpisah jika Anda ingin bertanya tentang topik lain.',
    { optional: true, fallback: 'Tombol percakapan baru tampil saat Anda sedang membuka percakapan.' }),
  'chat.history': step('chat_ai', 'chat.history', 'Riwayat konsultasi',
    'Buka Riwayat untuk menemukan kembali percakapan yang tersimpan.',
    { action: 'open-history' }),
  'chat.history-page': step('chat_history', 'chat.history-page', 'Percakapan tersimpan',
    'Pilih percakapan dari daftar untuk membacanya kembali. Daftar akan kosong jika Anda belum pernah berkonsultasi.'),
  'profile.open': step('beranda', 'navigation.profile', 'Profil',
    'Buka Profil untuk menemukan pengaturan aplikasi dan bantuan.', { action: 'open-profile' }),
  'profile.text': step('pengaturan', 'profile.text-size', 'Ukuran tulisan',
    'Pilih ukuran tulisan yang paling nyaman. Contoh tulisan di bawah pilihan mengikuti ukurannya.'),
  'profile.sound': step('pengaturan', 'profile.sound', 'Suara aplikasi',
    'Atur suara yang terdengar saat memilih atau merawat Pet.'),
  'profile.reminders': step('pengaturan', 'profile.in-app-reminders', 'Pengaturan pengingat',
    'Atur pengingat perawatan yang muncul saat Anda membuka Dewi Sri.'),
  'profile.location': step('pengaturan', 'profile.weather-location', 'Lokasi budidaya',
    'Pilih lokasi yang dipakai untuk prakiraan cuaca kebun, kolam, atau kandang.',
    { optional: true, fallback: 'Pengaturan lokasi tersedia saat layanan cuaca siap.' }),
  'profile.timezone': step('pengaturan', 'profile.cultivation-timezone', 'Zona waktu budidaya',
    'Gunakan zona waktu budidaya untuk menentukan jam dan tanggal perawatan pada jadwal.',
    { optional: true }),
  'profile.sky': step('pengaturan', 'profile.weather-sky-mode', 'Tampilan langit Beranda',
    'Pilih apakah tampilan langit mengikuti waktu saja atau juga mengikuti kondisi cuaca.',
    { optional: true }),
  'profile.edit': step('pengaturan', 'profile.edit', 'Ubah profil',
    'Buka Ubah profil untuk memeriksa nama panggilan dan informasi kebun Anda.', {action:'open-profile-editor'}),
  'profile.edit-fields': step('edit_profile', 'profile.edit-fields', 'Informasi profil',
    'Sesuaikan nama panggilan, kota atau kabupaten, dan jenis budidaya yang Anda minati. Hubungi pengelola untuk mengubah identitas masuk.'),
  'profile.avatar': step('edit_profile', 'profile.avatar', 'Foto profil',
    'Di luar panduan, pilih Ganti foto dan simpan perubahan setelah pratinjau sesuai.'),
  'profile.password': step('pengaturan', 'profile.password', 'Ubah kata sandi',
    'Buka Ubah Kata Sandi dari Profil saat perlu mengganti kata sandi akun. Gunakan kata sandi yang hanya Anda ketahui.'),
  'profile.guide': step('pengaturan', 'profile.tutorial', 'Buka kembali panduan',
    'Buka Cara memakai Dewi Sri saat perlu bantuan. Anda dapat membaca petunjuk tertulis atau mengulang satu panduan.'),
  'journal.open': step('beranda', 'home.care-journal', 'Buka Jurnal Perawatan',
    'Di bagian Panduan & catatan pada Beranda, buka Jurnal perawatan untuk membaca kegiatan yang sudah tercatat.',
    {action:'open-journal'}),
  'journal.records': step('jurnal', 'journal.records', 'Baca catatan perawatan',
    'Jurnal memuat nama Pet, kegiatan, dan waktunya. Kondisi Pet virtual mengikuti catatan ini. Periksa langsung tanaman atau hewan untuk mengetahui kesehatannya.'),
  'journey.open': step('beranda', 'home.farm-journey', 'Buka Perjalanan Tani',
    'Pilih Perjalanan tani di Beranda untuk melihat perkembangan kebiasaan perawatan di aplikasi.',
    {action:'open-journey'}),
  'journey.rank': step('rank_petani', 'journey.rank', 'Jenjang perawatan',
    'Jenjang naik seiring bertambahnya catatan perawatan. Gunakan catatan tersebut sebagai pengingat kebiasaan merawat.'),
  'journey.points': step('rank_petani', 'journey.points', 'Poin aplikasi',
    'Poin harian mencatat aktivitas di Dewi Sri. Untuk menilai hasil budidaya, lihat kondisi tanaman, hewan, atau hasil panen secara langsung.'),
  'cultivation.discovery': step('beranda', 'home.cultivation-guide', 'Belajar cara budidaya',
    'Tutorial Budidaya berisi contoh cara menanam hingga memanen. Anda dapat belajar kapan saja, termasuk sebelum punya Pet.'),
  'cultivation.open': step('beranda', 'home.cultivation-guide', 'Temukan Tutorial Budidaya',
    'Pilih Tutorial Budidaya di bagian Panduan & catatan pada Beranda.', {action:'open-cultivation'}),
  'cultivation.library': step('tutorial_budidaya', 'cultivation.library', 'Daftar Tutorial Budidaya',
    'Di sini ada tutorial tanaman dan panduan tertulis. Anda dapat membukanya meski belum memiliki Pet.',
    {cultivationView:'library',fallback:missingLesson}),
  'cultivation.select': step('tutorial_budidaya', 'cultivation.species', 'Pilih tanaman',
    'Setiap tanaman punya langkah budidayanya sendiri. Pilih tanaman yang disorot untuk melihat satu contoh.',
    {cultivationView:'library',action:'advance-cultivation',fallback:missingLesson}),
  'cultivation.intro': step('tutorial_budidaya', 'cultivation.intro', 'Baca pengantar tanaman',
    'Bagian atas menampilkan nama tanaman dan cara budidaya yang akan dipelajari.',
    {cultivationView:'intro',fallback:missingLesson}),
  'cultivation.play': step('tutorial_budidaya', 'cultivation.playback', 'Putar contoh budidaya',
    'Sentuh Putar animasi untuk melihat contoh kegiatan. Jika Kurangi Gerak aktif, perhatikan ilustrasi diam.',
    {cultivationView:'intro',action:'advance-cultivation',fallback:missingLesson}),
  'cultivation.pause': step('tutorial_budidaya', 'cultivation.pause', 'Jeda animasi',
    'Pilih Jeda animasi untuk berhenti sejenak dan melihat bagian yang sedang dipraktikkan.',
    {cultivationView:'playing',action:'advance-cultivation',optional:true,fallback:missingLesson}),
  'cultivation.replay': step('tutorial_budidaya', 'cultivation.replay', 'Putar ulang animasi',
    'Pilih Ulangi animasi untuk melihat lagi kegiatan dari awal.',
    {cultivationView:'paused',action:'advance-cultivation',optional:true,fallback:missingLesson}),
  'cultivation.instructions': step('tutorial_budidaya', 'cultivation.instructions', 'Baca petunjuk dan Tips Tani',
    'Baca cara melakukan kegiatan di bawah atau di samping animasi. Tips Tani memberi saran tambahan untuk langkah tersebut.',
    {cultivationView:'replaying',fallback:missingLesson}),
  'cultivation.next': step('tutorial_budidaya', 'cultivation.next', 'Pindah langkah budidaya',
    'Pilih Lanjut untuk membuka langkah berikutnya. Tombol Kembali membuka langkah sebelumnya.',
    {cultivationView:'replaying',action:'advance-cultivation',fallback:missingLesson}),
  'cultivation.progress': step('tutorial_budidaya', 'cultivation.progress', 'Lihat posisi belajar',
    'Angka dan bilah menunjukkan posisi Anda dalam tutorial tanaman ini. Posisi belajar tersimpan saat memakai tutorial di luar panduan.',
    {cultivationView:'second',fallback:missingLesson}),
  'cultivation.finish': step('tutorial_budidaya', 'cultivation.finish', 'Selesaikan tutorial tanaman',
    'Setelah semua langkah dibuka, pilih Selesaikan tutorial. Coba tombolnya di contoh ini.',
    {cultivationView:'last',action:'advance-cultivation',fallback:missingLesson}),
  'cultivation.complete': step('tutorial_budidaya', 'cultivation.complete', 'Tutorial selesai',
    'Halaman selesai muncul setelah semua langkah dibuka. Latihan dalam panduan ini tidak mengubah progres tanaman Anda.',
    {cultivationView:'complete',fallback:missingLesson}),
  'cultivation.actions': step('tutorial_budidaya', 'cultivation.actions', 'Pilihan setelah belajar',
    'Jika mulai menanam, pilih Tambah Pet untuk mencatat tanaman. Pilih Tanya Tani jika ada hal budidaya yang ingin ditanyakan.',
    {cultivationView:'complete',fallback:missingLesson}),
  'cultivation.back': step('tutorial_budidaya', 'cultivation.back', 'Kembali ke daftar tutorial',
    'Buka daftar lagi untuk belajar tanaman lain atau mengulang tutorial yang sudah selesai.',
    {cultivationView:'complete',action:'advance-cultivation',fallback:missingLesson}),
  'cultivation.home': step('tutorial_budidaya', 'cultivation.home', 'Kembali ke Beranda',
    'Pilih Beranda di atas daftar tutorial untuk kembali ke kebun Anda.',
    {cultivationView:'library',action:'go-home',fallback:missingLesson}),
  'cultivation.return': step('beranda', 'home.cultivation-guide', 'Belajar kapan saja',
    'Buka Tutorial Budidaya lagi dari Beranda saat siap mencoba langkah budidaya sendiri.'),
  'install.entry': step('pengaturan', 'profile.install-app', 'Pasang Dewi Sri',
    'Buka petunjuk pemasangan agar Dewi Sri mudah ditemukan di layar utama perangkat.',{action:'open-install-help'}),
  'install.icon': step('pengaturan', 'pwa.install-icon', 'Ikon Dewi Sri',
    'Setelah aplikasi dipasang, pilih ikon daun Dewi Sri di layar utama untuk membukanya.',{panel:'install-app'}),
  'install.instructions': step('pengaturan', 'pwa.install-instructions', 'Langkah di perangkat Anda',
    'Ikuti petunjuk yang tampil di panel ini. Langkah pemasangan mengikuti browser dan perangkat yang Anda gunakan.',{panel:'install-app'}),
  'install.action': step('pengaturan', 'pwa.install-action', 'Konfirmasi pemasangan',
    'Setelah keluar dari panduan, pilih pemasangan jika tombol tersedia, lalu ikuti konfirmasi browser.',
    {panel:'install-app',optional:true,fallback:'Jika tombol pemasangan belum muncul, gunakan petunjuk perangkat di panel ini.'}),
  'install.offline': step('pengaturan', 'pwa.install-dialog', 'Saat koneksi terputus',
    'Anda dapat membuka layar sambungan Dewi Sri setelah aplikasi siap di perangkat. Sambungkan internet untuk masuk, melihat data akun, atau mencatat perawatan.',{panel:'install-app'}),
  'push.master': step('pengaturan','profile.in-app-reminders','Pengingat perawatan',
    'Sakelar ini mengatur pengingat untuk akun Anda. Jika dijeda, pengiriman perawatan ikut dijeda.'),
  'push.status': step('pengaturan','push.status','Status perangkat',
    'Periksa status di sini. Jika perangkat belum mendukung notifikasi, pengingat tetap dapat dibuka dari lonceng Beranda.'),
  'push.permission': step('pengaturan','push.permission','Izin notifikasi perangkat',
    'Setelah keluar dari panduan, pilih Aktifkan notifikasi perangkat jika tersedia. Browser dapat meminta izin. Anda dapat mengubah izin melalui pengaturan perangkat.'),
  'push.manage': step('pengaturan','profile.push-devices','Kelola perangkat',
    'Buka daftar untuk melihat perangkat yang terhubung ke akun Anda.',{action:'open-push-devices'}),
  'push.devices': step('pengaturan','push.device-list','Perangkat terhubung',
    'Anda dapat menghentikan pengiriman ke perangkat yang sudah tidak dipakai. Izin browser diatur tersendiri pada setiap perangkat.',{panel:'push-devices'}),
  'push.preview': step('pengaturan','profile.device-notifications','Isi pengingat perangkat',
    'Notifikasi menampilkan pengingat singkat. Rincian perawatan muncul setelah Anda membuka Dewi Sri dan masuk ke akun.'),
  'push.open': step('beranda','notifications.bell','Buka rincian pengingat',
    'Sentuh notifikasi yang muncul di perangkat atau buka lonceng di Beranda. Dewi Sri akan memeriksa keadaan kegiatan terbaru.'),
  'push.deactivate': step('pengaturan','push.deactivate','Hentikan notifikasi perangkat',
    'Setelah keluar dari panduan, nonaktifkan perangkat ini melalui Profil. Pengaturan perangkat lain mengikuti pilihan masing-masing.',
    {optional:true,fallback:'Pilihan nonaktifkan muncul ketika perangkat ini sudah terhubung.'}),
};

function available(rule: AvailabilityRule | undefined, state: TutorialAvailability) {
  switch (rule) {
    case undefined: return true;
    case 'empty-garden': return !state.hasPet && state.petManagementReady !== false;
    case 'no-pet-management': return state.petManagementReady === false;
    case 'petManagementReady': return state.petManagementReady !== false;
    case 'no-care': return !state.hasCare;
    case 'no-plan': return !state.hasPlan;
    case 'no-agenda': return !state.agendaReady;
    case 'no-archived-pet': return state.petManagementReady !== false && !state.hasArchivedPet;
    case 'conditionReady': return state.hasPet && (state.conditionReady ?? state.agendaReady);
    case 'scheduleEditorReady': return state.scheduleEditorReady ?? state.hasCare;
    case 'planningReady': return (state.planningReady ?? state.hasPlan) && (state.scheduleEditorReady ?? state.hasCare);
    default: return state[rule];
  }
}

const introFormDetails = new Set<TutorialStepId>(['pet.category', 'pet.species', 'pet.name', 'pet.mode', 'pet.save']);

export function tutorialSteps(chapterId: TutorialChapterId, state: TutorialAvailability): TutorialStep[] {
  const ids: readonly TutorialStepId[] = TUTORIAL_CHAPTER_STEPS[chapterId];
  return ids.flatMap(id => {
    const entry = content[id];
    if (!available(entry.when, state)) return [];
    if (chapterId === 'pet-management' && state.petManagementReady === false && id !== 'pet.unavailable') return [];
    if (id === 'care.confirmation' && !(state.conditionReady ?? state.agendaReady)) return [];
    if (chapterId === 'intro') {
      if (state.hasPet && introFormDetails.has(id)) return [];
      if ((id === 'schedule.week' && !state.hasPet) || (id === 'schedule.progress' && state.hasPet)) return [];
      if (id === 'pet.add' && state.hasPet) {
        return [{ ...entry, id, chapterId, interaction: undefined,
          description: 'Gunakan Tambah Pet jika Anda mulai merawat tanaman atau hewan lain.' }];
      }
      if (id === 'care.record' || id === 'schedule.add') {
        return [{ ...entry, id, chapterId, interaction: undefined }];
      }
    }
    return [{ ...entry, id, chapterId }];
  });
}
