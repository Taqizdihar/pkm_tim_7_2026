import {createContext, useContext, type ReactNode} from 'react';
import {usePersistentState} from '../../../hooks/usePersistentState.ts';

export type PetMotion = 'system' | 'enabled' | 'disabled';
const defaultPreference = ['system', () => {}, true] as const;
const MotionContext = createContext<readonly [PetMotion, (value: PetMotion) => void, boolean]>(defaultPreference);

function normalizeMotion(value: unknown): PetMotion {
  return value === 'enabled' || value === 'disabled' ? value : 'system';
}

export function PetMotionProvider({memberId, children}: {memberId: string; children: ReactNode}) {
  const [mode, setMode, storage] = usePersistentState<PetMotion>(`dewi-sri:pet-motion:v1:${memberId}`, 'system', normalizeMotion);
  return <MotionContext.Provider value={[mode, setMode, storage.isPersistent]}>{children}</MotionContext.Provider>;
}

export function usePetMotion() {
  return useContext(MotionContext);
}

export function reducesPetMotion(mode: PetMotion, deviceReduces?: boolean) {
  return mode === 'disabled' || mode === 'system' && !!deviceReduces;
}
