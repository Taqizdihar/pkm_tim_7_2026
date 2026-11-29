import {useLayoutEffect, useRef} from 'react';
import {AnimationController, getPersistentClip} from './animationController.ts';
import {petAnimationAssetUrl} from './registry.ts';
import {createRig, transformPoint} from './rig.ts';
import type {PetAnimationEvent, PetAnimationPackage, PetAnimationLayer} from './types.ts';
import './layered-pet.css';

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
  isolatedLayer?: string | null;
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
  const rig = createRig(manifest.layers);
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

  function draw(controller: AnimationController, debug: boolean, isolatedLayer?: string | null) {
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
      const sounds = controller.advance(Math.min(now - (previous ?? now), 100) * speed, Boolean(props.sound));
      for (const id of sounds) {
        const cancel = props.onCue?.(id);
        if (cancel) cancellations.add(cancel);
      }
      previous = now;
      painter.draw(controller, Boolean(props.debug), props.isolatedLayer);
      if (svg.dataset.petClip !== controller.clipId) svg.dataset.petClip = controller.clipId;
      if (controller.ticking) frame = requestAnimationFrame(tick);
      else svg.dataset.petMotion = 'paused';
    } catch {
      fail();
    }
  }

  function sync(next = props) {
    if (failed) return;
    const wasAudible = props.sound;
    props = next;
    const neutral = props.neutral || props.reducedMotion || media?.matches;
    const enabled = !neutral && !props.paused && visible && document.visibilityState !== 'hidden';
    if (neutral) {
      controller.reset();
      if (props.event) lastEventId = props.event.id;
    } else {
      controller.setBase(getPersistentClip(props.pkg.manifest, props.state));
      if (props.event && props.event.id !== lastEventId) {
        lastEventId = props.event.id;
        if (controller.receive(props.event)) silence();
      }
    }
    painter.draw(controller, Boolean(props.debug), props.isolatedLayer);
    svg.dataset.petClip = controller.clipId;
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
  const {pkg, label, debug, isolatedLayer} = props;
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
  </svg>;
}
