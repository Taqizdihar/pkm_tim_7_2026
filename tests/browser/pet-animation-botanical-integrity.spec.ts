import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {expect, test} from '@playwright/test';
import {AnimationController} from '../../src/features/pets/animation/animationController.ts';
import {validatePetAnimationManifest} from '../../src/features/pets/animation/manifest.ts';
import {createRig} from '../../src/features/pets/animation/rig.ts';
import type {Point, PetAnimationManifest} from '../../src/features/pets/animation/types.ts';

type Matrix = ReturnType<ReturnType<typeof createRig>['calculate']>[number]['matrix'];
type Junction = {
  parentLayer: string; childLayer: string; parentContact: Point; childContact: Point;
  maximumGapPx: number; sampleRadiusPx: number;
};
type LeafSpine = {layer: string; points: Point[]};
const readJson = (path: string) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));

function sampleAnimation(manifest: PetAnimationManifest, layerIds: string[]) {
  const rig = createRig(manifest.layers);
  const index = layerIds.map(id => manifest.layers.findIndex(layer => layer.id === id));
  const root = manifest.layers.findIndex(layer => layer.id === 'soil-root');
  const frames: {clip: string; time: number; matrices: Matrix[]}[] = [];
  const controller = new AnimationController(manifest);
  const anchoredRoot = rig.calculate(controller.pose)[root].matrix;
  function capture(player: AnimationController, clip: string, time: number) {
    const pose = rig.calculate(player.pose);
    assert.deepEqual(pose[root].matrix, anchoredRoot, `Root in ${clip} at ${time} ms`);
    frames.push({clip, time, matrices: index.map(i => pose[i].matrix)});
  }
  for (const [id, clip] of Object.entries(manifest.clips)) {
    const times = new Set([clip.durationMs, ...Object.values(clip.tracks).flatMap(track => track.map(frame => frame.at))]);
    for (let time = 0; time < clip.durationMs; time += 50) times.add(time);
    for (const time of [...times].sort((a, b) => a - b)) {
      controller.seek(id, time);
      capture(controller, id, time);
    }
  }
  for (const [base, duration] of [[manifest.states.normal, 70_250], [manifest.states.needsCare!, 20_250]] as const) {
    const player = new AnimationController(manifest);
    player.setBase(base);
    for (let time = 0; time <= duration; time += 50) {
      capture(player, `${base} sequence`, time);
      player.advance(50, false);
    }
  }
  for (const action of ['water', 'fertilize', 'sunlight']) {
    const player = new AnimationController(manifest);
    const clip = `${action}-recover`;
    player.setBase(manifest.states.needsCare!);
    player.advance(10_150, false);
    player.setBase(manifest.states.normal);
    player.receive({id: clip, clip});
    for (let time = 0; time <= manifest.clips[clip].durationMs + 250; time += 50) {
      capture(player, `${clip} transition`, time);
      player.advance(50, false);
    }
  }
  return frames;
}

