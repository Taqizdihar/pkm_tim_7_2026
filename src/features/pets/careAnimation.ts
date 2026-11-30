import type {Cultivation,MemberBootstrap} from '../../api/memberTypes.ts';
import {plantCareState} from './animation/botanicalPlayback.ts';
import {getPetAnimationPackage} from './animation/registry.ts';
import type {PetAnimationEvent} from './animation/types.ts';

export function canAnimateOwnedPet(pet: Cultivation | undefined): boolean {
  return !!pet && pet.status === 'active' && pet.ownershipConfirmed && !!getPetAnimationPackage(pet.species);
}

export interface CareReaction {
  pet: Cultivation;
  event: PetAnimationEvent;
}

export type TakeCareReaction = (
  response: MemberBootstrap, requestId: string, petId?: string, cueLimit?: number, previousState?: string,
) => CareReaction | undefined;

export function createCareReactionTracker(): TakeCareReaction {
  const handled = new Set<string>();
  return (response, requestId, petId, cueLimit, previousState) => {
    const result = response.careResult;
    if (handled.has(requestId) || !result || result.alreadyCompleted || !result.affectedPetCount) return;
    handled.add(requestId);
    if (handled.size > 64) handled.delete(handled.values().next().value!);
    if (!result.actionCode || !petId || !result.updatedCultivationIds.includes(petId)) return;
    const pet = response.cultivations.find(candidate => candidate.id === petId);
    if (!pet || !canAnimateOwnedPet(pet)) return;
    const plantState = pet.species.type === 'tunas' ? plantCareState(previousState, pet.visualState) : undefined;
    return {pet, event: {id: requestId, action: result.actionCode, priority: 2, cueLimit, ...(plantState && {plantState})}};
  };
}
