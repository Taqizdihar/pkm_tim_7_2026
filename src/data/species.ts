import type { CareAction } from './care.ts';
import type { PetState, PetType, PetVariety } from '../types/index.ts';

export interface Species {
  id: PetVariety;
  label: string;
  image: string;
  wiltedImage?: string;
  stateImages?: Record<string,string>;
  note: string;
  available?: boolean;
  careActions?: CareAction[];
  guides?: { title: string; bodyText: string }[];
  group: 'sayuran' | 'buah' | 'bijian' | 'ikan' | 'unggas' | 'ruminansia' | 'hewan-kecil';
}

export const SPECIES: Record<PetType, Species[]> = {
  tunas: [
    { id: 'sorgum', label: 'Sorgum', image: '/assets/generated/sorgum.webp', wiltedImage: '/assets/generated/sorgum-wilted.webp', note: 'Biji-bijian', group: 'bijian' },
    { id: 'kangkung', label: 'Kangkung', image: '/assets/generated/kangkung.webp', note: 'Sayuran daun', group: 'sayuran' },
    { id: 'sawi', label: 'Sawi', image: '/assets/generated/sawi.webp', note: 'Sayuran daun', group: 'sayuran' },
    { id: 'selada', label: 'Selada', image: '/assets/generated/selada.webp', note: 'Sayuran daun', group: 'sayuran' },
    { id: 'melon', label: 'Melon', image: '/assets/generated/melon.webp', note: 'Buah', group: 'buah' },
    { id: 'semangka', label: 'Semangka', image: '/assets/generated/semangka.webp', note: 'Buah', group: 'buah' },
    { id: 'cabai', label: 'Cabai', image: '/assets/generated/cabai.webp', note: 'Sayuran buah', group: 'sayuran' },
  ],
  koki: [
    { id: 'lele', label: 'Lele', image: '/assets/generated/lele.webp', note: 'Ikan air tawar', group: 'ikan' },
    { id: 'nila', label: 'Nila', image: '/assets/generated/nila.webp', note: 'Ikan air tawar', group: 'ikan' },
    { id: 'mas', label: 'Ikan mas', image: '/assets/generated/ikan-mas.webp', note: 'Ikan air tawar', group: 'ikan' },
  ],
  kuning: [
    { id: 'petelur', label: 'Ayam petelur', image: '/assets/generated/ayam-petelur.webp', note: 'Unggas darat', group: 'unggas' },
  ],
  ternak: [],
};

const unknownLivestock: Species = {id:'', label:'Hewan Ternak', image:'', note:'', group:'unggas', available:false};

export function getSpecies(type: PetType, variety?: PetVariety): Species {
  return SPECIES[type].find((item) => item.id === variety) ?? SPECIES[type][0] ?? unknownLivestock;
}

export function getSpeciesDisplayImage(pet: PetState): string {
  const species = getSpecies(pet.type, pet.variety);
  if(pet.visualState&&species.stateImages?.[pet.visualState])return species.stateImages[pet.visualState];
  return pet.type === 'tunas' && pet.stat2 <= 25 && species.wiltedImage
    ? species.wiltedImage
    : species.image;
}
