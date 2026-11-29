import type {LayerPose, PetAnimationLayer, Point} from './types.ts';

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
  const a = cos * pose.scaleX;
  const b = sin * pose.scaleX;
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

export function createRig(layers: PetAnimationLayer[]) {
  const indices = new Map(layers.map((layer, index) => [layer.id, index]));
  const parentIndices = layers.map(layer => layer.parent ? indices.get(layer.parent) : undefined);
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
        const pose = poses[index];
        const parentIndex = parentIndices[index];
        const parent = parentIndex === undefined ? undefined : rig[parentIndex];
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
