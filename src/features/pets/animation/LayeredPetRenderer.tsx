import {useId, useLayoutEffect, useMemo, useRef, type RefObject} from 'react';
import {positionExpression, resolveExpressionAnchor} from '../expressions/expressionAnchor.ts';
import {AnimationController, getPersistentClip} from './animationController.ts';
import {botanicalEvent, showBotanicalBasePose} from './botanicalPlayback.ts';
import {petAnimationAssetUrl} from './registry.ts';
import {createRig, transformPoint} from './rig.ts';
import {reducesPetMotion, type PetMotion} from './motionPreference.tsx';
import type {PetAnimationEvent, PetAnimationPackage, PetAnimationLayer, PetAnimationProgress, Point} from './types.ts';
import './layered-pet.css';

export interface PetSceneGuides {
  fixed: {label: string; point: Point}[];
  moving: {label: string; point: Point; layer: string}[];
  contactLabel?: string;
  paths?: {label: string; points: Point[]}[];
  chains?: {label: string; points: PetSceneGuides['moving']}[];
}

interface LayeredPetRendererProps {
  pkg: PetAnimationPackage;
  label: string;
  state?: string;
  authoritative?:boolean;
  event?: PetAnimationEvent;
  paused?: boolean;
  neutral?: boolean;
  reducedMotion?: boolean;
  motionPreference?: PetMotion;
  expressionRef?: RefObject<HTMLSpanElement | null>;
  speed?: number;
  debug?: boolean;
  guides?: PetSceneGuides;
  isolatedLayer?: string | null;
  ambient?: boolean;
  inspection?: {clip: string; timeMs: number};
  onProgress?: (clip: string, timeMs: number, progress: PetAnimationProgress) => void;
  sound?: boolean;
  onCue?: (id: string) => (() => void) | void;
  onError?: () => void;
}

function layerAsset(asset: string, variants: PetAnimationLayer['variants'], variant?: string) {
  return variant && variant !== 'default' ? variants?.[variant] ?? asset : asset;
}

