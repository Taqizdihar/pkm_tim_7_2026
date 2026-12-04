export const cultivationSources = {
  sorgum: { title: 'Teknologi Budi Daya Sorgum', publisher: 'Kementerian Pertanian', url: 'https://repository.pertanian.go.id/server/api/core/bitstreams/98345eb6-1dde-4dda-9732-2d4f355c2e71/content' },
  kangkung: { title: 'SOP Budidaya Kangkung Darat', publisher: 'Kementerian Pertanian', url: 'https://repository.pertanian.go.id/bitstream/handle/123456789/14304/Standar%20Operasional%20Prosedur%20%28SOP%29%20Budidaya%20Kangkung%20Darat.pdf' },
  pekarangan: { title: 'Ayo Berkebun di Pekarangan', publisher: 'Kementerian Pertanian', url: 'https://pustaka.bppsdmp.pertanian.go.id/info-literasi/ayo-berkebun-di-pekarangan' },
  sawi: { title: 'Optimasi Lahan Pekarangan · Caisin', publisher: 'Kementerian Pertanian', url: 'https://pustaka.bppsdmp.pertanian.go.id/info-literasi/informasi-literasi-optimasi-lahan-pekarangan-solusi-pangan-bergizi-tambahan-penghasilan' },
  selada: { title: 'Growing lettuce, endive and radicchio', publisher: 'University of Minnesota Extension', url: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-lettuce-endive-and-radicchio' },
  melon: { title: 'Growing melons in the home garden', publisher: 'University of Minnesota Extension', url: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-melons-in-the-home-garden' },
  rambatan: { title: 'Trellises and cages to support garden vegetables', publisher: 'University of Minnesota Extension', url: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/trellises-and-cages' },
  penyerbukan: { title: 'Fruits and vegetables that require pollination', publisher: 'University of Minnesota Extension', url: 'https://extension.umn.edu/agriculture/specialty-crops/pollination/requirements' },
  panenMelon: { title: 'Harvesting and storing melons, squash and pumpkins', publisher: 'University of Minnesota Extension', url: 'https://extension.umn.edu/agriculture/specialty-crops/commercial-fruit-production/harvesting-and-storing-melons-squash-and-pumpkins' },
  cabai: { title: 'Budidaya Cabai', publisher: 'BRMP Jawa Tengah', url: 'https://jateng.brmp.pertanian.go.id/storage/assets/uploads/file/YofDApy2NEN2Z2ahp3ldva6VR0Q3kW0AmznoDplX.pdf' },
  cabaiBuah: { title: 'Growing peppers in home gardens', publisher: 'University of Minnesota Extension', url: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-peppers' },
  nilaLele: { title: 'Panduan Budi Daya Ikan Nila/Lele di Bak Bulat (Bioflok)', publisher: 'Kementerian Kelautan dan Perikanan', url: 'https://kkp.go.id/unit-kerja/djpb/publikasi/materi/panduan-budi-daya-ikan-nilalele-di-bak-bulat-bioflok6982e9ada5a67.html' },
  ikanMas: { title: 'Cultured Aquatic Species: Cyprinus carpio', publisher: 'FAO', url: 'https://www.fao.org/fishery/docs/CDrom/aquaculture/I1129m/file/en/en_commoncarp.htm' },
  petelur: { title: 'Rahasia Sukses Beternak Ayam Petelur', publisher: 'Kementerian Pertanian', url: 'https://pustaka.bppsdmp.pertanian.go.id/info-literasi/info-literasi-rahasia-sukses-beternak-ayam-petelur/' },
};

export type SourceId = keyof typeof cultivationSources;
export type Scene =
  | 'media' | 'sow' | 'sprout' | 'sow-transplant' | 'transplant' | 'water' | 'nutrition'
  | 'leaves' | 'inspect' | 'light' | 'panicle' | 'trellis' | 'vine' | 'pollination'
  | 'flower' | 'fruit' | 'harvest';
export const cultivationReview = 'Rujukan publik diperiksa. Menunggu tinjauan penyuluh dan KWT.';
export const cultivationProgressPath = '/member/cultivation-tutorial/progress';

export interface CultivationProgressEntry {
  contentVersion: string;
  currentStepId: string;
  visitedStepIds: string[];
  completed: boolean;
  updatedAt: string;
}

export interface CultivationProgress {
  schemaVersion: 1;
  tutorials: Record<string, CultivationProgressEntry>;
}

export interface CultivationProgressUpdate {
  tutorialId: string;
  contentVersion: string;
  stepId: string;
  operation: 'visit' | 'complete' | 'restart';
  expectedUpdatedAt: string | null;
}

export interface CultivationStep {
  id: string;
  title: string;
  instruction: string;
  tip: string;
  scene: Scene;
  clip: string;
  durationMs: number;
  staticAtMs: number;
  growth: boolean;
  sources: SourceId[];
}

export interface CultivationTutorial {
  id: string;
  slug: string;
  name: string;
  aliases: string[];
  method: string;
  summary: string;
  contentVersion: string;
  assetVersion: string;
  review: string;
  steps: CultivationStep[];
}

type StepContent = [
  key: string, scene: Scene, title: string, instruction: string, tip: string, ...sources: SourceId[],
];
const duration = { 'sow-transplant': 8800, sprout: 7000, pollination: 6800, harvest: 6500 };

function tutorial(
  slug: string, name: string, aliases: string[], method: string, summary: string, rows: StepContent[],
): CultivationTutorial {
  return {
    id: `budidaya.${slug}`, slug, name, aliases, method, summary, contentVersion: '1.0.0',
    assetVersion: '1.0.0', review: cultivationReview,
    steps: rows.map(([key, scene, title, instruction, tip, ...sources]) => {
      const durationMs = duration[scene as keyof typeof duration] ?? 5900;
      return {
        id: `${slug}.${key}`, title, instruction, tip, scene, clip: `${slug}-${key}`, durationMs,
        staticAtMs: Math.round(durationMs * (scene === 'harvest' ? .86 : scene === 'sow' ? .40 : scene === 'sprout' ? .79 : .62)),
        growth: ['sprout', 'sow-transplant', 'leaves', 'panicle', 'vine', 'fruit'].includes(scene),
        sources,
      };
    }),
  };
}

export const cultivationTutorials = [
  tutorial('sorgum', 'Sorgum', ['sorghum', 'cantel'], 'Tanam langsung di bedengan', 'Dari benih hingga malai siap dipotong.', [
    ['lahan', 'media', 'Siapkan lahan', 'Pilih bedengan terbuka yang mendapat matahari. Gemburkan dan ratakan tanah, lalu sediakan jalan keluar bagi air hujan.', 'Amati lahan setelah hujan untuk menemukan bagian yang sering tergenang.', 'sorgum'],
    ['benih', 'sow', 'Tanam benih sorgum', 'Letakkan benih di lubang tugal pada barisan tanam, lalu tutup dengan tanah gembur. Ikuti jarak dan kedalaman pada petunjuk varietas.', 'Tandai barisan supaya tunas mudah dibedakan dari gulma.', 'sorgum'],
    ['bibit', 'sprout', 'Amati pertumbuhan bibit', 'Amati benih berkecambah dan daun pertama yang sempit mulai membuka. Jaga tanah di sekitar bibit tetap lembap.', 'Periksa barisan yang kosong sebelum memutuskan untuk menyulam.', 'sorgum'],
    ['rawat', 'nutrition', 'Rawat dan periksa kebutuhan tanaman', 'Raba tanah dekat perakaran. Jika mulai kering, siram perlahan ke tanah. Sesuaikan pemupukan dengan kondisi lahan dan saran setempat.', 'Perhatikan kecukupan air pada pertumbuhan awal dan saat biji sedang terisi.', 'sorgum'],
    ['malai', 'panicle', 'Amati perkembangan batang dan malai', 'Ikuti batang yang meninggi hingga malai muncul di ujungnya. Amati butiran yang terisi dan berangsur mengeras.', 'Malai yang baru keluar masih perlu waktu untuk mengisi biji.', 'sorgum'],
    ['panen', 'harvest', 'Panen dan manfaatkan sorgum', 'Periksa apakah malai sudah penuh dan sebagian besar bijinya keras. Potong tangkai malai, keringkan di tempat bersih, lalu rontokkan bijinya.', 'Pilih biji yang bersih dan layak pangan untuk diolah menjadi beras sorgum atau tepung.', 'sorgum'],
  ]),
  tutorial('kangkung', 'Kangkung', ['kangkung darat', 'ipomoea aquatica'], 'Kangkung darat di wadah atau bedengan', 'Semai langsung, rawat rumpun, lalu potong pucuk.', [
    ['media', 'media', 'Siapkan media tanam', 'Isi wadah berlubang dengan media gembur. Ratakan perlahan dan sisakan ruang di bibir wadah agar media tidak hanyut saat disiram.', 'Untuk bedengan, pilih bagian pekarangan dengan aliran air keluar yang baik.', 'kangkung', 'pekarangan'],
    ['benih', 'sow', 'Sebar dan tanam benih', 'Sebarkan benih merata di alur dangkal, tutup tipis dengan media halus, lalu basahi perlahan.', 'Beri ruang sesuai petunjuk kemasan supaya tunas tidak berdesakan.', 'kangkung'],
    ['tunas', 'sprout', 'Amati tunas kangkung', 'Cari tunas yang muncul dari media. Amati daun sejati yang memanjang saat rumpun mulai terisi.', 'Amati apakah tunas merata dan batang muda masih tegak.', 'kangkung'],
    ['siram', 'water', 'Periksa kelembapan dan siram', 'Sentuh media di sela batang. Jika mulai kering, siram perlahan ke media sampai lembap merata.', 'Jika media masih lembap, periksa kembali nanti.', 'kangkung', 'pekarangan'],
    ['daun', 'inspect', 'Rawat daun dan batang', 'Periksa pucuk, bawah daun, dan pangkal batang. Cari lubang, daun berubah warna, atau ulat yang terlihat.', 'Catat apakah kerusakan bertambah sebelum memilih tindakan.', 'kangkung'],
    ['panen', 'harvest', 'Panen pucuk kangkung', 'Potong pucuk yang cukup besar dengan alat bersih. Sisakan ruas bawah yang sehat bila ingin mencoba panen ulang.', 'Sortir pucuk yang rusak sebelum membawa hasil panen ke dapur.', 'kangkung', 'pekarangan'],
  ]),
  tutorial('sawi', 'Sawi', ['caisim', 'caisin', 'sawi hijau'], 'Caisim di media tanah', 'Kenali daun caisim dari persemaian hingga panen rumpun.', [
    ['media', 'media', 'Siapkan persemaian', 'Isi sel semai dengan media halus dan gembur. Basahi media lalu ratakan ringan tanpa memadatkannya.', 'Gunakan wadah bersih yang bisa mengalirkan air berlebih.', 'sawi', 'pekarangan'],
    ['bibit', 'sow-transplant', 'Semai dan pindahkan bibit', 'Letakkan benih kecil di media semai dan tutup tipis. Setelah bibit kokoh dan berdaun sejati, pindahkan bersama gumpalan medianya.', 'Pegang gumpalan media dan pertahankan pangkal bibit setinggi permukaan tanah.', 'sawi', 'pekarangan'],
    ['siram', 'water', 'Siram sesuai kondisi media', 'Periksa kelembapan di sekitar pangkal sawi. Bila mulai kering, siram dengan aliran lembut ke tanah.', 'Semprotan yang kuat dapat merobohkan bibit muda.', 'sawi', 'pekarangan'],
    ['daun', 'leaves', 'Amati pembentukan daun', 'Lihat daun baru muncul di tengah. Caisim membentuk helaian yang lebih tegak dengan tangkai dan tulang daun yang jelas.', 'Sisakan ruang agar daun dapat membuka dan mudah diperiksa.', 'sawi'],
    ['hama', 'inspect', 'Periksa hama dan kondisi daun', 'Balik daun dan periksa pangkalnya. Cari lubang kecil, ulat, atau bercak yang meluas pada beberapa daun.', 'Satu bercak belum cukup untuk memastikan penyebab. Foto dan catat perubahan bila perlu.', 'sawi'],
    ['panen', 'harvest', 'Panen sawi', 'Saat rumpun mencapai ukuran yang diinginkan, potong pangkalnya dengan alat bersih. Masukkan sawi ke wadah bersih.', 'Pisahkan daun rusak dan cuci dengan air layak sebelum diolah.', 'sawi', 'pekarangan'],
  ]),
  tutorial('selada', 'Selada', ['lettuce', 'selada daun'], 'Selada daun di pot dengan media tanah', 'Pindahkan bibit dan kenali daun luar yang siap dipetik.', [
    ['media', 'media', 'Siapkan media dan persemaian', 'Isi wadah semai berlubang dengan media halus yang lembap. Sebar benih selada dan beri penutup sangat tipis sesuai petunjuk kemasan.', 'Letakkan persemaian di tempat terang dengan suhu yang sesuai untuk varietas.', 'selada'],
    ['bibit', 'transplant', 'Pindahkan bibit', 'Ketika bibit cukup kokoh, angkat bersama media yang menempel pada akar. Tanam pada kedalaman semula dan biarkan titik tumbuh terbuka.', 'Biasakan bibit dengan kondisi tempat tanam secara bertahap.', 'selada'],
    ['siram', 'water', 'Jaga kelembapan media', 'Periksa media dekat akar. Siram perlahan bila mulai kering dan biarkan air berlebih keluar dari wadah.', 'Periksa lebih sering saat panas karena pot kecil cepat kehilangan air.', 'selada', 'pekarangan'],
    ['cahaya', 'light', 'Periksa cahaya dan kondisi lingkungan', 'Amati cahaya pagi dan panas siang. Jika tempat terlalu panas, sediakan naungan ringan pada jam terpanas.', 'Batang yang mulai meninggi bisa menandakan selada menuju fase berbunga.', 'selada'],
    ['rumpun', 'leaves', 'Amati pembentukan rumpun', 'Lihat daun baru tumbuh di tengah sementara helaian luar membuka. Jaga ruang agar rumpun mendapat udara dan bisa berkembang.', 'Selada daun membentuk rumpun longgar. Bentuknya bergantung pada varietas.', 'selada'],
    ['panen', 'harvest', 'Panen daun atau tanaman', 'Petik daun luar yang cukup besar sambil menyisakan bagian tengah untuk tumbuh. Untuk panen sekaligus, potong rumpun di pangkal.', 'Kumpulkan daun di wadah bersih dan jauhkan dari panas setelah dipetik.', 'selada'],
  ]),
  tutorial('melon', 'Melon', ['muskmelon', 'blewah', 'cucumis melo'], 'Melon berbuah kecil dengan rambatan', 'Latih sulur naik dan topang buah dengan ayunan kain.', [
    ['benih', 'sow', 'Semai benih melon', 'Letakkan benih pipih dalam wadah semai sendiri, lalu tutup dengan media gembur sesuai kedalaman pada kemasan.', 'Gunakan wadah terpisah agar akar mudah dipindahkan bersama medianya.', 'melon'],
    ['bibit', 'transplant', 'Pindahkan bibit ke media tanam', 'Siapkan lubang sebesar gumpalan akar. Pindahkan bibit bersama media semainya dan rapatkan tanah pelan-pelan.', 'Pilih lokasi yang terang dan media yang tidak menahan genangan.', 'melon'],
    ['rambatan', 'trellis', 'Siapkan rambatan dan lakukan perawatan', 'Pasang rambatan kokoh dan arahkan sulur muda dengan lembut. Bila perlu, buat ikatan longgar agar batang punya ruang.', 'Periksa ikatan saat tanaman menebal dan pilih varietas kecil untuk rambatan ini.', 'rambatan'],
    ['bunga', 'pollination', 'Amati bunga dan proses penyerbukan', 'Amati bunga penghasil serbuk sari dan bunga dengan bakal buah di pangkalnya. Lebah dapat membawa serbuk sari di antara kedua bunga.', 'Biarkan serangga penyerbuk mengunjungi bunga yang sedang mekar.', 'melon', 'penyerbukan'],
    ['buah', 'fruit', 'Rawat perkembangan buah', 'Buat ayunan kain lebar di bawah buah muda dan ikat kedua ujungnya ke rambatan. Beri ruang untuk buah membesar tanpa menarik tangkainya.', 'Periksa penyangga, kelembapan tanah, dan permukaan buah secara berkala.', 'melon', 'rambatan'],
    ['panen', 'harvest', 'Periksa kematangan dan panen melon', 'Kenali tanda matang pada varietas yang ditanam. Sangga buah, lalu lepaskan atau potong tangkainya sesuai varietas.', 'Sebagian melon mudah lepas dari tangkai ketika matang. Varietas lain perlu dipotong.', 'panenMelon', 'rambatan'],
  ]),
  tutorial('semangka', 'Semangka', ['watermelon', 'citrullus lanatus'], 'Sulur merambat di permukaan bedengan', 'Beri ruang sulur dan amati tanda matang buah di tanah.', [
    ['lahan', 'media', 'Siapkan lahan', 'Pilih lahan yang terkena matahari. Buat bedengan gembur dengan drainase lancar dan ruang bagi sulur untuk menjalar.', 'Tentukan jalur pijakan agar sulur tidak terinjak saat dirawat.', 'melon'],
    ['benih', 'sow', 'Tanam benih atau bibit', 'Letakkan benih pada titik tanam sesuai petunjuk varietas dan timbun kembali. Bila memakai bibit, pindahkan bersama gumpalan medianya.', 'Jarak tanam mengikuti panjang sulur dan ruang yang tersedia.', 'melon'],
    ['sulur', 'vine', 'Rawat pertumbuhan sulur', 'Arahkan ujung sulur perlahan ke area kosong di tanah. Bersihkan gulma dekat pangkal tanpa merusak akar.', 'Jaga jalur sulur bebas dari pijakan dan pantau kelembapan tanah.', 'melon'],
    ['bunga', 'pollination', 'Amati pembungaan dan penyerbukan', 'Cari bunga yang memiliki bakal buah kecil di bawahnya. Amati serangga yang berpindah dari bunga jantan ke bunga penerima serbuk sari.', 'Lindungi kunjungan penyerbuk pada bunga yang mekar.', 'melon', 'penyerbukan'],
    ['buah', 'fruit', 'Rawat buah yang berkembang', 'Biarkan buah tumbuh bertumpu pada tanah. Amati bagian yang menyentuh tanah dan gunakan alas bersih bila permukaan terlalu lembap.', 'Geser alas perlahan agar tangkai dan sulur tidak tertarik.', 'melon', 'panenMelon'],
    ['panen', 'harvest', 'Periksa kematangan dan panen semangka', 'Periksa sulur dekat buah dan warna bidang yang menyentuh tanah. Cocokkan beberapa tanda dengan varietas, lalu potong tangkai buah yang matang.', 'Buah semangka perlu matang di tanaman. Angkat dengan menyangga buahnya.', 'panenMelon'],
  ]),
  tutorial('cabai', 'Cabai', ['cabe', 'chili', 'cabai merah', 'cabai rawit'], 'Cabai di pot atau polybag', 'Ikuti bibit, bunga kecil, dan buah yang dipanen bertahap.', [
    ['media', 'media', 'Siapkan persemaian cabai', 'Isi tray berlubang dengan media halus dan lembap. Semai benih yang sehat, lalu tutup tipis agar mudah berkecambah.', 'Beri label varietas pada tray agar bibit tidak tertukar.', 'cabai'],
    ['bibit', 'transplant', 'Pindahkan bibit', 'Pilih bibit kokoh dengan beberapa daun sejati. Pindahkan bersama media akar ke pot berlubang dan pertahankan kedalaman semula.', 'Lindungi bibit dari panas terik selama penyesuaian awal.', 'cabai', 'cabaiBuah'],
    ['rawat', 'nutrition', 'Siram dan rawat sesuai kebutuhan', 'Periksa kelembapan tanah dan daun muda. Siram ke media bila mulai kering. Bila diperlukan, pilih pupuk sesuai fase dan petunjuk label.', 'Periksa drainase dan kondisi daun sebelum menambah pupuk.', 'cabai', 'cabaiBuah'],
    ['bunga', 'flower', 'Amati bunga cabai', 'Cari bunga yang tumbuh di percabangan. Perhatikan bunga yang membuka dan bagian pangkal yang dapat berkembang setelah bunga luruh.', 'Catat bila banyak bunga rontok dan amati cuaca serta kelembapan media.', 'cabaiBuah'],
    ['buah', 'fruit', 'Amati perkembangan dan kondisi buah', 'Amati buah muda yang menggantung dari tangkainya. Periksa perubahan warna secara bertahap dan cari bagian yang rusak.', 'Warna matang bergantung pada varietas dan tujuan panen.', 'cabaiBuah'],
    ['panen', 'harvest', 'Panen cabai secara bertahap', 'Pilih buah yang mencapai ukuran dan warna sesuai kebutuhan. Tahan buah lalu potong tangkainya agar cabang tidak ikut tertarik.', 'Biarkan buah lain tetap berkembang untuk dipanen berikutnya.', 'cabaiBuah'],
  ]),
];

export interface WrittenCultivationGuide {
  id: string;
  slug: string;
  contentVersion: string;
  review: string;
  aliases: string[];
  sections: {id: string; title: string; body: string; sources: SourceId[]}[];
}

function written(slug: string, aliases: string[], source: SourceId, sections: [string, string, string][]): WrittenCultivationGuide {
  return {
    id: `panduan.${slug}`, slug, aliases, contentVersion: '1.0.0', review: cultivationReview,
    sections: sections.map(([key, title, body]) => ({id: `${slug}.${key}`, title, body, sources: [source]})),
  };
}

export const writtenCultivationGuides = [
  written('lele', ['catfish'], 'nilaLele', [
    ['kolam', 'Siapkan bak', 'Siapkan bak, aerasi, dan sumber air. Bila memilih bioflok, ikuti persiapan sistem dalam panduan KKP sebelum menebar benih.'],
    ['pakan', 'Amati respons makan', 'Pilih pakan sesuai ukuran mulut lele. Catat respons makan dan periksa aerasi serta air bila ikan tampak tidak biasa.'],
    ['panen', 'Siapkan panen', 'Tentukan ukuran panen bersama pembeli atau untuk konsumsi keluarga. Siapkan alat dan wadah bersih sebelum mengurangi air.'],
  ]),
  written('nila', ['tilapia'], 'nilaLele', [
    ['kolam', 'Siapkan bak dan benih', 'Pilih benih sehat dan seragam. Jika memakai bioflok, siapkan pasokan aerasi yang stabil dan sesuaikan jumlah benih dengan kapasitas bak.'],
    ['air', 'Pantau air dan pertumbuhan', 'Amati respons makan, kondisi air, dan ukuran sampel ikan. Sesuaikan pakan dengan perkembangan ikan dan arahan pendamping.'],
    ['panen', 'Tangani hasil panen', 'Panen ketika sesuai ukuran tujuan. Gunakan wadah bersih dan hindari ikan berdesakan saat pengangkutan.'],
  ]),
  written('mas', ['karper', 'common carp'], 'ikanMas', [
    ['kolam', 'Pilih kolam pembesaran', 'Periksa pasokan dan pembuangan air. Sesuaikan kepadatan benih dengan sistem, kebutuhan oksigen, dan kapasitas kolam.'],
    ['pakan', 'Pantau pakan dan air', 'Amati respons makan dan pertumbuhan ikan. Sesuaikan pakan tambahan dengan sistem kolam dan periksa air bila perilaku ikan berubah.'],
    ['panen', 'Siapkan penangkapan', 'Siapkan serok dan wadah bersih. Jika ikan terkumpul saat air diturunkan, jaga aerasi dan hindari penumpukan terlalu lama.'],
  ]),
  written('petelur', ['ayam petelur', 'layer'], 'petelur', [
    ['kandang', 'Siapkan kandang', 'Jaga kandang kering, berventilasi, dan mudah dibersihkan. Siapkan tempat pakan, minum, dan pengumpulan telur.'],
    ['pakan', 'Rawat ayam setiap hari', 'Pilih pakan sesuai fase pertumbuhan dan produksi. Sediakan air bersih serta amati nafsu makan dan tingkah laku ayam.'],
    ['telur', 'Kumpulkan telur', 'Ambil telur secara rutin dengan tangan dan wadah bersih. Pisahkan telur retak dan catat perubahan produksi.'],
  ]),
];

export const findCultivationTutorial = (slug: string) => cultivationTutorials.find(item => item.slug === slug);
export const findWrittenCultivationGuide = (slug: string) => writtenCultivationGuides.find(item => item.slug === slug);
