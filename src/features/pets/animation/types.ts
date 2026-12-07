export type Point = [x: number, y: number];
export type Bounds = [x: number, y: number, width: number, height: number];
export type Easing = 'linear' | 'smooth' | 'in' | 'out';

export const poseProperties = ['x', 'y', 'rotation', 'scaleX', 'scaleY', 'opacity'] as const;
export type PoseProperty = typeof poseProperties[number];
export type LayerPose = Record<PoseProperty, number> & {variant: string; flipX?: boolean};

export interface PetAnimationLayer {
  id: string;
  asset?: string;
  parent?: string | null;
  bounds?: Bounds;
  pivot: Point;
  zIndex: number;
  defaults?: Partial<LayerPose>;
  variants?: Record<string, string>;
  deform?: {anchors: string[]};
}

export interface Frame extends Partial<LayerPose> {
  at: number;
  ease?: Easing;
}

export interface AnimationClip {
  durationMs: number;
  loop?: boolean;
  transitionMs?: number;
  tracks: Record<string, Frame[]>;
  waves?: Record<string, {property: 'y' | 'rotation'; amplitude: number; cycles: number; phase: number}>;
  cues?: {at: number; id: string}[];
}

export interface IntervalAmbientSchedule {
  mode?: 'interval';
  intervalMs: {min: number; max: number};
  variations: {clip: string; weight: number; cooldownMs?: number}[];
}

export interface FixedAmbientSchedule {
  mode: 'fixed-segments';
  segmentDurationMs: number;
  alternateBase: true;
  selection: 'round-robin';
  variations: {clip: string}[];
}

export type AmbientSchedule = IntervalAmbientSchedule | FixedAmbientSchedule;

export type PetAnimationPlaybackKind = 'base' | 'event' | 'ambient' | 'inspection';

export interface PetAnimationSegment {
  elapsedMs: number;
  durationMs: number;
  nextClipId: string;
}

export interface PetAnimationProgress {
  kind: PetAnimationPlaybackKind | undefined;
  segment: PetAnimationSegment | undefined;
}

export interface PlantedFoot {
  thigh: string;
  shank: string;
  foot: string;
}

export interface PetAnimationManifest {
  schemaVersion: 1;
  assetVersion: string;
  speciesSlug: string;
  renderer: 'layered-2d';
  sourceImage: string;
  staticFallback: string;
  canvas: {width: number; height: number};
  layers: PetAnimationLayer[];
  states: {normal: string; needsCare?: string; resting?: string};
  actions: Record<string, string>;
  transitionMs: number;
  clips: Record<string, AnimationClip>;
  ambient?: Record<string, AmbientSchedule>;
  plantedFeet?: PlantedFoot[];
  group?: {representatives: 1};
}

export interface PetAnimationEntry {
  speciesSlug: string;
  sourceImages: readonly string[];
  manifestUrl: string;
  assetVersion: string;
  wiltedFallback?: string;
  expressionAnchor?: {layer: string; point: Point; wiltedLayer?: string};
}

export interface PetAnimationPackage {
  entry: PetAnimationEntry;
  manifest: PetAnimationManifest;
}

export interface PetAnimationEvent {
  id: string;
  clip?: string;
  action?: string;
  priority?: number;
  cueLimit?: number;
  plantState?: {before: PlantCareState; after: PlantCareState};
}

export type PlantCareState = 'normal' | 'wilted';

export type PetAnimationStatus = 'static' | 'loading' | 'ready' | 'failed';
