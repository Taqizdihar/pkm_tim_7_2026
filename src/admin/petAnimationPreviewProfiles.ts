import {mouthContact as masMouthContact, sourceDimensions as masSourceDimensions, tailTip as masTailTip} from '../../scripts/mas-v1-layers.json';
import {mouthContact, tailTip} from '../../scripts/nila-v1-layers.json';
import {leleAnimationV1, masAnimationV1, nilaAnimationV1, petelurAnimationV1, petelurAnimationV11, petelurAnimationV12} from '../features/pets/animation/registry.ts';
import type {PetAnimationEntry, Point} from '../features/pets/animation/types.ts';

export interface PreviewVersion {
  id: string;
  label: string;
  entry: PetAnimationEntry;
}

export interface AnimationPreviewProfile {
  species: {slug: string; name: string; images: {normal: string}; type: 'kuning' | 'koki'};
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
];

export function animationPreviewProfile(slug: string | null) {
  return animationPreviewProfiles.find(profile => profile.species.slug === slug);
}

export function previewClipLabel(profile: AnimationPreviewProfile, id: string) {
  return profile.labels[id] ?? id;
}
