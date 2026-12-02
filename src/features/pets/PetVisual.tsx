import {Bird,Fish,Sprout} from 'lucide-react';
import {Component, useEffect, useState} from 'react';
import type {ReactNode} from 'react';
import type {Cultivation,PetSpecies} from '../../api/memberTypes.ts';
import {playPetAudioCue} from '../../utils/audioEffects.ts';
import {LayeredPetRenderer} from './animation/LayeredPetRenderer.tsx';
import {getPetAnimationPackage, usePetAnimationPackage} from './animation/registry.ts';
import type {PetAnimationEvent, PetAnimationProgress, PetAnimationStatus} from './animation/types.ts';

export const PET_CATEGORIES={tunas:'Tanaman',koki:'Ikan',kuning:'Ayam'} as const;
export const quantityLabel=(pet:{quantity:number;species:Pick<PetSpecies,'type'>})=>`${pet.quantity.toLocaleString('id-ID')} ${pet.species.type==='tunas'?'tanaman':'ekor'}`;
export const petDescription=(pet:Cultivation)=>`${pet.species.name} · ${pet.petMode==='group'?'Kelompok':pet.species.type==='tunas'?'Satu tanaman':'Satu ekor'} · ${quantityLabel(pet)}`;

interface PetVisualProps {
  pet: {
    id?: string;
    species: Pick<PetSpecies, 'name' | 'type' | 'images'> & {slug?: string};
    visualState?: string;
    condition?:Cultivation['condition'];
  };
  compact?: boolean;
  animated?: boolean;
  paused?: boolean;
  reducedMotion?: boolean;
  event?: PetAnimationEvent;
  sound?: boolean;
  onStatus?: (status: PetAnimationStatus) => void;
  onProgress?: (clip: string, timeMs: number, progress: PetAnimationProgress) => void;
}

class PetVisualBoundary extends Component<{fallback: () => void; children: ReactNode}, {failed: boolean}> {
  state = {failed: false};

  static getDerivedStateFromError() {
    return {failed: true};
  }

  componentDidCatch() {
    this.props.fallback();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function PetVisual(props: PetVisualProps) {
  const {pet} = props;
  return <PetVisualContent key={pet.id ?? pet.species.slug} {...props} />;
}

function PetVisualContent({
  pet, compact = false, animated = false, paused, reducedMotion, event, sound, onStatus, onProgress,
}: PetVisualProps) {
  const {species, visualState} = pet;
  const [failedImage, setFailedImage] = useState('');
  const [failedPackage, setFailedPackage] = useState('');
  const compatible = getPetAnimationPackage(species);
  const entry = animated && !compact ? compatible : undefined;
  const result = usePetAnimationPackage(entry);
  const status = entry && failedPackage === entry.manifestUrl ? 'failed' : result.status;
  const wiltedFallback = compatible?.wiltedFallback;
  const holdPlantState = wiltedFallback && status === 'loading' && event?.plantState && !paused && !reducedMotion &&
    !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const displayState = holdPlantState ? event?.plantState?.before ?? visualState : visualState;
  const image = wiltedFallback && displayState === 'wilted' ? species.images.wilted || wiltedFallback :
    status === 'failed' && entry ? entry.sourceImages[0] : species.images[displayState || 'normal'] || species.images.normal;
  const packageUrl = entry?.manifestUrl || '';
  const rejectPackage = () => setFailedPackage(packageUrl);
  const Icon = species.type === 'koki' ? Fish : species.type === 'kuning' ? Bird : Sprout;
  useEffect(() => { onStatus?.(status); }, [onStatus, status]);

  return <span className={`pet-visual${compact ? ' pet-visual--compact' : ''}${entry ? ' pet-visual--layered' : ''}`} data-pet-visual={status}>
    {result.pkg && status === 'ready' ? <PetVisualBoundary key={packageUrl} fallback={rejectPackage}>
      <LayeredPetRenderer
        pkg={result.pkg}
        label={species.name}
        state={visualState}
        authoritative={!!pet.condition}
        event={event}
        paused={paused}
        reducedMotion={reducedMotion}
        sound={sound}
        onCue={playPetAudioCue}
        onProgress={onProgress}
        onError={rejectPackage}
      />
    </PetVisualBoundary> : image && failedImage !== image
      ? <img src={image} alt={species.name} width={260} height={260} draggable={false} onError={() => setFailedImage(image)} />
      : <span className="pet-visual__fallback"><Icon aria-hidden="true" /><span>{species.name}</span></span>}
  </span>;
}
