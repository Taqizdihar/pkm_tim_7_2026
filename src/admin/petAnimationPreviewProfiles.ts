import * as cabai from '../../scripts/cabai-v1-layers.json';
import * as kangkung from '../../scripts/kangkung-v1-layers.json';
import * as kangkungV11 from '../../scripts/kangkung-v1.1-layers.json';
import {mouthContact as masMouthContact, sourceDimensions as masSourceDimensions, tailTip as masTailTip} from '../../scripts/mas-v1-layers.json';
import * as melon from '../../scripts/melon-v1-layers.json';
import {mouthContact, tailTip} from '../../scripts/nila-v1-layers.json';
import plantProps from '../../scripts/plant-care-props.json';
import * as sawi from '../../scripts/sawi-v1-layers.json';
import * as selada from '../../scripts/selada-v1-layers.json';
import * as semangka from '../../scripts/semangka-v1-layers.json';
import * as sorgum from '../../scripts/sorgum-v1-layers.json';
import * as sorgumV11 from '../../scripts/sorgum-v1.1-layers.json';
import {
  cabaiAnimationV1, kangkungAnimationV1, kangkungAnimationV11, leleAnimationV1, masAnimationV1, melonAnimationV1, nilaAnimationV1,
  petelurAnimationV1, petelurAnimationV11, petelurAnimationV12, sawiAnimationV1, seladaAnimationV1, semangkaAnimationV1, sorgumAnimationV1, sorgumAnimationV11,
} from '../features/pets/animation/registry.ts';
import type {PetAnimationEntry, Point} from '../features/pets/animation/types.ts';
import type {PetType} from '../types/index.ts';
import type {BotanicalPreviewGeometry, PlantPropLandmarks} from './botanicalAnimationGuides.ts';

export interface PreviewVersion {
  id: string;
  label: string;
  entry: PetAnimationEntry;
  botanical?: BotanicalPreviewGeometry & {props: PlantPropLandmarks};
}

export interface AnimationPreviewProfile {
  species: {slug: string; name: string; images: {normal: string}; type: PetType};
  originalSize: [width: number, height: number];
  versions: readonly PreviewVersion[];
  labels: Readonly<Record<string, string>>;
  actions: readonly {code: string; label: string}[];
  aquatic?: {mouthContact: Point; tailTip: Point; showTailTipContact?: true};
}

const aquaticActions = [
  {code: 'beri_makan', label: 'Beri makan'},
  {code: 'ganti_air', label: 'Ganti air'},
  {code: 'bersihkan_kolam', label: 'Bersihkan kolam'},
];

const botanicalActions = [
  {code: 'siram', label: 'Siram'},
  {code: 'beri_pupuk', label: 'Beri pupuk'},
  {code: 'cek_cahaya', label: 'Cek cahaya'},
];

const botanicalLabels = {
  idle: 'Gerak tenang', 'breeze-left': 'Angin dari kanan', 'breeze-right': 'Angin dari kiri',
  'wind-gust': 'Hembusan angin', 'leaf-flutter': 'Gerakan daun', 'sway-wave': 'Ayunan bergelombang',
  'panicle-sway': 'Gerakan malai', 'canopy-sway': 'Gerakan rimbun daun', 'rosette-sway': 'Ayunan rumpun daun', settle: 'Kembali tenang',
  'vine-sway': 'Ayunan sulur dan batang',
  'fruit-sway': 'Ayunan buah cabai',
  'needs-care': 'Layu', 'wilted-breeze': 'Angin saat layu', 'wilted-leaf-sway': 'Gerakan daun layu', rest: 'Istirahat',
  water: 'Siram', 'water-wilted': 'Siram saat layu', 'water-recover': 'Siram dan pulih',
  fertilize: 'Beri pupuk', 'fertilize-wilted': 'Beri pupuk saat layu', 'fertilize-recover': 'Beri pupuk dan pulih',
  sunlight: 'Cek cahaya', 'sunlight-wilted': 'Cek cahaya saat layu', 'sunlight-recover': 'Cek cahaya dan pulih',
  petting: 'Elus', 'petting-wilted': 'Elus saat layu',
};

