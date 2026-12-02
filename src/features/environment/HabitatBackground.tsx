import { useState } from 'react';
import type { PetType } from '../../types/index.ts';
import { HABITATS } from './environmentRegistry.ts';
import './environment.css';

export function HabitatBackground({ type }: { type: PetType }) {
  const [failedImage, setFailedImage] = useState('');
  const habitat = HABITATS[type];
  return <span className={`environment-habitat environment-habitat--${habitat.id}`} aria-hidden="true" data-habitat={habitat.id}>
    {failedImage !== habitat.image && <img src={habitat.image} alt="" width="960" height="720" onError={() => setFailedImage(habitat.image)} />}
  </span>;
}
