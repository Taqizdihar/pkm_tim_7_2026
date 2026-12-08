import type {Cultivation} from '../../api/memberTypes.ts';
import type {PetType} from '../../types/index.ts';
import {petTypes} from '../../../backend/src/modules/catalog/pet-types.ts';

export const HOME_CATEGORY_ORDER = petTypes;

export function resolveFocusedPet(
  pets: Cultivation[],
  requestedType: PetType,
  selection: Partial<Record<PetType, string | null>>,
): {type: PetType; pet?: Cultivation} {
  const active = pets.filter(pet => pet.status === 'active');
  const type = active.some(pet => pet.species.type === requestedType)
    ? requestedType
    : HOME_CATEGORY_ORDER.find(category => active.some(pet => pet.species.type === category)) || requestedType;
  const candidates = active.filter(pet => pet.species.type === type);
  return {type, pet: candidates.find(pet => pet.id === selection[type]) || candidates[0]};
}
