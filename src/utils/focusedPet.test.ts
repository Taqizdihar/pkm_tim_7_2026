import test from 'node:test';
import assert from 'node:assert/strict';
import type {Cultivation} from '../api/memberTypes.ts';
import {resolveFocusedPet} from '../features/pets/focusedPet.ts';

const pet = (id: string, type: string, status = 'active') => ({id, status, species: {type}} as Cultivation);
const selection = {tunas: 'plant-2', koki: 'foreign-id', kuning: null};

test('focus preserves the saved owned active Pet and falls back deterministically', () => {
  const pets = [pet('plant-1', 'tunas'), pet('plant-2', 'tunas'), pet('fish-1', 'koki')];
  assert.equal(resolveFocusedPet(pets, 'tunas', selection).pet?.id, 'plant-2');
  assert.equal(resolveFocusedPet(pets, 'koki', selection).pet?.id, 'fish-1');
  assert.equal(resolveFocusedPet(pets, 'kuning', selection).type, 'tunas');
  pets[1].status = 'archived';
  assert.equal(resolveFocusedPet(pets, 'tunas', selection).pet?.id, 'plant-1');
});

test('empty and account-switched ownership cannot retain a stale focused Pet', () => {
  assert.equal(resolveFocusedPet([], 'tunas', selection).pet, undefined);
  assert.equal(resolveFocusedPet([pet('member-b', 'koki')], 'tunas', selection).pet?.id, 'member-b');
});
