import {useEffect,useRef} from 'react';
import type {Cultivation} from '../../api/memberTypes.ts';
import type {PetAnimationEvent,PetAnimationStatus} from './animation/types.ts';
import {canAnimateOwnedPet} from './careAnimation.ts';
import {PetVisual} from './PetVisual.tsx';

export function PetPreview({pet, sound, event, paused = false, onStatus}: {
  pet: Cultivation;
  sound: boolean;
  event?: PetAnimationEvent;
  paused?: boolean;
  onStatus?: (status:PetAnimationStatus)=>void;
}) {
  const visual = useRef<HTMLDivElement>(null);
  const animated = canAnimateOwnedPet(pet);
  useEffect(() => {
    if (event?.id) visual.current?.closest('dialog')?.scrollTo({top:0,behavior:'instant'});
  }, [event?.id]);
  return <div ref={visual} className={`pet-detail-visual gh-habitat--${pet.species.type || 'tunas'}`}>
    <PetVisual pet={pet} animated={animated} sound={sound} event={event} paused={paused} onStatus={onStatus}/>
  </div>;
}
