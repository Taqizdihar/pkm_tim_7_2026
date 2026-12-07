import type {Cultivation} from '../../api/memberTypes.ts';
import type {PetType} from '../../types/index.ts';
import {speciesDisplayName} from '../../../backend/src/modules/catalog/species-name.ts';

const habitatName: Record<PetType, string> = {tunas: 'Bedeng', koki: 'Kolam', kuning: 'Kandang'};
export const petNicknameLimit = 120;

export function suggestPetName(species: {slug: string; name: string; type: PetType}, mode: Cultivation['petMode'],
  pets: readonly Pick<Cultivation, 'species' | 'petMode' | 'nickname'>[]) {
  const name = speciesDisplayName(species.slug, species.name);
  const prefix = mode === 'group' ? `${habitatName[species.type]} ${name}` : name;
  const used = new Set(pets.map(pet => pet.nickname.trim().toLocaleLowerCase('id-ID')));
  let number = pets.filter(pet => pet.species.slug === species.slug && pet.petMode === mode).length + 1;
  const candidate = () => {
    const suffix = ` ${number}`;
    const root = prefix.length + suffix.length <= petNicknameLimit ? prefix : name;
    return root.slice(0, petNicknameLimit - suffix.length).replace(/[\uD800-\uDBFF]$/, '').trimEnd() + suffix;
  };
  while (used.has(candidate().toLocaleLowerCase('id-ID'))) number++;
  return candidate();
}