function plantVersion(id: string, label: string, entry: PetAnimationEntry, geometry: BotanicalPreviewGeometry): PreviewVersion {
  return {id, label, entry, botanical: {...geometry, props: plantProps}};
}

function plantProfile(name: string, size: number[], versions: readonly [PreviewVersion, ...PreviewVersion[]]): AnimationPreviewProfile {
  const {entry} = versions[0];
  return {
    species: {slug: entry.speciesSlug, name, images: {normal: entry.sourceImages[0]}, type: 'tunas'},
    originalSize: [size[0], size[1]],
    versions,
    labels: botanicalLabels,
    actions: botanicalActions,
  };
}

export const animationPreviewProfiles: readonly AnimationPreviewProfile[] = [
  {
    species: {slug: petelurAnimationV12.speciesSlug, name: 'Ayam Petelur', images: {normal: petelurAnimationV12.sourceImages[0]}, type: 'kuning'},
    originalSize: [512, 468],
    versions: [
      {id: '1.2', label: 'V1.2', entry: petelurAnimationV12},
      {id: '1.1', label: 'V1.1', entry: petelurAnimationV11},
      {id: '1', label: 'V1', entry: petelurAnimationV1},
    ],
    labels: {
      idle: 'Gerak tenang', blink: 'Kedip', 'look-around': 'Lihat sekitar', petting: 'Elus',
      feed: 'Beri makan', drink: 'Beri minum', clean: 'Bersihkan kandang', 'wing-flap': 'Kepakkan sayap',
      'wing-stretch': 'Regangkan sayap', preening: 'Bersihkan bulu', 'tail-sway': 'Gerakkan ekor',
      'small-step': 'Langkah kecil', rest: 'Istirahat', 'needs-care': 'Perlu dirawat', 'idle-peck': 'Patuk tanah',
      'idle-scratch': 'Kais tanah', 'idle-feather-settle': 'Rapikan bulu', 'needs-care-look': 'Lihat sekitar perlahan',
    },
    actions: [
      {code: 'beri_makan', label: 'Beri makan'},
      {code: 'beri_minum', label: 'Beri minum'},
      {code: 'bersihkan_kandang', label: 'Bersihkan kandang'},
    ],
  },
  {
    species: {slug: leleAnimationV1.speciesSlug, name: 'Lele', images: {normal: leleAnimationV1.sourceImages[0]}, type: 'koki'},
    originalSize: [512, 171],
    versions: [{id: '1', label: 'V1.0', entry: leleAnimationV1}],
    labels: {
      idle: 'Berenang normal', 'swim-up': 'Berenang ke atas', 'swim-down': 'Berenang ke bawah',
      'mouth-gulp': 'Gerakan mulut', 'barbel-sense': 'Gerakan sungut', 'turn-around': 'Berbalik arah',
      'swim-burst': 'Berenang cepat', 'fin-flutter': 'Gerakan sirip', 'explore-bottom': 'Menjelajahi dasar',
      'surface-gulp': 'Naik ke permukaan', feed: 'Beri makan', 'water-change': 'Ganti air',
      clean: 'Bersihkan kolam', petting: 'Elus', 'needs-care': 'Perlu dirawat',
      'needs-care-hover': 'Berenang di tempat', 'needs-care-swim': 'Berenang pelan', rest: 'Istirahat',
    },
    actions: aquaticActions,
    aquatic: {mouthContact: [59, 98], tailTip: [502, 88]},
  },
  {
    species: {slug: nilaAnimationV1.speciesSlug, name: 'Nila', images: {normal: nilaAnimationV1.sourceImages[0]}, type: 'koki'},
    originalSize: [512, 256],
    versions: [{id: '1', label: 'V1.0', entry: nilaAnimationV1}],
    labels: {
      idle: 'Berenang normal', 'swim-up': 'Berenang ke atas', 'mouth-gulp': 'Gerakan mulut',
      'swim-down': 'Berenang ke bawah', 'turn-around': 'Berbalik arah', 'hover-fin': 'Berenang di tempat',
      'swim-burst': 'Berenang cepat', 'fin-flutter': 'Gerakan sirip', glide: 'Meluncur',
      'surface-approach': 'Mendekati permukaan', feed: 'Beri makan', 'water-change': 'Ganti air',
      clean: 'Bersihkan kolam', petting: 'Elus', 'needs-care': 'Perlu dirawat',
      'needs-care-hover': 'Berenang di tempat perlahan', 'needs-care-swim': 'Berenang pelan', rest: 'Istirahat',
    },
    actions: aquaticActions,
    aquatic: {
      mouthContact: [mouthContact[0], mouthContact[1]],
      tailTip: [tailTip[0], tailTip[1]],
      showTailTipContact: true,
    },
  },
  {
    species: {slug: masAnimationV1.speciesSlug, name: 'Ikan Mas', images: {normal: masAnimationV1.sourceImages[0]}, type: 'koki'},
    originalSize: [masSourceDimensions[0], masSourceDimensions[1]],
    versions: [{id: '1', label: 'V1.0', entry: masAnimationV1}],
    labels: {
      idle: 'Berenang normal', 'swim-up': 'Berenang ke atas', 'mouth-gulp': 'Gerakan mulut',
      'swim-down': 'Berenang ke bawah', 'turn-around': 'Berbalik arah', 'barbel-sense': 'Gerakan sungut',
      'swim-burst': 'Berenang cepat', 'tail-sweep': 'Ayunan ekor', glide: 'Meluncur',
      'bottom-forage': 'Menjelajahi dasar', feed: 'Beri makan', 'water-change': 'Ganti air',
      clean: 'Bersihkan kolam', petting: 'Elus', 'needs-care': 'Perlu dirawat',
      'needs-care-hover': 'Berenang di tempat perlahan', 'needs-care-swim': 'Berenang pelan', rest: 'Istirahat',
    },
    actions: aquaticActions,
    aquatic: {
      mouthContact: [masMouthContact[0], masMouthContact[1]],
      tailTip: [masTailTip[0], masTailTip[1]],
      showTailTipContact: true,
    },
  },
  plantProfile('Sorgum', sorgum.sourceDimensions, [
    plantVersion('1.1', 'V1.1', sorgumAnimationV11, {
      rootContacts: sorgumV11.rootContacts, soilTarget: sorgumV11.soilTarget, stemChains: sorgumV11.stemChains,
      leafTips: sorgumV11.leafTips, panicle: sorgumV11.panicle,
      wiltedReference: {src: sorgumAnimationV11.wiltedFallback!, label: 'Ilustrasi asli saat layu', size: [1024, 1536]},
    }),
    plantVersion('1', 'V1.0', sorgumAnimationV1, {
      rootContacts: sorgum.rootContacts, soilTarget: sorgum.soilTarget, stemChains: sorgum.stemChains,
      leafTips: sorgum.leafTips, panicle: sorgum.panicle,
      wiltedReference: {src: sorgumAnimationV1.wiltedFallback!, label: 'Ilustrasi asli saat layu', size: [1024, 1536]},
    }),
  ]),
  plantProfile('Kangkung', kangkung.sourceDimensions, [
    plantVersion('1.1', 'V1.1', kangkungAnimationV11, {
      rootContacts: kangkungV11.rootContacts, soilTarget: kangkungV11.soilTarget, stemChains: kangkungV11.stemChains,
      leafTips: kangkungV11.leafTips, canopy: kangkungV11.canopy,
      wiltedReference: {src: kangkungAnimationV11.wiltedFallback!, label: 'Rekonstruksi saat layu', size: [512, 560]},
    }),
    plantVersion('1', 'V1.0', kangkungAnimationV1, {
      rootContacts: kangkung.rootContacts, soilTarget: kangkung.soilTarget, stemChains: kangkung.stemChains,
      leafTips: kangkung.leafTips, canopy: kangkung.canopy,
      wiltedReference: {src: kangkungAnimationV1.wiltedFallback!, label: 'Rekonstruksi saat layu', size: [512, 560]},
    }),
  ]),
  plantProfile('Sawi', sawi.sourceDimensions, [plantVersion('1', 'V1.0', sawiAnimationV1, {
    rootContacts: sawi.rootContacts, soilTarget: sawi.soilTarget, stemChains: sawi.stemChains,
    leafTips: sawi.leafTips, basalCrown: sawi.basalCrown, foliage: sawi.foliage,
    wiltedReference: {src: sawiAnimationV1.wiltedFallback!, label: 'Rekonstruksi saat layu', size: [sawi.sourceDimensions[0], sawi.sourceDimensions[1]]},
  })]),
  plantProfile('Selada', selada.sourceDimensions, [plantVersion('1', 'V1.0', seladaAnimationV1, {
    rootContacts: selada.rootContacts, soilTarget: selada.soilTarget, stemChains: selada.stemChains,
    leafTips: selada.leafTips, basalCrown: selada.basalCrown, foliage: selada.foliage,
    showSoilTarget: true, focusContact: 'Pangkal rumpun',
    wiltedReference: {src: seladaAnimationV1.wiltedFallback!, label: 'Rekonstruksi saat layu', size: [selada.sourceDimensions[0], selada.sourceDimensions[1]]},
  })]),
  plantProfile('Melon', melon.sourceDimensions, [plantVersion('1', 'V1.0', melonAnimationV1, {
    rootContacts: melon.rootContacts, soilTarget: melon.soilTarget, stemChains: melon.stemChains,
    leafTips: melon.leafTips, branchingNodes: melon.branchingNodes,
    fruit: melon.fruit, peduncle: melon.peduncle, flowers: melon.flowers, tendrils: melon.tendrils,
    showSoilTarget: true, focusContact: 'Pusat buah',
    wiltedReference: {src: melonAnimationV1.wiltedFallback!, label: 'Rekonstruksi saat layu', size: [melon.sourceDimensions[0], melon.sourceDimensions[1]]},
  })]),
  plantProfile('Semangka', semangka.sourceDimensions, [plantVersion('1', 'V1.0', semangkaAnimationV1, {
    rootContacts: semangka.rootContacts, soilTarget: semangka.soilTarget, stemChains: semangka.stemChains,
    leafTips: semangka.leafTips, branchingNodes: semangka.branchingNodes,
    fruit: semangka.fruit, peduncle: semangka.peduncle, flowers: semangka.flowers, tendrils: semangka.tendrils,
    showSoilTarget: true, focusContact: 'Pijakan buah',
    wiltedReference: {src: semangkaAnimationV1.wiltedFallback!, label: 'Rekonstruksi saat layu',
      size: [semangka.sourceDimensions[0], semangka.sourceDimensions[1]]},
  })]),
  plantProfile('Cabai', cabai.sourceDimensions, [plantVersion('1', 'V1.0', cabaiAnimationV1, {
    rootContacts: cabai.rootContacts, soilTarget: cabai.soilTarget, stemChains: cabai.stemChains,
    leafTips: cabai.leafTips, branchingNodes: cabai.branchingNodes, flowers: cabai.flowers, fruits: cabai.fruits,
    showSoilTarget: true,
    wiltedReference: {src: cabaiAnimationV1.wiltedFallback!, label: 'Rekonstruksi saat layu',
      size: [cabai.sourceDimensions[0], cabai.sourceDimensions[1]]},
  })]),
];

export function animationPreviewProfile(slug: string | null) {
  return animationPreviewProfiles.find(profile => profile.species.slug === slug);
}

export function previewClipLabel(profile: AnimationPreviewProfile, id: string) {
  return profile.labels[id] ?? id;
}
