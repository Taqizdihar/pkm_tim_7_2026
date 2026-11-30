import {getPersistentClip, type AnimationController} from './animationController.ts';
import type {PetAnimationEvent, PetAnimationManifest} from './types.ts';

export function plantCareState(before?: string, after?: string): PetAnimationEvent['plantState'] {
  if ((before === 'wilted' || before === 'normal') && (after === 'wilted' || after === 'normal')) {
    return {before, after};
  }
}

export function botanicalEvent(manifest: PetAnimationManifest, event: PetAnimationEvent, state?: string): PetAnimationEvent {
  const base = event.clip ?? (event.action && Object.hasOwn(manifest.actions, event.action) ? manifest.actions[event.action] : undefined);
  if (!base || (event.plantState?.before ?? state) !== 'wilted') return event;
  const suffix = event.plantState?.after === 'normal' && state === 'normal' ? 'recover' : 'wilted';
  const clip = `${base}-${suffix}`;
  return Object.hasOwn(manifest.clips, clip) ? {...event, clip} : event;
}

export function showBotanicalBasePose(controller: AnimationController, manifest: PetAnimationManifest, state?: string) {
  const clip = getPersistentClip(manifest, state);
  controller.setBase(clip);
  controller.seek(clip, 0);
  controller.resumeFromSeek();
}
