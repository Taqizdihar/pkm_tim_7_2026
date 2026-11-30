import {useLayoutEffect, useRef} from 'react';
import {AnimationController, getPersistentClip} from './animationController.ts';
import {petAnimationAssetUrl} from './registry.ts';
import {createRig, transformPoint} from './rig.ts';
import type {PetAnimationEvent, PetAnimationPackage, PetAnimationLayer, PetAnimationProgress, Point} from './types.ts';
import './layered-pet.css';

export interface PetSceneGuides {
  fixed: {label: string; point: Point}[];
  moving: {label: string; point: Point; layer: string}[];
  paths?: {label: string; points: Point[]}[];
}

interface LayeredPetRendererProps {
  pkg: PetAnimationPackage;
  label: string;
  state?: string;
  event?: PetAnimationEvent;
  paused?: boolean;
  neutral?: boolean;
  reducedMotion?: boolean;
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

function paintRig(svg: SVGSVGElement, pkg: PetAnimationPackage, onImageError: () => void) {
  const {entry, manifest} = pkg;
  const rig = createRig(manifest.layers, manifest.plantedFeet);
  const layerElements = manifest.layers.map(layer => svg.querySelector<SVGGElement>(`[data-rig-layer="${layer.id}"]`));
  const layerImages = layerElements.map(element => element?.querySelector('image'));
  const layerUrls = manifest.layers.map(layer => new Map([
    ...Object.entries(layer.variants ?? {}),
    ...(layer.asset ? [['default', layer.asset]] : []),
  ].map(([key, path]) => [key, petAnimationAssetUrl(entry, path)])));
  const previousVariants: string[] = [];
  const previousOpacities: number[] = [];
  let previousTransforms: ReturnType<typeof rig.calculate> | undefined;
  let debugElements: Array<SVGGElement | null> | undefined;

  for (const image of layerImages) image?.addEventListener('error', onImageError);

  function draw(controller: AnimationController, {debug, guides, isolatedLayer}: LayeredPetRendererProps) {
    const transforms = rig.calculate(controller.pose);
    if (debug) debugElements ??= manifest.layers.map(layer => svg.querySelector(`[data-rig-pivot="${layer.id}"]`));
    else debugElements = undefined;

    transforms.forEach(({matrix, opacity}, index) => {
      const element = layerElements[index];
      const image = layerImages[index];
      const layer = manifest.layers[index];
      if (element && image) {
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
          if (url) setAttribute(image, 'href', url);
          previousVariants[index] = variant;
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
        const layerIndex = manifest.layers.findIndex(item => item.id === layer);
        const marker = markers[index];
        if (layerIndex >= 0 && marker) {
          const [x, y] = transformPoint(transforms[layerIndex].matrix, point);
          setAttribute(marker, 'transform', `translate(${x} ${y})`);
        }
      });
    }
    previousTransforms = transforms;
  }

  return {
    draw,
    dispose() {
      for (const image of layerImages) image?.removeEventListener('error', onImageError);
    },
  };
}

function connectRenderer(svg: SVGSVGElement, initial: LayeredPetRendererProps) {
  const controller = new AnimationController(initial.pkg.manifest);
  const painter = paintRig(svg, initial.pkg, fail);
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let props = initial;
  let visible = typeof IntersectionObserver === 'undefined';
  let previous: number | undefined;
  let frame = 0;
  let failed = false;
  let lastEventId: string | undefined;
  let inspected: LayeredPetRendererProps['inspection'];
  const cancellations = new Set<() => void>();

  const silence = () => {
    for (const cancel of cancellations) cancel();
    cancellations.clear();
  };

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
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
    frame = 0;
    try {
      const speed = props.speed !== undefined && Number.isFinite(props.speed) ? Math.max(0.1, Math.min(3, props.speed)) : 1;
      const sounds = controller.advance(Math.max(0, now - (previous ?? now)) * speed, Boolean(props.sound));
      for (const id of sounds) {
        const cancel = props.onCue?.(id);
        if (cancel) cancellations.add(cancel);
      }
      previous = now;
      draw();
      if (controller.ticking) frame = requestAnimationFrame(tick);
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
    props = next;
    const neutral = props.neutral || props.reducedMotion || media?.matches;
    const enabled = !neutral && !props.paused && !props.inspection && visible && document.visibilityState !== 'hidden';
    controller.setAmbientEnabled(props.ambient !== false);
    if (neutral) {
      controller.reset();
      inspected = undefined;
      if (props.event) lastEventId = props.event.id;
    } else {
      controller.setBase(getPersistentClip(props.pkg.manifest, props.state));
      if (props.event && props.event.id !== lastEventId) {
        lastEventId = props.event.id;
        if (controller.receive(props.event)) silence();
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
    else if (!frame) frame = requestAnimationFrame(tick);
  }

  const observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.target === svg && entry.isIntersecting);
    sync();
  });
  const syncEnvironment = () => sync();
  observer?.observe(svg);
  document.addEventListener('visibilitychange', syncEnvironment);
  media?.addEventListener('change', syncEnvironment);
  sync();
  return {
    sync,
    dispose() {
      stop();
      silence();
      painter.dispose();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', syncEnvironment);
      media?.removeEventListener('change', syncEnvironment);
    },
  };
}

export function LayeredPetRenderer(props: LayeredPetRendererProps) {
  const {pkg, label, debug, guides, isolatedLayer} = props;
  const {manifest, entry} = pkg;
  const {width, height} = manifest.canvas;
  const svg = useRef<SVGSVGElement>(null);
  const active = useRef<ReturnType<typeof connectRenderer>>(null);

  useLayoutEffect(() => {
    if (!svg.current) return;
    const connection = connectRenderer(svg.current, props);
    active.current = connection;
    return () => {
      connection.dispose();
      active.current = null;
    };
  }, [pkg]);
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
  >
    {[...manifest.layers].sort((a, b) => a.zIndex - b.zIndex).map(layer => {
      if (!layer.asset || !layer.bounds) return null;
      const [x, y, layerWidth, layerHeight] = layer.bounds;
      const path = layerAsset(layer.asset, layer.variants, layer.defaults?.variant);
      return <g
        key={layer.id}
        data-rig-layer={layer.id}
        visibility={isolatedLayer && isolatedLayer !== layer.id ? 'hidden' : undefined}
        opacity={layer.defaults?.opacity ?? 1}
      >
        <image
          href={petAnimationAssetUrl(entry, path)}
          x={x}
          y={y}
          width={layerWidth}
          height={layerHeight}
          preserveAspectRatio="none"
        />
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
      {guides.fixed.map(({label, point: [x, y]}) => <g key={label} transform={`translate(${x} ${y})`}>
        <line x1="-16" x2="16" />
        <text x="-8" y="-10" textAnchor="end">{label}</text>
      </g>)}
      {guides.moving.map(({label}) => <g key={label} data-moving-guide="">
        <circle r="6" />
        <text x="9" y="18">{label}</text>
      </g>)}
    </g>}
  </svg>;
}
