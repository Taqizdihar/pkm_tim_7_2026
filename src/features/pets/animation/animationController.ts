import {poseProperties} from './types.ts';
import type {
  AnimationClip, Easing, FixedAmbientSchedule, Frame, IntervalAmbientSchedule, LayerPose, PetAnimationEvent,
  PetAnimationManifest, PetAnimationPlaybackKind, PetAnimationSegment,
} from './types.ts';

const neutralPose: LayerPose = {x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, variant: 'default'};
const poseKeys = [...poseProperties, 'variant', 'flipX'] as const;
type PoseKey = typeof poseKeys[number];
type Pose = LayerPose[];

interface Playing {
  id: string;
  clip: AnimationClip;
  elapsed: number;
  cueIndex: number;
  priority: number;
  cueLimit: number;
  kind: PetAnimationPlaybackKind;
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

function setPose(pose: LayerPose, key: PoseKey, value: number | string | boolean | undefined) {
  if (key === 'variant') pose.variant = String(value);
  else if (key === 'flipX') {
    if (typeof value === 'boolean') pose.flipX = value;
  }
  else pose[key] = Number(value);
}

function blend(previous: Pose, current: Pose, alpha: number, parents: (number | undefined)[]): Pose {
  const visiblePose = alpha < 0.5 ? previous : current;
  return current.map((target, index) => {
    const from = previous[index];
    const mixed = {...target, variant: visiblePose[index].variant};
    for (const key of poseProperties) mixed[key] = from[key] + (target[key] - from[key]) * alpha;
    if (from.flipX !== undefined || target.flipX !== undefined) mixed.flipX = visiblePose[index].flipX;
    if (Boolean(from.flipX) !== Boolean(target.flipX)) {
      // Explicit actions can interrupt a turn. Show a foreshortened profile at the reflection.
      mixed.scaleX = Math.min(mixed.scaleX, .46 + .54 * Math.abs(2 * alpha - 1));
    }
    const parent = parents[index];
    // Eye and beak overlays must stay hidden while their parent displays a different face texture.
    if (parent !== undefined && previous[parent].variant !== current[parent].variant && visiblePose[index].opacity === 0) {
      mixed.opacity = 0;
    }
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
  private readonly hasFixedSegments: boolean;
  private readonly segmentCursor = new Map<string, number>();
  private readonly parents: (number | undefined)[];

  constructor(private readonly manifest: PetAnimationManifest, private readonly random = Math.random) {
    this.baseId = manifest.states.normal;
    this.defaults = manifest.layers.map(layer => ({...neutralPose, ...layer.defaults}));
    this.pose = this.defaults;
    this.hasFixedSegments = Object.values(manifest.ambient ?? {}).some(schedule => schedule.mode === 'fixed-segments');
    const layerIndices = new Map(manifest.layers.map((layer, index) => [layer.id, index]));
    this.parents = manifest.layers.map(layer => layer.parent ? layerIndices.get(layer.parent) : undefined);
  }

  get clipId() {
    return this.playing?.id ?? 'neutral';
  }

  get elapsedMs() {
    return this.playing?.elapsed ?? 0;
  }

  get kind() {
    return this.playing?.kind;
  }

  get segment(): PetAnimationSegment | undefined {
    const {schedule, playing} = this;
    if (!this.ambientEnabled || schedule?.mode !== 'fixed-segments' ||
      (playing?.kind !== 'base' && playing?.kind !== 'ambient')) return;
    return {
      elapsedMs: playing.elapsed,
      durationMs: schedule.segmentDurationMs,
      nextClipId: playing.kind === 'base' ? this.nextVariation(schedule).clip : this.baseId,
    };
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
    this.segmentCursor.clear();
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
    else if (enabled && this.playing?.kind === 'base' && this.schedule?.mode === 'fixed-segments') this.startBase();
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
      this.playing.elapsed %= this.playing.clip.durationMs;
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
    this.start(this.baseId, 'base', this.schedule?.mode === 'fixed-segments' ? 0 : this.baseElapsed);
  }

  private start(id: string, kind: PetAnimationPlaybackKind, elapsed: number, priority = 0, cueLimit = Infinity) {
    const clip = this.manifest.clips[id];
    let durationMs = Math.max(this.manifest.transitionMs, clip.transitionMs ?? 0,
      this.playing?.clip.transitionMs ?? 0);
    const schedule = this.schedule;
    if ((kind === 'base' || kind === 'ambient') && schedule?.mode === 'fixed-segments') {
      durationMs = Math.min(durationMs, schedule.segmentDurationMs);
    }
    this.transition = durationMs ? {from: this.pose, elapsed: 0, durationMs} : undefined;
    this.playing = {id, clip, elapsed, cueIndex: 0, priority, cueLimit, kind};
    if (!this.transition) this.pose = this.sample(clip, elapsed);
  }

  private get schedule() {
    const profiles = this.manifest.ambient;
    return profiles && Object.hasOwn(profiles, this.baseId) ? profiles[this.baseId] : undefined;
  }

  private nextVariation(schedule: FixedAmbientSchedule) {
    return schedule.variations[this.segmentCursor.get(this.baseId) ?? 0];
  }

  private startVariation(schedule: FixedAmbientSchedule) {
    const {clip} = this.nextVariation(schedule);
    const cursor = this.segmentCursor.get(this.baseId) ?? 0;
    this.segmentCursor.set(this.baseId, (cursor + 1) % schedule.variations.length);
    this.start(clip, 'ambient', 0);
  }

  private scheduleAmbient(delta: number, {intervalMs, variations}: IntervalAmbientSchedule) {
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
      let pose = frames ? sampleTrack(frames, base, t) : base;
      const wave = clip.waves && Object.hasOwn(clip.waves, layer.id) ? clip.waves[layer.id] : undefined;
      if (wave) {
        if (pose === base) pose = {...base};
        pose[wave.property] += wave.amplitude * Math.sin(2 * Math.PI * wave.cycles * t / clip.durationMs + wave.phase * Math.PI / 180);
      }
      return pose;
    });
  }

  advance(delta: number, audible: boolean) {
    const playing = this.playing;
    if (!playing || playing.kind === 'inspection' || !Number.isFinite(delta) || delta < 0) return [];
    const sounds: string[] = [];
    const schedule = this.schedule;
    if (schedule?.mode === 'fixed-segments' || (!schedule && this.hasFixedSegments)) {
      this.advanceSegments(delta, audible, sounds, schedule);
    } else {
      this.updatePose(playing, delta, audible, sounds);
      if (playing.kind === 'base' && schedule && this.ambientEnabled) this.scheduleAmbient(delta, schedule);
      else if (playing.kind !== 'base' && !playing.clip.loop && playing.elapsed >= playing.clip.durationMs) this.startBase();
    }
    return sounds;
  }

  private advanceSegments(delta: number, audible: boolean, sounds: string[], schedule?: FixedAmbientSchedule) {
    let remaining = delta;
    do {
      const playing = this.playing;
      if (!playing || playing.kind === 'inspection') return;
      const automatic = schedule && this.ambientEnabled && (playing.kind === 'base' || playing.kind === 'ambient');
      const completeAtEnd = automatic || !playing.clip.loop;
      const step = completeAtEnd ? Math.min(remaining, playing.clip.durationMs - playing.elapsed) : remaining;
      this.updatePose(playing, step, audible, sounds, Boolean(automatic));
      remaining -= step;
      if (completeAtEnd && playing.elapsed >= playing.clip.durationMs) {
        if (automatic && playing.kind === 'base') this.startVariation(schedule);
        else this.startBase();
      }
    } while (remaining > 0);
  }

  private updatePose(playing: Playing, delta: number, audible: boolean, sounds: string[], completeLoop = false) {
    const {clip} = playing;
    this.ambientElapsed += delta;
    playing.elapsed += delta;
    if (clip.loop && !completeLoop) playing.elapsed %= clip.durationMs;
    else playing.elapsed = Math.min(playing.elapsed, clip.durationMs);
    if (playing.kind === 'base') this.baseElapsed = playing.elapsed;

    const current = this.sample(clip, playing.elapsed);
    if (this.transition) {
      this.transition.elapsed += delta;
      const alpha = Math.min(1, this.transition.elapsed / this.transition.durationMs);
      this.pose = blend(this.transition.from, current, ease(alpha), this.parents);
      if (alpha === 1) this.transition = undefined;
    } else {
      this.pose = current;
    }

    if (playing.kind === 'event' && clip.cues) {
      while (playing.cueIndex < clip.cues.length && clip.cues[playing.cueIndex].at <= playing.elapsed) {
        const index = playing.cueIndex++;
        if (audible && index < playing.cueLimit) sounds.push(clip.cues[index].id);
      }
    }
  }
}