function setAttribute(element: Element, name: string, value: string) {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

type StripColumn = {x: number; first: number; last: number; ratio: number};
type TextureStrip = {left: StripColumn; right: StripColumn};
const stripOverlap = 1.5;

function buildTextureStrips(layers: PetAnimationLayer[]) {
  const strips = new Map<string, TextureStrip[]>();
  const indices = new Map(layers.map((layer, index) => [layer.id, index]));
  for (const layer of layers) {
    if (!layer.bounds || !layer.deform) continue;
    const [start, , width] = layer.bounds;
    const end = start + width;
    const anchors = layer.deform.anchors.map(id => {
      const index = indices.get(id)!;
      return {index, x: layers[index].pivot[0]};
    });
    const cuts = [start, ...anchors.map(a => a.x).filter(x => x > start && x < end), end];
    const columns = cuts.map(x => {
      const next = anchors.findIndex(anchor => anchor.x >= x);
      const right = anchors[next < 0 ? anchors.length - 1 : next];
      const left = next > 0 ? anchors[next - 1] : right;
      return {x, first: left.index, last: right.index, ratio: left === right ? 0 : (x - left.x) / (right.x - left.x)};
    });
    strips.set(layer.id, columns.slice(1).map((right, index) => ({left: columns[index], right})));
  }
  return strips;
}

function paintRig(svg: SVGSVGElement, pkg: PetAnimationPackage, strips: Map<string, TextureStrip[]>,
  onImageError: () => void, bubble?: HTMLSpanElement | null) {
  const {entry, manifest} = pkg;
  const rig = createRig(manifest.layers, manifest.plantedFeet);
  const getAnchor = bubble && resolveExpressionAnchor(pkg);
  const expression = getAnchor && bubble ? positionExpression(svg, bubble, manifest.canvas) : undefined;
  const layerIndices = new Map(manifest.layers.map((layer, index) => [layer.id, index]));
  const layerElements = manifest.layers.map(layer => svg.querySelector<SVGGElement>(`[data-rig-layer="${layer.id}"]`));
  const layerImages = layerElements.map(element => element?.querySelectorAll('image'));
  const textureElements = layerElements.map(element => element?.querySelectorAll<SVGGElement>('[data-rig-strip]'));
  const layerUrls = manifest.layers.map(layer => new Map([
    ...Object.entries(layer.variants ?? {}),
    ...(layer.asset ? [['default', layer.asset]] : []),
  ].map(([key, path]) => [key, petAnimationAssetUrl(entry, path)])));
  const previousVariants: string[] = [];
  const previousOpacities: number[] = [];
  let previousTransforms: ReturnType<typeof rig.calculate> | undefined;
  let debugElements: Array<SVGGElement | null> | undefined;

  for (const images of layerImages) images?.forEach(image => image.addEventListener('error', onImageError));

  function draw(controller: AnimationController, {debug, guides, isolatedLayer}: LayeredPetRendererProps) {
    const transforms = rig.calculate(controller.pose);
    if (getAnchor) expression?.setPoint(getAnchor(transforms));
    if (debug) debugElements ??= manifest.layers.map(layer => svg.querySelector(`[data-rig-pivot="${layer.id}"]`));
    else debugElements = undefined;

    transforms.forEach(({matrix, opacity}, index) => {
      const element = layerElements[index];
      const images = layerImages[index];
      const layer = manifest.layers[index];
      if (element && images?.length) {
        const previous = previousTransforms?.[index];
        if (!previous || matrix.some((value, axis) => value !== previous.matrix[axis])) {
          setAttribute(element, 'transform', `matrix(${matrix.map(value => Number(value.toFixed(4))).join(' ')})`);
        }
        const displayedOpacity = layer.id === isolatedLayer ? 1 : opacity;
        if (displayedOpacity !== previousOpacities[index]) {
          setAttribute(element, 'opacity', String(Number(displayedOpacity.toFixed(4))));
          previousOpacities[index] = displayedOpacity;
        }
        const variant = controller.pose[index].variant;
        if (variant !== previousVariants[index]) {
          const url = layerUrls[index].get(variant);
          if (url) images.forEach(image => setAttribute(image, 'href', url));
          previousVariants[index] = variant;
        }
        const sections = strips.get(layer.id);
        if (sections) {
          const displacement = ({first, last, ratio}: StripColumn) => {
            const left = controller.pose[first].y;
            return left + (controller.pose[last].y - left) * ratio;
          };
          textureElements[index]?.forEach((strip, i) => {
            const {left, right} = sections[i];
            const atLeft = displacement(left);
            const slope = (displacement(right) - atLeft) / (right.x - left.x);
            setAttribute(strip, 'transform', `matrix(1 ${slope.toFixed(5)} 0 1 0 ${(atLeft - slope * left.x).toFixed(4)})`);
          });
        }
      }

      const marker = debugElements?.[index];
      if (marker) {
        const [x, y] = transformPoint(matrix, layer.pivot);
        setAttribute(marker, 'transform', `translate(${x} ${y})`);
        const line = marker.querySelector('line');
        const parent = rig.parentIndices[index];
        if (line && parent !== undefined) {
          const [px, py] = transformPoint(transforms[parent].matrix, manifest.layers[parent].pivot);
          setAttribute(line, 'x2', String(px - x));
          setAttribute(line, 'y2', String(py - y));
        }
      }
    });
    if (guides) {
      const markers = svg.querySelectorAll<SVGGElement>('[data-moving-guide]');
      guides.moving.forEach(({layer, point}, index) => {
        const layerIndex = layerIndices.get(layer);
        const marker = markers[index];
        if (layerIndex !== undefined && marker) {
          const [x, y] = transformPoint(transforms[layerIndex].matrix, point);
          setAttribute(marker, 'transform', `translate(${x} ${y})`);
        }
      });
      const chains = svg.querySelectorAll('[data-moving-chain]');
      guides.chains?.forEach(({points}, index) => {
        const chain = chains[index];
        if (!chain) return;
        const coordinates = points.map(({layer, point}) => {
          const layerIndex = layerIndices.get(layer);
          return (layerIndex === undefined ? point : transformPoint(transforms[layerIndex].matrix, point)).join(',');
        });
        setAttribute(chain, 'points', coordinates.join(' '));
      });
    }
    previousTransforms = transforms;
  }

  return {
    draw,
    dispose() {
      expression?.dispose();
      for (const images of layerImages) images?.forEach(image => image.removeEventListener('error', onImageError));
    },
  };
}

function connectRenderer(svg: SVGSVGElement, initial: LayeredPetRendererProps, strips: Map<string, TextureStrip[]>) {
  const {manifest, entry} = initial.pkg;
  const botanical = Boolean(entry.wiltedFallback);
  const controller = new AnimationController(manifest);
  const painter = paintRig(svg, initial.pkg, strips, fail, initial.expressionRef?.current);
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const schedule = window.requestAnimationFrame?.bind(window) ?? ((callback: FrameRequestCallback) =>
    window.setTimeout(() => callback(performance.now()), 16));
  const cancelFrame = window.cancelAnimationFrame?.bind(window) ?? window.clearTimeout.bind(window);
  let props = initial;
  let visible = typeof IntersectionObserver === 'undefined';
  let previous: number | undefined;
  let frame: number | undefined;
  let failed = false;
  let lastEventId: string | undefined;
  let inspected: LayeredPetRendererProps['inspection'];
  const cancellations = new Set<() => void>();

  const silence = () => {
    for (const cancel of cancellations) cancel();
    cancellations.clear();
  };

  function stop() {
    if (frame !== undefined) cancelFrame(frame);
    frame = undefined;
    previous = undefined;
  }

  function fail() {
    if (failed) return;
    failed = true;
    stop();
    silence();
    svg.dataset.petMotion = 'failed';
    props.onError?.();
  }

  function tick(now: number) {
    frame = undefined;
    try {
      const speed = props.speed !== undefined && Number.isFinite(props.speed) ? Math.max(0.1, Math.min(3, props.speed)) : 1;
      const sounds = controller.advance(Math.max(0, now - (previous ?? now)) * speed, Boolean(props.sound));
      for (const id of sounds) {
        const cancel = props.onCue?.(id);
        if (cancel) cancellations.add(cancel);
      }
      previous = now;
      draw();
      if (controller.ticking) frame = schedule(tick);
      else svg.dataset.petMotion = 'paused';
    } catch {
      fail();
    }
  }

  function draw() {
    painter.draw(controller, props);
    if (svg.dataset.petClip !== controller.clipId) svg.dataset.petClip = controller.clipId;
    props.onProgress?.(controller.clipId, controller.elapsedMs, {kind: controller.kind, segment: controller.segment});
  }

  function sync(next = props) {
    if (failed) return;
    const wasAudible = props.sound;
    const stateChanged = next.state !== props.state;
    const priorCare = props.event?.plantState;
    const newEvent = next.event && next.event.id !== lastEventId ? next.event : undefined;
    const superseded = !next.authoritative && botanical && stateChanged && priorCare && priorCare.after !== next.state &&
      controller.kind === 'event' && !newEvent;
    props = next;
    const neutral = props.neutral || props.reducedMotion || reducesPetMotion(props.motionPreference ?? 'system', media?.matches);
    const enabled = !neutral && !props.paused && !props.inspection && visible && document.visibilityState !== 'hidden';
    controller.setAmbientEnabled(props.ambient !== false);
    if (neutral) {
      if (botanical && !props.neutral) showBotanicalBasePose(controller, manifest, props.state);
      else controller.reset();
      inspected = undefined;
      if (props.event) lastEventId = props.event.id;
    } else {
      if (botanical && (controller.clipId === 'neutral' || (props.paused && stateChanged) || superseded)) {
        const startState = props.paused || superseded ? props.state : newEvent?.plantState?.before ?? props.state;
        showBotanicalBasePose(controller, manifest, startState);
        if (superseded) silence();
      }
      controller.setBase(getPersistentClip(manifest, props.state));
      if (newEvent) {
        lastEventId = newEvent.id;
        const event = botanical ? botanicalEvent(manifest, newEvent, props.state) : newEvent;
        if (!(botanical && props.paused && event.plantState) && controller.receive(event)) silence();
      }
      if (props.inspection && props.inspection !== inspected) {
        controller.seek(props.inspection.clip, props.inspection.timeMs);
      } else if (!props.inspection && inspected) {
        controller.resumeFromSeek();
      }
      inspected = props.inspection;
    }
    draw();
    svg.dataset.petMotion = neutral ? 'static' : enabled && controller.ticking ? 'playing' : 'paused';
    if (!enabled || !props.sound && wasAudible) silence();
    if (!enabled || !controller.ticking) stop();
    else if (frame === undefined) frame = schedule(tick);
  }

  const observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.target === svg && entry.isIntersecting);
    sync();
  });
  const syncEnvironment = () => sync();
  observer?.observe(svg);
  document.addEventListener('visibilitychange', syncEnvironment);
  if (media?.addEventListener) media.addEventListener('change', syncEnvironment);
  else media?.addListener?.(syncEnvironment);
  sync();
  return {
    sync,
    dispose() {
      stop();
      silence();
      painter.dispose();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', syncEnvironment);
      if (media?.removeEventListener) media.removeEventListener('change', syncEnvironment);
      else media?.removeListener?.(syncEnvironment);
    },
  };
}

