import {leleAnimationV1, petelurAnimationV1, petelurAnimationV11, petelurAnimationV12} from '../features/pets/animation/registry.ts';
import type {PetAnimationEntry} from '../features/pets/animation/types.ts';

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
    actions: [
      {code: 'beri_makan', label: 'Beri makan'},
      {code: 'ganti_air', label: 'Ganti air'},
      {code: 'bersihkan_kolam', label: 'Bersihkan kolam'},
    ],
  },
];

export function animationPreviewProfile(slug: string | null) {
  return animationPreviewProfiles.find(profile => profile.species.slug === slug);
}

export function previewClipLabel(profile: AnimationPreviewProfile, id: string) {
  return profile.labels[id] ?? id;
}
