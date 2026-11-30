import {poseProperties} from './types.ts';
import type {AnimationClip, Easing, Frame, LayerPose, PetAnimationEvent, PetAnimationManifest} from './types.ts';

const neutralPose: LayerPose = {x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, variant: 'default'};
const poseKeys = [...poseProperties, 'variant'] as const;
type PoseKey = typeof poseKeys[number];
type Pose = LayerPose[];
type PlaybackKind = 'base' | 'event' | 'ambient' | 'inspection';

interface Playing {
  id: string;
  clip: AnimationClip;
  elapsed: number;
  cueIndex: number;
  priority: number;
  cueLimit: number;
  kind: PlaybackKind;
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
  private baseElapsed = 0;
  private playing?: Playing;
  private transition?: {from: Pose; elapsed: number; durationMs: number};
  private readonly seen = new Set<string>();
  private ambientEnabled = true;
  private ambientRemaining?: number;
  private ambientElapsed = 0;
  private previousAmbient?: string;
  private readonly ambientReadyAt = new Map<string, number>();

  constructor(private readonly manifest: PetAnimationManifest, private readonly random = Math.random) {
    this.baseId = manifest.states.normal;
    this.defaults = manifest.layers.map(layer => ({...neutralPose, ...layer.defaults}));
    this.pose = this.defaults;
  }

  get clipId() {
    return this.playing?.id ?? 'neutral';
  }

  get elapsedMs() {
    return this.playing?.elapsed ?? 0;
  }

  get ticking() {
    return Boolean(this.playing && this.playing.kind !== 'inspection' &&
      (this.transition || this.playing.clip.loop || this.playing.elapsed < this.playing.clip.durationMs));
  }

  reset() {
    this.playing = undefined;
    this.transition = undefined;
    this.baseElapsed = 0;
    this.ambientRemaining = undefined;
    this.ambientElapsed = 0;
    this.previousAmbient = undefined;
    this.ambientReadyAt.clear();
    this.pose = this.defaults;
  }

  setBase(id: string) {
    if (!Object.hasOwn(this.manifest.clips, id)) return;
    const changed = this.baseId !== id;
    if (changed) {
      this.baseId = id;
      this.baseElapsed = 0;
      this.ambientRemaining = undefined;
    }
    if (!this.playing || (changed && (this.playing.kind === 'base' || this.playing.kind === 'ambient'))) {
      this.startBase();
    }
  }

  setAmbientEnabled(enabled: boolean) {
    if (enabled === this.ambientEnabled) return;
    this.ambientEnabled = enabled;
    this.ambientRemaining = undefined;
    if (!enabled && this.playing?.kind === 'ambient') this.startBase();
  }

  seek(id: string, timeMs: number) {
    if (!Object.hasOwn(this.manifest.clips, id) || !Number.isFinite(timeMs)) return false;
    const clip = this.manifest.clips[id];
    const elapsed = Math.max(0, Math.min(timeMs, clip.durationMs));
    let cueIndex = 0;
    while (clip.cues && cueIndex < clip.cues.length && clip.cues[cueIndex].at <= elapsed) cueIndex++;
    this.playing = {id, clip, elapsed, cueIndex, priority: 0, cueLimit: Infinity, kind: 'inspection'};
    this.transition = undefined;
    this.ambientRemaining = undefined;
    this.pose = this.sample(clip, elapsed);
    return true;
  }

  resumeFromSeek() {
    if (this.playing?.kind !== 'inspection') return;
    if (!this.playing.clip.loop && this.playing.elapsed === this.playing.clip.durationMs) {
      this.startBase();
    } else if (this.playing.clip.loop && this.playing.id === this.baseId) {
      this.baseElapsed = this.playing.elapsed;
      this.playing.kind = 'base';
    } else {
      this.playing.kind = 'event';
    }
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
    if (this.playing?.kind === 'event' && priority < this.playing.priority) return false;
    this.ambientRemaining = undefined;
    this.start(clip, 'event', 0, priority, event.cueLimit);
    return true;
  }

  private startBase() {
    this.start(this.baseId, 'base', this.baseElapsed);
  }

  private start(id: string, kind: PlaybackKind, elapsed: number, priority = 0, cueLimit = Infinity) {
    const clip = this.manifest.clips[id];
    const durationMs = Math.max(this.manifest.transitionMs, clip.transitionMs ?? 0,
      this.playing?.clip.transitionMs ?? 0);
    this.transition = durationMs ? {from: this.pose, elapsed: 0, durationMs} : undefined;
    this.playing = {id, clip, elapsed, cueIndex: 0, priority, cueLimit, kind};
    if (!this.transition) this.pose = this.sample(clip, elapsed);
  }

  private scheduleAmbient(delta: number) {
    const profiles = this.manifest.ambient;
    if (!this.ambientEnabled || !profiles || !Object.hasOwn(profiles, this.baseId)) return;
    const {intervalMs, variations} = profiles[this.baseId];
    this.ambientRemaining ??= intervalMs.min + this.random() * (intervalMs.max - intervalMs.min);
    this.ambientRemaining -= delta;
    if (this.ambientRemaining > 0) return;

    const choices = variations.filter(variation => variations.length === 1 || variation.clip !== this.previousAmbient);
    const ready = choices.filter(variation => (this.ambientReadyAt.get(variation.clip) ?? 0) <= this.ambientElapsed);
    if (!ready.length) {
      this.ambientRemaining = Math.min(...choices.map(variation => this.ambientReadyAt.get(variation.clip) ?? 0)) -
        this.ambientElapsed;
      return;
    }
    let ticket = this.random() * ready.reduce((total, variation) => total + variation.weight, 0);
    const selected = ready.find(variation => (ticket -= variation.weight) < 0) ?? ready[ready.length - 1];
    this.previousAmbient = selected.clip;
    this.ambientReadyAt.set(selected.clip, this.ambientElapsed + (selected.cooldownMs ?? 0));
    this.ambientRemaining = undefined;
    this.start(selected.clip, 'ambient', 0);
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
    if (!playing || playing.kind === 'inspection') return [];
    const {clip} = playing;
    this.ambientElapsed += delta;
    playing.elapsed += delta;
    if (clip.loop) playing.elapsed %= clip.durationMs;
    else playing.elapsed = Math.min(playing.elapsed, clip.durationMs);
    if (playing.kind === 'base') this.baseElapsed = playing.elapsed;

    const current = this.sample(clip, playing.elapsed);
    if (this.transition) {
      this.transition.elapsed += delta;
      const alpha = Math.min(1, this.transition.elapsed / this.transition.durationMs);
      this.pose = blend(this.transition.from, current, ease(alpha));
      if (alpha === 1) this.transition = undefined;
    } else {
      this.pose = current;
    }

    const sounds: string[] = [];
    if (playing.kind === 'event' && clip.cues) {
      while (playing.cueIndex < clip.cues.length && clip.cues[playing.cueIndex].at <= playing.elapsed) {
        const index = playing.cueIndex++;
        if (audible && index < playing.cueLimit) sounds.push(clip.cues[index].id);
      }
    }
    if (playing.kind === 'base') this.scheduleAmbient(delta);
    else if (!clip.loop && playing.elapsed >= clip.durationMs) this.startBase();
    return sounds;
  }
}
