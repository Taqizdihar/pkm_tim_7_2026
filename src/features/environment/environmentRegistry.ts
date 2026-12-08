import type { PetType } from '../../types/index.ts';
import type { SkyPhase } from './deviceEnvironment.ts';

export const SKY_ASSETS: Record<SkyPhase, string> = {
  morning: '/assets/generated/sky-morning-v1.webp',
  daytime: '/assets/environment/sky/daytime-v1.webp',
  afternoon: '/assets/environment/sky/afternoon-v1.webp',
  sunset: '/assets/environment/sky/sunset-v1.webp',
  night: '/assets/environment/sky/night-v1.webp',
};

export const HABITATS: Record<PetType, { id: string; image: string }> = {
  tunas: { id: 'garden', image: '/assets/environment/habitats/garden-v1.webp' },
  koki: { id: 'freshwater', image: '/assets/environment/habitats/freshwater-v1.webp' },
  kuning: { id: 'farmyard', image: '/assets/environment/habitats/farmyard-v1.webp' },
  ternak: { id: 'farmyard', image: '/assets/environment/habitats/farmyard-v1.webp' },
};
