import {transformPoint} from '../animation/rig.ts';
import type {createRig} from '../animation/rig.ts';
import type {PetAnimationPackage, Point} from '../animation/types.ts';

export function resolveExpressionAnchor({entry, manifest}: PetAnimationPackage) {
  const anchor = entry.expressionAnchor;
  if (!anchor) return;
  const [x, y] = anchor.point;
  const indexFor = (id: string) => manifest.layers.findIndex(({id: layer, bounds}) => {
    if (layer !== id || !bounds) return false;
    const [left, top, width, height] = bounds;
    return x >= left && x <= left + width && y >= top && y <= top + height;
  });
  const index = indexFor(anchor.layer);
  const wilted = anchor.wiltedLayer ? indexFor(anchor.wiltedLayer) : index;
  if (index < 0 || wilted < 0 || x < 0 || y < 0 || x > manifest.canvas.width || y > manifest.canvas.height) return;
  return (transforms: ReturnType<ReturnType<typeof createRig>['calculate']>): Point => {
    const layer = transforms[wilted].opacity > transforms[index].opacity ? wilted : index;
    return transformPoint(transforms[layer].matrix, anchor.point);
  };
}

export function positionExpression(svg: SVGSVGElement, bubble: HTMLElement, canvas: {width: number; height: number}) {
  const scene = bubble.parentElement!;
  let point: Point | undefined;
  let scale = 0;
  let left = 0;
  let top = 0;
  let position = '';

  function setPoint(next: Point) {
    point = next;
    if (!scale) return;
    const value = `${(left + next[0] * scale).toFixed(2)}px ${(top + next[1] * scale).toFixed(2)}px`;
    if (value === position) return;
    position = value;
    const [x, y] = value.split(' ');
    bubble.style.setProperty('--expression-x', x);
    bubble.style.setProperty('--expression-y', y);
    bubble.dataset.expressionAnchor = 'rig';
  }

  function measure() {
    const viewport = svg.getBoundingClientRect();
    const frame = scene.getBoundingClientRect();
    // SVG's default xMidYMid meet adds letterboxing when the canvas and viewport differ.
    scale = Math.min(viewport.width / canvas.width, viewport.height / canvas.height);
    left = viewport.left - frame.left + (viewport.width - canvas.width * scale) / 2;
    top = viewport.top - frame.top + (viewport.height - canvas.height * scale) / 2;
    if (point) setPoint(point);
  }

  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : undefined;
  observer?.observe(scene);
  observer?.observe(svg);
  window.addEventListener('resize', measure);
  measure();
  return {
    setPoint,
    dispose() {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      delete bubble.dataset.expressionAnchor;
      bubble.style.removeProperty('--expression-x');
      bubble.style.removeProperty('--expression-y');
    },
  };
}
