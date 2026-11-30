import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {expect, test} from '@playwright/test';
import type {HangingFruitDiagnostic} from '../../src/admin/botanicalAnimationGuides.ts';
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
type FruitSupport = {layer: string; groundContact: Point};
const readJson = (path: string) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));

function sampleAnimation(manifest: PetAnimationManifest, layerIds: string[], stationaryIds: string[]) {
  const rig = createRig(manifest.layers);
  const index = layerIds.map(id => manifest.layers.findIndex(layer => layer.id === id));
  const stationary = stationaryIds.map(id => manifest.layers.findIndex(layer => layer.id === id));
  assert.ok(stationary.every(i => i >= 0), stationaryIds.join(', '));
  const frames: {clip: string; time: number; matrices: Matrix[]}[] = [];
  const controller = new AnimationController(manifest);
  const neutral = rig.calculate(controller.pose);
  function capture(player: AnimationController, clip: string, time: number) {
    const pose = rig.calculate(player.pose);
    for (const i of stationary) {
      assert.deepEqual(pose[i], neutral[i], `${manifest.layers[i].id} in ${clip} at ${time} ms`);
    }
    frames.push({clip, time, matrices: index.map(i => pose[i].matrix)});
  }
  for (const [id, clip] of Object.entries(manifest.clips)) {
    const times = new Set([clip.durationMs, ...Object.values(clip.tracks).flatMap(track => track.map(frame => frame.at))]);
    for (const {cycles, phase} of Object.values(clip.waves ?? {})) {
      const phaseInTurns = phase / 360;
      for (let turn = Math.ceil(2 * (phaseInTurns - .25)); turn <= 2 * (cycles + phaseInTurns - .25); turn++) {
        times.add(clip.durationMs * ((turn / 2 + .25 - phaseInTurns) / cycles));
      }
    }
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
    for (const [suffix, before, after, ambientTime] of [
      ['', manifest.states.normal, manifest.states.normal, 27_350],
      ['-wilted', manifest.states.needsCare!, manifest.states.needsCare!, 8150],
      ['-recover', manifest.states.needsCare!, manifest.states.normal, 8150],
    ] as const) {
      const player = new AnimationController(manifest);
      const clip = `${action}${suffix}`;
      player.setBase(before);
      player.advance(ambientTime, false);
      assert.equal(player.kind, 'ambient');
      player.setBase(after);
      player.receive({id: clip, clip});
      for (let time = 0; time <= manifest.clips[clip].durationMs + 250; time += 50) {
        capture(player, `${clip} transition`, time);
        player.advance(50, false);
      }
    }
  }
  return frames;
}

