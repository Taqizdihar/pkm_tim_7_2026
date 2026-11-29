import {poseProperties} from './types.ts';
import type {AnimationClip, Easing, Frame, LayerPose, PetAnimationEvent, PetAnimationManifest} from './types.ts';

const neutralPose: LayerPose = {x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, variant: 'default'};
const poseKeys = [...poseProperties, 'variant'] as const;
type PoseKey = typeof poseKeys[number];
type Pose = LayerPose[];

interface Playing {
  id: string;
  clip: AnimationClip;
  elapsed: number;
  cueIndex: number;
  priority: number;
  cueLimit: number;
  temporary: boolean;
}

function ease(t: number, shape: Easing = 'smooth') {
  switch (shape) {
    case 'in': return t * t;
    case 'out': return t * (2 - t);
    case 'linear': return t;
    default: return t * t * (3 - 2 * t);
  }
}

function sampleTrack(frames: Frame[], base: LayerPose, t: number) {
  const pose = {...base};
  for (const key of poseKeys) {
    let previousTime = 0;
    let previousValue = base[key];
    for (const frame of frames) {
      const next = frame[key];
      if (next === undefined) continue;
      if (frame.at > t) {
        if (typeof next === 'number' && typeof previousValue === 'number') {
          const alpha = ease((t - previousTime) / (frame.at - previousTime), frame.ease);
          previousValue += (next - previousValue) * alpha;
        }
        break;
      }
      previousTime = frame.at;
      previousValue = next;
    }
    setPose(pose, key, previousValue);
  }
  return pose;
}

function setPose(pose: LayerPose, key: PoseKey, value: number | string) {
  if (key === 'variant') pose.variant = String(value);
  else pose[key] = Number(value);
}

function blend(previous: Pose, current: Pose, alpha: number): Pose {
  return current.map((target, index) => {
    const from = previous[index];
    const mixed = {...target, variant: alpha < 0.5 ? from.variant : target.variant};
    for (const key of poseProperties) mixed[key] = from[key] + (target[key] - from[key]) * alpha;
    return mixed;
  });
}

export function getPersistentClip(manifest: PetAnimationManifest, state?: string) {
  if (['sick', 'needs-care', 'needsCare', 'wilted'].includes(state ?? '')) {
    return manifest.states.needsCare ?? manifest.states.normal;
  }
  if (state === 'resting' || state === 'rest') return manifest.states.resting ?? manifest.states.normal;
  return manifest.states.normal;
}

export class AnimationController {
  readonly defaults: Pose;
  pose: Pose;
  private baseId: string;
  private playing?: Playing;
  private transition?: {from: Pose; elapsed: number};
  private readonly seen = new Set<string>();

  constructor(private readonly manifest: PetAnimationManifest) {
    this.baseId = manifest.states.normal;
    this.defaults = manifest.layers.map(layer => ({...neutralPose, ...layer.defaults}));
    this.pose = this.defaults;
  }

  get clipId() {
    return this.playing?.id ?? 'neutral';
  }

  get ticking() {
    return Boolean(this.playing &&
      (this.transition || this.playing.clip.loop || this.playing.elapsed < this.playing.clip.durationMs));
  }

  reset() {
    this.playing = undefined;
    this.transition = undefined;
    this.pose = this.defaults;
  }

  setBase(id: string) {
    if (!Object.hasOwn(this.manifest.clips, id)) return;
    this.baseId = id;
    if (!this.playing || (!this.playing.temporary && this.playing.id !== id)) this.start(id);
  }

  receive(event: PetAnimationEvent | undefined) {
    if (!event || this.seen.has(event.id)) return false;
    const clip = event.clip ?? (event.action && Object.hasOwn(this.manifest.actions, event.action)
      ? this.manifest.actions[event.action] : undefined);
    if (!clip || !Object.hasOwn(this.manifest.clips, clip)) return false;
    this.seen.add(event.id);
    if (this.seen.size > 32) {
      const oldest = this.seen.values().next();
      if (!oldest.done) this.seen.delete(oldest.value);
    }
    const priority = event.priority ?? 2;
    if (this.playing?.temporary && priority < this.playing.priority) return false;
    this.start(clip, true, priority, event.cueLimit);
    return true;
  }

  private start(id: string, temporary = false, priority = 0, cueLimit = Infinity) {
    const clip = this.manifest.clips[id];
    this.transition = this.manifest.transitionMs ? {from: this.pose, elapsed: 0} : undefined;
    this.playing = {id, clip, elapsed: 0, cueIndex: 0, priority, cueLimit, temporary};
    if (!this.transition) this.pose = this.sample(clip, 0);
  }

  private sample(clip: AnimationClip, t: number) {
    return this.manifest.layers.map((layer, index) => {
      const frames = Object.hasOwn(clip.tracks, layer.id) ? clip.tracks[layer.id] : undefined;
      const base = this.defaults[index];
      return frames ? sampleTrack(frames, base, t) : base;
    });
  }

  advance(delta: number, audible: boolean) {
    const playing = this.playing;
    if (!playing) return [];
    const {clip} = playing;
    playing.elapsed += delta;
    if (clip.loop) playing.elapsed %= clip.durationMs;
    else playing.elapsed = Math.min(playing.elapsed, clip.durationMs);

    const current = this.sample(clip, playing.elapsed);
    if (this.transition) {
      this.transition.elapsed += delta;
      const alpha = Math.min(1, this.transition.elapsed / this.manifest.transitionMs);
      this.pose = blend(this.transition.from, current, ease(alpha));
      if (alpha === 1) this.transition = undefined;
    } else {
      this.pose = current;
    }

    const sounds: string[] = [];
    if (playing.temporary && clip.cues) {
      while (playing.cueIndex < clip.cues.length && clip.cues[playing.cueIndex].at <= playing.elapsed) {
        const index = playing.cueIndex++;
        if (audible && index < playing.cueLimit) sounds.push(clip.cues[index].id);
      }
    }
    if (playing.temporary && !clip.loop && playing.elapsed >= clip.durationMs) this.start(this.baseId);
    return sounds;
  }
}
