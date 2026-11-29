import {useCallback,useEffect,useRef,useState} from 'react';
import type {Cultivation} from '../../api/memberTypes.ts';
import type {PetAnimationEvent} from './animation/types.ts';
import {canAnimateOwnedPet} from './careAnimation.ts';
import {PetVisual} from './PetVisual.tsx';

export interface PetPlaybackSettings {
  paused: boolean;
  sound: boolean;
  toggleMotion: () => void;
}

export function PetMotionToggle({playback}: {playback: PetPlaybackSettings}) {
  return <button type="button" className="text-button pet-motion-toggle" onClick={playback.toggleMotion}>
    {playback.paused ? 'Lanjutkan animasi' : 'Jeda animasi'}
  </button>;
}

export function PetPreview({pet, playback, event}: {
  pet: Cultivation;
  playback: PetPlaybackSettings;
  event?: PetAnimationEvent;
}) {
  const [ready, setReady] = useState(false);
  const visual = useRef<HTMLDivElement>(null);
  const animated = canAnimateOwnedPet(pet);
  const updateStatus = useCallback((status: string) => setReady(status === 'ready'), []);
  useEffect(() => {
    if (event?.id) visual.current?.closest('dialog')?.scrollTo({top:0,behavior:'instant'});
  }, [event?.id]);
  return <>
    <div ref={visual} className={`pet-detail-visual gh-habitat--${pet.species.type || 'tunas'}`}>
      <PetVisual pet={pet} animated={animated} paused={playback.paused}
        sound={playback.sound} event={event} onStatus={updateStatus}/>
    </div>
    {animated && <div className="pet-motion-controls pet-motion-controls--preview">{ready && <PetMotionToggle playback={playback}/>}</div>}
  </>;
}