for (const [slug, directory] of [
  ['sorgum', 'v1.1'], ['kangkung', 'v1.1'], ['sawi', 'v1'], ['selada', 'v1'], ['melon', 'v1'],
  ['semangka', 'v1'], ['cabai', 'v1'],
]) {
  test(`${slug} decoded botanical anatomy remains connected throughout all clips and transitions`, async ({page}) => {
    test.setTimeout(90_000);
    const base = `/assets/pets/${slug}/${directory}`;
    const manifest = validatePetAnimationManifest(readJson(`public${base}/manifest.json`));
    const {junctions, leafSpines, fruit, fruits = [], peduncle, basalCrown, soilTarget, stationaryLayers = []}: {
      junctions: Junction[]; leafSpines: LeafSpine[]; fruit?: FruitSupport;
      fruits?: HangingFruitDiagnostic[]; stationaryLayers?: string[];
      peduncle?: {layer: string; vineLayer: string}; basalCrown?: {layer: string}; soilTarget: Point;
    } = readJson(`scripts/${slug}-${directory}-layers.json`);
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
    const stationary = ['soil-root'];
    if (slug === 'selada') stationary.push(basalCrown!.layer);
    if (slug === 'melon' || slug === 'semangka') {
      expect(fruit).toBeDefined();
      expect(peduncle).toBeDefined();
    }
    if (fruit && peduncle) {
      expect(overlays.some(layer => layer.parent === fruit!.layer || layer.parent === 'stationary-environment')).toBe(false);
      const fruitSupportJunctions = junctions.filter(joint => joint.childLayer === peduncle!.layer || joint.parentLayer === peduncle!.layer);
      const neighbors = fruitSupportJunctions.map(joint => joint.childLayer === peduncle!.layer ? joint.parentLayer : joint.childLayer);
      expect(neighbors.sort()).toEqual([fruit!.layer, peduncle!.vineLayer].sort());
      stationary.push(fruit!.layer, peduncle!.layer, peduncle!.vineLayer);
      for (const id of stationary) expect(anatomy.find(layer => layer.id === id)?.deform).toBeUndefined();
      expect(Object.keys(anatomy.find(layer => layer.id === fruit!.layer)!.variants ?? {})).toHaveLength(0);
      if (manifest.layers.some(layer => layer.id === 'stationary-environment')) stationary.push('stationary-environment');
    }
    if (slug === 'cabai') {
      expect(fruits).toHaveLength(6);
      expect(new Set(fruits.map(item => item.fruitLayer)).size).toBe(6);
      for (const item of fruits) {
        const fruitLayer = anatomy.find(layer => layer.id === item.fruitLayer);
        expect(fruitLayer?.parent).toBe(item.stalkLayer ?? item.supportLayer);
        expect(fruitLayer?.deform).toBeUndefined();
        expect(fruitLayer?.variants).toBeUndefined();
        expect(overlays.some(layer => layer.parent === item.fruitLayer)).toBe(false);
      }
    }
    const frames = sampleAnimation(manifest, anatomy.map(layer => layer.id), [...new Set([...stationary, ...stationaryLayers])]);
    const props = readJson('scripts/plant-care-props.json');
    const careTargets = ['water-stream', 'fertilizer-particles'].map(id => {
      const [x, y] = props[id].targetOffset;
      return {id, point: [soilTarget[0] + x, soilTarget[1] + y] as Point};
    });
    const completeBlades = slug === 'selada' ? ['leaf-left-outer', 'leaf-right-outer'] : [];
    for (const id of completeBlades) expect(leafSpines.some(spine => spine.layer === id)).toBe(true);

    await page.goto(`/assets/generated/${slug}.webp`);
    const results = await page.evaluate(async ({
      texture, framesJson, junctions, leafSpines, completeBlades, fruit, fruits, careTargets, canvasSize, anatomyCount,
    }) => {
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
        const {alpha, solid, left, top, width, height} = byId.get(layer)!.mask;
        const complete = completeBlades.includes(layer);
        const neighbors = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        if (complete) neighbors.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        const measured = points.map(([x, y]) => [Math.floor(x - left), Math.floor(y - top)] as Point);
        const [[x, y]] = measured;
        const visited = new Uint8Array(width * height);
        const tape = solid(x, y) ? [y * width + x] : [];
        if (tape.length) visited[tape[0]] = 1;
        for (let i = 0; i < tape.length; i++) {
          const at = tape[i];
          const col = at % width, row = Math.floor(at / width);
          for (const [dx, dy] of neighbors) {
            const nx = col + dx, ny = row + dy;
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
        if (complete) {
          const detached = alpha.reduce((count, value, i) => count + Number(value >= 64 && !visited[i]), 0);
          if (detached) report(`${layer} leaves ${detached} disconnected alpha pixels`);
        }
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
      const fruitMask = fruit && byId.get(fruit.layer)!;
      const soilMask = byId.get('soil-root')!;
      const bearing = ([a, b]: Matrix) => Math.atan2(b, a) * 180 / Math.PI;
      const linearSize = ([a, b, c, d]: Matrix) => [Math.hypot(a, b), Math.hypot(c, d), a * d - b * c];
      const hanging = fruits.map(item => {
        const support = byId.get(item.supportLayer)!;
        const body = byId.get(item.fruitLayer)!;
        const stalk = item.stalkLayer ? byId.get(item.stalkLayer)! : body;
        const start = (item.stalkLayer ? item.stalkContact : item.supportContact) as Point;
        const end = (item.stalkLayer ? item.stalkFruitContact : item.fruitAttachment) as Point;
        return {item, support, body, stalk, start, end, idle: 0, gust: 0, swing: 0, settle: 0,
          maximumGap: 0, maximumOrientation: 0, localTipTravel: 0, peakMs: 0, supportPeakMs: 0, supportPeak: 0};
      });
      const hasNearbyAlpha = (layer: typeof masks[number], matrix: Matrix, [x, y]: Point) =>
        [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0], [0, -2], [0, 2]]
          .some(([dx, dy]) => occupied(layer, matrix, [x + dx, y + dy]));
      const bottomContact: Point[] = [];
      if (fruit && fruitMask) {
        const {left, top, width, height, solid} = fruitMask.mask;
        // Sample actual lower rind pixels in the measured ground-bearing region.
        const [cx, cy] = fruit.groundContact;
        for (let x = Math.max(left, Math.floor(cx) - 4); x <= Math.min(left + width - 1, Math.ceil(cx) + 4); x++) {
          for (let y = top + height - 1; y >= top; y--) {
            if (!solid(x - left, y - top)) continue;
            if (Math.abs(y + 1 - cy) <= 4) bottomContact.push([x + .5, y + .5]);
            break;
          }
        }
        if (!bottomContact.length) report('Measured fruit support misses the lower rind contour');
        const sample = frames[0].matrices;
        for (const {id, point} of careTargets) {
          const target = world(sample[soilMask.index], point);
          if (!occupied(soilMask.mask, sample[soilMask.index], target)) report(`${id} target misses decoded root-zone soil`);
          if (occupied(fruitMask.mask, sample[fruitMask.index], target)) report(`${id} target is inside the fruit contour`);
        }
      }
      for (const {clip, time, matrices} of frames) {
        for (const entry of hanging) {
          const {item, support, body, stalk, start, end} = entry;
          const branch = matrices[support.index], stem = matrices[stalk.index], chili = matrices[body.index];
          const branchPoint = world(branch, item.supportContact as Point);
          const stemStart = world(stem, start);
          const stemEnd = world(stem, end);
          const calyx = world(chili, item.fruitAttachment as Point);
          const gap = Math.max(Math.hypot(branchPoint[0] - stemStart[0], branchPoint[1] - stemStart[1]),
            Math.hypot(stemEnd[0] - calyx[0], stemEnd[1] - calyx[1]));
          entry.maximumGap = Math.max(entry.maximumGap, gap);
          if (gap > .5 || !hasNearbyAlpha(support.mask, branch, branchPoint) ||
            !hasNearbyAlpha(stalk.mask, stem, stemStart) || !hasNearbyAlpha(stalk.mask, stem, stemEnd) ||
            !hasNearbyAlpha(body.mask, chili, calyx)) report(`${clip}@${time} ${item.id} has a detached stalk or calyx`);
          const neutral = frames[0].matrices[body.index];
          if (linearSize(chili).some((value, index) => Math.abs(value - linearSize(neutral)[index]) > .001)) {
            report(`${clip}@${time} ${item.id} scales, stretches, or flips`);
          }
          const rotation = Math.abs(bearing(chili) - bearing(branch));
          const orientation = Math.abs(bearing(chili));
          entry.maximumOrientation = Math.max(entry.maximumOrientation, orientation);
          if (rotation > 12 || orientation > 30) report(`${clip}@${time} ${item.id} exceeds its hanging arc`);
          if (clip === 'idle') entry.idle = Math.max(entry.idle, rotation);
          if (clip === 'wind-gust') entry.gust = Math.max(entry.gust, rotation);
          if (clip === 'settle') entry.settle = Math.max(entry.settle, rotation);
          if (clip === 'fruit-sway') {
            const tip = world(chili, item.tip as Point);
            const withoutSwing = world(branch, item.tip as Point);
            entry.localTipTravel = Math.max(entry.localTipTravel, Math.hypot(tip[0] - withoutSwing[0], tip[1] - withoutSwing[1]));
            if (rotation > entry.swing) {
              entry.swing = rotation;
              entry.peakMs = time;
            }
            const branchAngle = Math.abs(bearing(branch));
            if (time <= 2600 && branchAngle > entry.supportPeak) {
              entry.supportPeak = branchAngle;
              entry.supportPeakMs = time;
            }
          }
        }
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
        if (fruitMask && !bottomContact.some(point => {
          const [x, y] = world(matrices[fruitMask.index], point);
          const soil = matrices[soilMask.index];
          return occupied(soilMask.mask, soil, [x, y]) || occupied(soilMask.mask, soil, [x, y + 1]);
        })) report(`${clip}@${time} lower rind is separated from soil by transparent pixels`);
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
      const swings = hanging.map(({item, support, body, stalk, start, end, ...metrics}) => ({id: item.id, ...metrics}));
      if (swings.length) {
        if (swings.filter(({swing, idle, settle, localTipTravel}) => swing > 2 && swing > idle && swing > settle &&
          localTipTravel > 2).length < 3) report('Fewer than three fruits show readable secondary action');
        if (new Set(swings.map(({peakMs}) => peakMs)).size < 3) report('Fruit peak timings are synchronized');
        if (!swings.some(({peakMs, supportPeakMs}) => peakMs > supportPeakMs)) report('Fruit swing never follows the supporting branch peak');
      }
      return {failures, poses: frames.length, junctions: junctions.length, leaves: leafSpines.length, limits, swings,
        maxGap: Object.fromEntries(maxGap), fruitSupportSamples: bottomContact.length};
    }, {texture, framesJson: JSON.stringify(frames), junctions, leafSpines, completeBlades, fruit, fruits, careTargets,
      canvasSize: manifest.canvas, anatomyCount: anatomy.length});
    const review = `.artifacts/pet-animation/${slug}-${directory}`;
    await mkdir(review, {recursive: true});
    await writeFile(`${review}/dynamic-alpha.json`, JSON.stringify(results, null, 2) + '\n');
    expect(results.failures).toEqual([]);
  });
}