export function LayeredPetRenderer(props: LayeredPetRendererProps) {
  const {pkg, label, debug, guides, isolatedLayer} = props;
  const {manifest, entry} = pkg;
  const {width, height} = manifest.canvas;
  const stripId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const textureStrips = useMemo(() => buildTextureStrips(manifest.layers), [manifest]);
  const svg = useRef<SVGSVGElement>(null);
  const active = useRef<ReturnType<typeof connectRenderer>>(null);

  useLayoutEffect(() => {
    if (!svg.current) return;
    const connection = connectRenderer(svg.current, props, textureStrips);
    active.current = connection;
    return () => {
      connection.dispose();
      active.current = null;
    };
  }, [pkg, textureStrips]);
  useLayoutEffect(() => { active.current?.sync(props); });

  return <svg
    ref={svg}
    className="layered-pet"
    width={width}
    height={height}
    viewBox={`0 0 ${width} ${height}`}
    role="img"
    aria-label={label}
    focusable="false"
    data-pet-version={pkg.manifest.assetVersion}
    data-pet-species={pkg.manifest.speciesSlug}
  >
    {[...manifest.layers].sort((a, b) => a.zIndex - b.zIndex).map(layer => {
      if (!layer.asset || !layer.bounds) return null;
      const [x, y, layerWidth, layerHeight] = layer.bounds;
      const path = layerAsset(layer.asset, layer.variants, layer.defaults?.variant);
      const image = <image href={petAnimationAssetUrl(entry, path)} x={x} y={y} width={layerWidth} height={layerHeight} preserveAspectRatio="none" />;
      const strips = textureStrips.get(layer.id);
      return <g
        key={layer.id}
        data-rig-layer={layer.id}
        visibility={isolatedLayer && isolatedLayer !== layer.id ? 'hidden' : undefined}
        opacity={layer.defaults?.opacity ?? 1}
      >
        {strips ? strips.map(({left, right}, i) => {
          const id = `${stripId}-${layer.id}-${i}`;
          // The clip edges are anti-aliased independently after scaling to a mobile viewport.
          const start = left.x - (i > 0 ? stripOverlap : 0);
          const end = right.x + (i < strips.length - 1 ? stripOverlap : 0);
          return <g key={id}>
            <clipPath id={id} clipPathUnits="userSpaceOnUse"><rect x={start} y={y} width={end - start} height={layerHeight} /></clipPath>
            <g data-rig-strip={i} data-strip-start={left.x} clipPath={`url(#${id})`}>{image}</g>
          </g>;
        }) : image}
      </g>;
    })}
    {debug && <g className="layered-pet__debug" aria-hidden="true">
      {manifest.layers.map(layer => <g key={layer.id} data-rig-pivot={layer.id}>
        {layer.parent && <line x1="0" y1="0" />}
        <circle r="4" />
        <text x="7" y="-6">{layer.id}</text>
      </g>)}
    </g>}
    {guides && <g className="layered-pet__debug layered-pet__guides" aria-hidden="true">
      {guides.paths?.map(({label, points}) => <polyline key={label} points={points.map(point => point.join(',')).join(' ')}><title>{label}</title></polyline>)}
      {guides.chains?.map(({label}) => <polyline key={label} data-moving-chain><title>{label}</title></polyline>)}
      {guides.fixed.map(({label, point: [x, y]}) => <g key={label} transform={`translate(${x} ${y})`}>
        <line x1="-16" x2="16" />
        <text x="-8" y="-10" textAnchor="end" visibility={guides.contactLabel && guides.contactLabel !== label ? 'hidden' : undefined}>{label}</text>
      </g>)}
      {guides.moving.map(({label}) => <g key={label} data-moving-guide="">
        <circle r="6" />
        <text x="9" y="18" visibility={guides.contactLabel && guides.contactLabel !== label ? 'hidden' : undefined}>{label}</text>
      </g>)}
    </g>}
  </svg>;
}
