export type TutorialPlacement = 'auto' | 'top' | 'bottom' | 'left' | 'right' | 'center';
type Side = Exclude<TutorialPlacement, 'auto' | 'center'>;

export interface TutorialRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const width = (rect: TutorialRect) => rect.right - rect.left;
export const height = (rect: TutorialRect) => rect.bottom - rect.top;
const centerX = (rect: TutorialRect) => (rect.left + rect.right) / 2;
const centerY = (rect: TutorialRect) => (rect.top + rect.bottom) / 2;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function intersect(a: TutorialRect, b: TutorialRect): TutorialRect | null {
  const clip = {left: Math.max(a.left, b.left), top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom)};
  return width(clip) > 0 && height(clip) > 0 ? clip : null;
}

export function spotlightRect(target: TutorialRect, viewport: TutorialRect, padding = 8): TutorialRect | null {
  return intersect({
    left: target.left - padding, right: target.right + padding,
    top: target.top - padding, bottom: target.bottom + padding,
  }, viewport);
}

export interface BubblePosition {
  x: number;
  y: number;
  side?: Side;
  pointer?: number;
}

export function placeBubble(
  bounds: TutorialRect,
  target: TutorialRect | null,
  size: {width: number; height: number},
  preference: TutorialPlacement = 'auto',
): BubblePosition {
  const {width: w, height: h} = size;
  const center = {x: centerX(bounds) - w / 2, y: centerY(bounds) - h / 2};
  if (!target || preference === 'center') return center;

  const gap = 16;
  const beside = clamp(centerY(target) - h / 2, bounds.top, bounds.bottom - h);
  const alongside = clamp(centerX(target) - w / 2, bounds.left, bounds.right - w);
  const candidates: Record<Side, BubblePosition> = {
    bottom: {x: alongside, y: target.bottom + gap, side: 'bottom'},
    top: {x: alongside, y: target.top - h - gap, side: 'top'},
    left: {x: target.left - w - gap, y: beside, side: 'left'},
    right: {x: target.right + gap, y: beside, side: 'right'},
  };
  const order: Side[] = width(bounds) < 600 ? ['bottom', 'top', 'right', 'left'] : ['bottom', 'top', 'left', 'right'];
  if (preference !== 'auto') order.unshift(preference);
  for (const position of order) {
    const candidate = candidates[position];
    if (candidate.x < bounds.left || candidate.y < bounds.top ||
      candidate.x + w > bounds.right || candidate.y + h > bounds.bottom) continue;
    const vertical = position === 'top' || position === 'bottom';
    const offset = vertical ? centerX(target) - candidate.x : centerY(target) - candidate.y;
    const edge = vertical ? w : h;
    const pointer = offset >= 20 && offset <= edge - 20 ? offset : undefined;
    return {...candidate, pointer};
  }

  // Put a large bubble where it covers the least of the target.
  const edges = [bounds.top, bounds.bottom - h].flatMap(y => [bounds.left, bounds.right - w, center.x].map(x => ({x, y})));
  const overlap = ({x, y}: BubblePosition) => {
    const covered = intersect({left: x, top: y, right: x + w, bottom: y + h}, target);
    return covered ? width(covered) * height(covered) : 0;
  };
  return edges.sort((a, b) => overlap(a) - overlap(b) || Math.abs(a.x - center.x) - Math.abs(b.x - center.x))[0];
}
