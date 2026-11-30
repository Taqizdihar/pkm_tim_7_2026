import type {LayerPose, PetAnimationLayer, PetAnimationManifest, Point} from './types.ts';

// SVG affine transforms use the same original-image pixels as the layer geometry.
type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];
interface RigLayer {
  matrix: Matrix;
  opacity: number;
}

function localMatrix(pose: LayerPose, [x, y]: Point): Matrix {
  const angle = pose.rotation * Math.PI / 180;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const scaleX = pose.flipX ? -pose.scaleX : pose.scaleX;
  const a = cos * scaleX;
  const b = sin * scaleX;
  const c = -sin * pose.scaleY;
  const d = cos * pose.scaleY;
  return [a, b, c, d, x + pose.x - a * x - c * y, y + pose.y - b * x - d * y];
}

function multiply([a, b, c, d, e, f]: Matrix, [x, y, u, v, s, t]: Matrix): Matrix {
  return [
    a * x + c * y, b * x + d * y, a * u + c * v, b * u + d * v,
    a * s + c * t + e, b * s + d * t + f,
  ];
}

export function transformPoint([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point {
  return [a * x + c * y + e, b * x + d * y + f];
}

function heading(from: Point, to: Point) {
  return Math.atan2(to[1] - from[1], to[0] - from[0]);
}

function segmentMatrix(from: Point, to: Point, angle: number, scale: number): Matrix {
  const a = Math.cos(angle) * scale;
  const b = Math.sin(angle) * scale;
  return [a, b, -b, a, to[0] - a * from[0] + b * from[1], to[1] - b * from[0] - a * from[1]];
}

export function createRig(layers: PetAnimationLayer[], plantedFeet: PetAnimationManifest['plantedFeet'] = []) {
  const indices = new Map(layers.map((layer, index) => [layer.id, index]));
  const parentIndices = layers.map(layer => layer.parent ? indices.get(layer.parent) : undefined);
  const legs = new Map(plantedFeet.map(leg => {
    const thigh = indices.get(leg.thigh)!;
    const shank = indices.get(leg.shank)!;
    const foot = indices.get(leg.foot)!;
    const hip = layers[thigh].pivot;
    const hock = layers[shank].pivot;
    const ankle = layers[foot].pivot;
    const upperLength = Math.hypot(hock[0] - hip[0], hock[1] - hip[1]);
    const lowerLength = Math.hypot(ankle[0] - hock[0], ankle[1] - hock[1]);
    const cross = (ankle[0] - hip[0]) * (hock[1] - hip[1]) - (ankle[1] - hip[1]) * (hock[0] - hip[0]);
    return [thigh, {shank, foot, hip, hock, ankle, upperLength, lowerLength,
      upperAngle: heading(hip, hock), lowerAngle: heading(hock, ankle), bend: cross < 0 ? -1 : 1}] as const;
  }));
  const solved = new Set([...legs.values()].flatMap(leg => [leg.shank, leg.foot]));
  const visited = new Set<number>();
  const ordered: number[] = [];
  function add(index: number) {
    if (visited.has(index)) return;
    visited.add(index);
    const parent = parentIndices[index];
    if (parent !== undefined) add(parent);
    ordered.push(index);
  }
  layers.forEach((_, index) => add(index));

  return {
    parentIndices,
    calculate(poses: LayerPose[]) {
      const rig: RigLayer[] = [];
      for (const index of ordered) {
        if (solved.has(index)) continue;
        const pose = poses[index];
        const parentIndex = parentIndices[index];
        const parent = parentIndex === undefined ? undefined : rig[parentIndex];
        const leg = legs.get(index);
        if (leg) {
          const {hip, hock, ankle, shank, foot, upperLength, lowerLength, upperAngle, lowerAngle, bend} = leg;
          const hipTarget = parent ? transformPoint(parent.matrix, hip) : hip;
          const footPose = poses[foot];
          const ankleTarget: Point = [ankle[0] + footPose.x, ankle[1] + footPose.y];
          const axis = heading(hipTarget, ankleTarget);
          const distance = Math.hypot(ankleTarget[0] - hipTarget[0], ankleTarget[1] - hipTarget[1]);
          const minimum = Math.abs(upperLength - lowerLength) + 0.1;
          const maximum = upperLength + lowerLength - 0.1;
          // Keep the ankle world-locked when a pose moves the hip just past the normal reach.
          const scale = distance < minimum ? Math.max(0.01, distance / minimum) : Math.max(1, distance / maximum);
          const upper = upperLength * scale;
          const lower = lowerLength * scale;
          const bendAngle = distance > 0
            ? Math.acos(Math.min(1, Math.max(-1, (upper ** 2 + distance ** 2 - lower ** 2) / (2 * upper * distance))))
            : Math.PI / 2;
          const hockAngle = axis + bend * bendAngle;
          const hockTarget: Point = [hipTarget[0] + upper * Math.cos(hockAngle), hipTarget[1] + upper * Math.sin(hockAngle)];
          const thighOpacity = pose.opacity * (parent?.opacity ?? 1);
          const shankOpacity = thighOpacity * poses[shank].opacity;
          rig[index] = {matrix: segmentMatrix(hip, hipTarget, hockAngle - upperAngle, scale), opacity: thighOpacity};
          rig[shank] = {
            matrix: segmentMatrix(hock, hockTarget, heading(hockTarget, ankleTarget) - lowerAngle, scale),
            opacity: shankOpacity,
          };
          rig[foot] = {matrix: localMatrix(footPose, ankle), opacity: footPose.opacity * shankOpacity};
          continue;
        }
        const local = localMatrix(pose, layers[index].pivot);
        rig[index] = {
          matrix: parent ? multiply(parent.matrix, local) : local,
          opacity: pose.opacity * (parent?.opacity ?? 1),
        };
      }
      return rig;
    },
  };
}