for (const [slug, directory] of [['sorgum', 'v1.1'], ['kangkung', 'v1.1'], ['sawi', 'v1']]) {
  test(`${slug} decoded botanical anatomy remains connected throughout all clips and transitions`, async ({page}) => {
    test.setTimeout(90_000);
    const base = `/assets/pets/${slug}/${directory}`;
    const manifest = validatePetAnimationManifest(readJson(`public${base}/manifest.json`));
    const {junctions, leafSpines}: {junctions: Junction[]; leafSpines: LeafSpine[]} = readJson(`scripts/${slug}-${directory}-layers.json`);
    expect(junctions.length).toBeGreaterThanOrEqual(4);
    expect(leafSpines.length).toBeGreaterThanOrEqual(3);
    const anatomy = manifest.layers.filter(layer => layer.asset && layer.bounds && !layer.id.endsWith('-wilted') && layer.parent);
    const overlays = manifest.layers.filter(layer => layer.id.endsWith('-wilted'));
    for (const layer of overlays) {
      expect(layer.parent, layer.id).toBe(layer.id.slice(0, -7));
      const source = anatomy.find(candidate => candidate.id === layer.parent)!;
      expect(layer.bounds, layer.id).toEqual(source.bounds);
      expect(layer.pivot, layer.id).toEqual(source.pivot);
    }
    const texture = [...anatomy, ...overlays].map(layer => ({id: layer.id, parent: layer.parent,
      uri: `${base}/${layer.asset}`, bounds: layer.bounds!, partialTint: slug === 'sorgum' && layer.id === 'stem-base-wilted'}));
    const frames = sampleAnimation(manifest, anatomy.map(layer => layer.id));

    await page.goto(`/assets/generated/${slug}.webp`);
    const results = await page.evaluate(async ({texture, framesJson, junctions, leafSpines, canvasSize, anatomyCount}) => {
      const frames: ReturnType<typeof sampleAnimation> = JSON.parse(framesJson);
      const failures: string[] = [];
      const report = (failure: string) => { if (failures.length < 16) failures.push(failure); };
      const masks = await Promise.all(texture.map(async layer => {
        const image = new Image();
        image.src = layer.uri;
        await image.decode();
        const [left, top, width, height] = layer.bounds;
        if (image.naturalWidth !== width || image.naturalHeight !== height) report(`${layer.id} texture dimensions`);
        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, width, height).data;
        const alpha = Uint8Array.from({length: width * height}, (_, i) => pixels[i * 4 + 3]);
        const solid = (x: number, y: number) => x >= 0 && x < width && y >= 0 && y < height && alpha[y * width + x] >= 64;
        const edge: Point[] = [];
        for (let y = 0; y < height; y++) {
          let x = 0;
          while (x < width && !solid(x, y)) x++;
          if (x === width) continue;
          let end = width - 1;
          while (!solid(end, y)) end--;
          const x0 = left + x, x1 = left + end + 1, y0 = top + y, y1 = y0 + 1;
          edge.push([x0, y0], [x0, y1], [x1, y0], [x1, y1]);
        }
        const hullHalf = (points: Point[]) => {
          const hull: Point[] = [];
          for (const point of points) {
            while (hull.length >= 2) {
              const [a, b] = hull.slice(-2);
              if ((b[0] - a[0]) * (point[1] - a[1]) > (b[1] - a[1]) * (point[0] - a[0])) break;
              hull.pop();
            }
            hull.push(point);
          }
          return hull.slice(0, -1);
        };
        edge.sort(([ax, ay], [bx, by]) => ax - bx || ay - by);
        const outline = [...hullHalf(edge), ...hullHalf(edge.reverse())];
        return {...layer, alpha, solid, left, top, width, height, outline};
      }));
      const byId = new Map(masks.map((mask, index) => [mask.id, {mask, index}]));
      for (const overlay of masks.slice(anatomyCount)) {
        const {alpha} = byId.get(overlay.parent!)!.mask;
        const mismatch = overlay.alpha.reduce((count, value, i) => count + Number(
          overlay.partialTint ? value > alpha[i] : value !== alpha[i]), 0);
        if (mismatch) report(`${overlay.id} misaligns ${mismatch} alpha pixels`);
      }
      for (const {layer, points} of leafSpines) {
        const {solid, left, top, width, height} = byId.get(layer)!.mask;
        const measured = points.map(([x, y]) => [Math.floor(x - left), Math.floor(y - top)] as Point);
        const [[x, y]] = measured;
        const visited = new Uint8Array(width * height);
        const tape = solid(x, y) ? [y * width + x] : [];
        if (tape.length) visited[tape[0]] = 1;
        for (let i = 0; i < tape.length; i++) {
          const at = tape[i];
          const col = at % width, row = Math.floor(at / width);
          for (const [nx, ny] of [[col - 1, row], [col + 1, row], [col, row - 1], [col, row + 1]]) {
            const next = ny * width + nx;
            if (!solid(nx, ny) || visited[next]) continue;
            visited[next] = 1;
            tape.push(next);
          }
        }
        const reachesSpine = ([px, py]: Point) => {
          for (let y = Math.max(0, py - 2); y <= Math.min(height - 1, py + 2); y++) {
            for (let x = Math.max(0, px - 2); x <= Math.min(width - 1, px + 2); x++) {
              if (visited[y * width + x]) return true;
            }
          }
          return false;
        };
        if (!measured.every(reachesSpine)) report(`${layer} splits along measured blade`);
      }
      const world = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f];
      const occupied = (mask: typeof masks[number], [a, b, c, d, e, f]: Matrix, [x, y]: Point) => {
        const hom = a * d - b * c;
        return mask.solid(Math.floor((d * (x - e) - c * (y - f)) / hom - mask.left),
          Math.floor((a * (y - f) - b * (x - e)) / hom - mask.top));
      };
      const measuredJunctions = junctions.map(joint => ({...joint, parent: byId.get(joint.parentLayer)!, child: byId.get(joint.childLayer)!}));
      const limits = [Infinity, Infinity, -Infinity, -Infinity];
      const maxGap = new Map<string, number>();
      const plantMasks = masks.slice(0, anatomyCount);
      for (const {clip, time, matrices} of frames) {
        for (const j of measuredJunctions) {
          const pm = matrices[j.parent.index], cm = matrices[j.child.index];
          const p = world(pm, j.parentContact), c = world(cm, j.childContact);
          const gap = Math.hypot(p[0] - c[0], p[1] - c[1]);
          maxGap.set(j.childLayer, Math.max(maxGap.get(j.childLayer) ?? 0, gap));
          if (gap > j.maximumGapPx) report(`${clip}@${time} ${j.childLayer} gap ${gap.toFixed(2)} px`);
          const middle: Point = [(p[0] + c[0]) / 2, (p[1] + c[1]) / 2];
          let contact = occupied(j.parent.mask, pm, middle) && occupied(j.child.mask, cm, middle);
          for (let dy = -j.sampleRadiusPx; dy <= j.sampleRadiusPx && !contact; dy++) {
            for (let dx = -j.sampleRadiusPx; dx <= j.sampleRadiusPx && !contact; dx++) {
              if (dx * dx + dy * dy > j.sampleRadiusPx ** 2) continue;
              const point: Point = [middle[0] + dx, middle[1] + dy];
              contact = occupied(j.parent.mask, pm, point) && occupied(j.child.mask, cm, point);
            }
          }
          if (!contact) report(`${clip}@${time} ${j.childLayer} has no shared visible alpha`);
        }
        for (const [index, {outline}] of plantMasks.entries()) {
          for (const point of outline) {
            const [x, y] = world(matrices[index], point);
            limits[0] = Math.min(limits[0], x);
            limits[1] = Math.min(limits[1], y);
            limits[2] = Math.max(limits[2], x);
            limits[3] = Math.max(limits[3], y);
          }
        }
      }
      if (limits[0] < 0 || limits[1] < 0 || limits[2] > canvasSize.width || limits[3] > canvasSize.height) {
        report(`Opaque foliage leaves canvas at ${limits.map(edge => edge.toFixed(1)).join(', ')}`);
      }
      return {failures, poses: frames.length, junctions: junctions.length, leaves: leafSpines.length, limits, maxGap: Object.fromEntries(maxGap)};
    }, {texture, framesJson: JSON.stringify(frames), junctions, leafSpines, canvasSize: manifest.canvas, anatomyCount: anatomy.length});
    const review = `.artifacts/pet-animation/${slug}-${directory}`;
    await mkdir(review, {recursive: true});
    await writeFile(`${review}/dynamic-alpha.json`, JSON.stringify(results, null, 2) + '\n');
    expect(results.failures).toEqual([]);
  });
}
