import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {expect, test, type Browser, type Locator, type Page} from '@playwright/test';
import {AnimationController} from '../../src/features/pets/animation/animationController.ts';
import {validatePetAnimationManifest} from '../../src/features/pets/animation/manifest.ts';
import {createRig, transformPoint} from '../../src/features/pets/animation/rig.ts';
import type {Point} from '../../src/features/pets/animation/types.ts';

test.skip(process.env.BOTANICAL_REVIEW !== '1', 'Set BOTANICAL_REVIEW=1 and have ffmpeg on PATH to capture animation review artifacts.');

const plants = {selada: 'Selada', melon: 'Melon', semangka: 'Semangka', cabai: 'Cabai'} as const;
type Plant = keyof typeof plants;
const preview = (slug: Plant) => `/admin/pet-animation-preview?species=${slug}`;
const output = (slug: Plant) => `.artifacts/pet-animation/${slug}-v1`;
const condition = (page: Page) => page.getByLabel('Kondisi visual');
const special = (slug: Plant) => slug === 'selada' ? 'rosette-sway' : slug === 'cabai' ? 'fruit-sway' : 'vine-sway';
const switchToInspection = (page: Page) => page.getByRole('button', {name: 'Inspeksi Animasi', exact: true}).click();
const clipSelector = (page: Page) => page.getByRole('combobox', {name: 'Gerakan', exact: true});
const captureRate = 12;
const steppedReview = process.env.BOTANICAL_REVIEW_VIRTUAL === '1';

async function encodeReviewVideo(path: string, times: number[], read: (start: number, count: number) => Promise<string[]>) {
  const encoder = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-vcodec', 'mjpeg',
    '-framerate', String(captureRate), '-i', 'pipe:0', '-c:v', 'libvpx-vp9', '-deadline', 'realtime',
    '-cpu-used', '8', '-row-mt', '1', '-b:v', '1200k', '-pix_fmt', 'yuv420p', path], {windowsHide: true});
  let errors = '';
  encoder.stderr.on('data', data => {errors += String(data);});
  const finished = once(encoder, 'close');
  void finished.catch(() => {});
  const interval = 1000 / captureRate;
  let at = times[0];
  let framesEncoded = 0;
  try {
    for (let start = 0; start < times.length; start += 32) {
      const images = await read(start, 32);
      for (const [index, image] of images.entries()) {
        const end = times[start + index + 1] ?? times.at(-1)! + interval;
        const frame = Buffer.from(image, 'base64');
        // Repeat the last observed pose through a host stall to preserve real elapsed time.
        while (at < end) {
          if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain');
          at += interval;
          framesEncoded++;
        }
      }
    }
  } finally {
    encoder.stdin.end();
  }
  const [code] = await finished;
  if (code !== 0) throw Error(`ffmpeg failed (${code}): ${errors}`);
  return framesEncoded;
}

async function admin(page: Page, slug: Plant) {
  await page.route('**/api/v1/admin/auth/me', route => route.fulfill({json: {data: {name: 'Admin pengujian', csrfToken: 'fixture'}}}));
  await page.route('**/assets/pets/**', route => route.fulfill({path: `public${new URL(route.request().url()).pathname}`}));
  await page.goto(preview(slug), {waitUntil: 'domcontentloaded'});
  const scene = page.locator(`.admin-animation-canvas-production svg[data-pet-species="${slug}"]`);
  await expect(scene).toHaveAttribute('data-pet-version', '1.0.0', {timeout: 25_000});
  return scene;
}

async function record(browser: Browser, baseURL: string, slug: Plant, name: string,
  capture: (page: Page, scene: Locator) => Promise<void>) {
  const dir = `${output(slug)}/recordings`;
  await mkdir(dir, {recursive: true});
  const context = await browser.newContext({baseURL, viewport: {width: 1100, height: 900}, reducedMotion: 'no-preference'});
  const page = await context.newPage();
  try {
    if (steppedReview) {
      const origin = Date.now();
      await page.clock.install({time: origin});
      await page.clock.pauseAt(origin + 1000);
    }
    const scene = await admin(page, slug);
    await scene.scrollIntoViewIfNeeded();
    await expect(scene).toHaveAttribute('data-pet-motion', 'playing');
    const {manifest} = assets(slug);
    const sources = [...new Set(manifest.layers.flatMap(layer => [layer.asset, ...Object.values(layer.variants ?? {})]
      .filter((asset): asset is string => Boolean(asset))))].map(path => path.startsWith('/') ? path : `/assets/pets/${slug}/v1/${path}`);
    const recorder = await page.evaluateHandle(async ({sources, width, height, selector, rate}) => {
      const canv = document.createElement('canvas');
      canv.width = width;
      canv.height = height;
      const draw = canv.getContext('2d')!;
      const images = new Map(await Promise.all(sources.map(async (source) => {
        const image = new Image();
        image.src = source;
        await image.decode();
        return [source, image] as const;
      })));
      const frames: {at: number; clip: string; image: Promise<Blob>}[] = [];
      let request: number;
      let captureError: string | undefined;
      function paint(now: number) {
        // Read transforms, opacity and selected variants directly from the production SVG.
        request = requestAnimationFrame(paint);
        if (now - (frames.at(-1)?.at ?? 0) < 1000 / rate - 1) return;
        const svg = document.querySelector<SVGSVGElement>(selector);
        if (!svg) return;
        draw.resetTransform();
        draw.globalAlpha = 1;
        draw.fillStyle = getComputedStyle(svg.closest('.admin-animation-canvas')!).backgroundColor;
        draw.fillRect(0, 0, width, height);
        for (const layer of svg.querySelectorAll<SVGGElement>('[data-rig-layer]')) {
          const node = layer.querySelector<SVGImageElement>('image');
          if (!node || layer.getAttribute('display') === 'none') continue;
          const image = images.get(node.getAttribute('href')!);
          if (!image) {
            captureError = `Missing capture texture ${node.getAttribute('href')}`;
            return;
          }
          const matrix = layer.transform.baseVal.getItem(0).matrix;
          draw.setTransform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
          draw.globalAlpha = Number(layer.getAttribute('opacity') ?? 1);
          draw.drawImage(image, node.x.baseVal.value, node.y.baseVal.value, node.width.baseVal.value, node.height.baseVal.value);
        }
        frames.push({at: now, clip: svg.dataset.petClip!, image: new Promise((resolve, reject) => {
          canv.toBlob(blob => blob ? resolve(blob) : reject(Error('Unable to capture animation frame')), 'image/jpeg', .92);
        })});
      }
      request = requestAnimationFrame(paint);
      return {
        finish() {
          cancelAnimationFrame(request);
          if (captureError || frames.length < 20) throw Error(captureError ?? `Only ${frames.length} frames captured`);
          return frames.map(({at, clip}) => ({at, clip}));
        },
        read(start: number, count: number) {
          return Promise.all(frames.slice(start, start + count).map(async ({image}) => {
            const blob = await image;
            return new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result).split(',')[1]);
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
          }));
        },
      };
    }, {sources, ...manifest.canvas, rate: captureRate, selector: `.admin-animation-scene-live svg[data-pet-species="${slug}"]`});
    await capture(page, scene);
    if (steppedReview) await page.clock.runFor(350);
    else await page.waitForTimeout(300);
    const frames = await recorder.evaluate(value => value.finish());
    const framesEncoded = await encodeReviewVideo(`${dir}/${name}.webm`, frames.map(({at}) => at),
      (start, count) => recorder.evaluate((value, [from, size]) => value.read(from, size), [start, count]));
    const timeline = frames.filter(({clip}, index) => frames[index - 1]?.clip !== clip)
      .map(({at, clip}) => ({clip, atMs: Math.round(at - frames[0].at)}));
    await writeFile(`${dir}/${name}.json`, JSON.stringify({framesCaptured: frames.length, framesEncoded, captureRate,
      clock: steppedReview ? 'stepped-renderer' : 'real-time', timeline}, null, 2) + '\n');
    return {clips: timeline.map(({clip}) => clip), durationMs: 1000 * framesEncoded / captureRate};
  } finally {
    await context.close();
  }
}

async function observeSequence(page: Page, scene: Locator, expected: string[]) {
  if (steppedReview) {
    for (const [index, clip] of expected.entries()) {
      if (index > 0) await page.clock.runFor(index === 1 ? 5050 : 5000);
      await expect(scene).toHaveAttribute('data-pet-clip', clip);
    }
    return undefined;
  }
  const result = await scene.evaluate((svg, {segments, limit}) => new Promise<{
    clips: string[]; elapsedMs: number; medianFrameMs: number; p95FrameMs: number; frames: number;
  }>((resolve, reject) => {
    const clips: string[] = [];
    const intervals: number[] = [];
    const started = performance.now();
    let previous: number | undefined;
    function sample(now: number) {
      const clip = svg.getAttribute('data-pet-clip')!;
      if (previous !== undefined) intervals.push(now - previous);
      previous = now;
      if (clip !== clips.at(-1)) clips.push(clip);
      const elapsedMs = now - started;
      if (clips.length >= segments || elapsedMs > limit) {
        intervals.sort((a, b) => a - b);
        if (clips.length < segments) return reject(new Error(`Timed out in ${clips.join(', ')}`));
        return resolve({clips, elapsedMs, frames: intervals.length,
          medianFrameMs: intervals[Math.floor(intervals.length * .5)], p95FrameMs: intervals[Math.floor(intervals.length * .95)]});
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }), {segments: expected.length, limit: expected.length * 5000 + 5000});
  expect(result.clips).toEqual(expected);
  return result;
}

async function care(page: Page, scene: Locator, label: string, clip: string, after: string) {
  await page.getByRole('button', {name: label, exact: true}).click();
  await expect(scene).toHaveAttribute('data-pet-clip', clip);
  if (steppedReview) await page.clock.runFor(4400);
  await expect(scene).toHaveAttribute('data-pet-clip', after, {timeout: 7000});
}

function assets(slug: Plant) {
  const manifest = validatePetAnimationManifest(JSON.parse(readFileSync(`public/assets/pets/${slug}/v1/manifest.json`, 'utf8')));
  const geometry: {leafTips: {layer: string; point: Point}[]; fruits?: {fruitLayer: string; tip: Point}[]} =
    JSON.parse(readFileSync(`scripts/${slug}-v1-layers.json`, 'utf8'));
  return {manifest, geometry};
}

function reviewPoses(slug: Plant) {
  const {manifest, geometry} = assets(slug);
  const controller = new AnimationController(manifest);
  const rig = createRig(manifest.layers);
  const landmarks = [...geometry.leafTips, ...(geometry.fruits ?? []).map(({fruitLayer, tip}) => ({layer: fruitLayer, point: tip}))];
  const tips = landmarks.map(({layer, point}) => ({index: manifest.layers.findIndex(item => item.id === layer), point}));
  const positions = () => {
    const pose = rig.calculate(controller.pose);
    return tips.map(({index, point}) => transformPoint(pose[index].matrix, point));
  };
  const neutral = positions();
  return ['idle', 'wind-gust', 'leaf-flutter', 'sway-wave', special(slug), 'settle', 'needs-care',
    'water-recover', 'fertilize-recover', 'sunlight-recover'].map(clip => {
    const {durationMs, tracks} = manifest.clips[clip];
    const times = new Set(Object.values(tracks).flatMap(track => track.map(frame => frame.at)));
    for (let at = 0; at <= durationMs; at += 25) times.add(at);
    let distance = -1, timeMs = 0;
    for (const at of times) {
      controller.seek(clip, at);
      const motion = Math.max(...positions().map(([x, y], index) => Math.hypot(x - neutral[index][0], y - neutral[index][1])));
      if (motion > distance) {
        distance = motion;
        timeMs = at;
      }
    }
    return {clip, timeMs, distance};
  });
}

async function contactSheet(page: Page, cards: {label: string; data: string}[], columns: number) {
  const result = await page.evaluate(async ({cards, columns}) => {
    const canvas = document.createElement('canvas');
    const [width, height, footer] = [300, 250, 27];
    canvas.width = width * columns;
    canvas.height = (height + footer) * Math.ceil(cards.length / columns);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#e3e8df';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.font = '14px system-ui';
    for (const [index, {label, data}] of cards.entries()) {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const x = index % columns * width, y = Math.floor(index / columns) * (height + footer);
      const scale = Math.min((width - 8) / img.width, (height - 8) / img.height);
      const w = img.width * scale, h = img.height * scale;
      context.drawImage(img, x + (width - w) / 2, y + (height - h) / 2, w, h);
      context.fillStyle = '#22392b';
      context.fillText(label, x + 8, y + height + 16);
    }
    return canvas.toDataURL('image/png').split(',')[1];
  }, {cards, columns});
  return Buffer.from(result, 'base64');
}

for (const slug of Object.keys(plants) as Plant[]) {
  test(`${slug} renderer contrast sheets show the demanding poses and moving contacts`, async ({page}) => {
    test.setTimeout(220_000);
    await mkdir(output(slug), {recursive: true});
    await page.setViewportSize({width: 1100, height: 900});
    await admin(page, slug);
    await switchToInspection(page);
    const visual = page.getByRole('img', {name: `${plants[slug]} saat dianimasikan`});
    await expect(visual).toHaveAttribute('data-pet-version', '1.0.0');
    const controls = clipSelector(page);
    const timeline = page.getByRole('slider', {name: 'Posisi klip'});
    const seek = async (clip: string, timeMs: number) => {
      await controls.selectOption(clip);
      await timeline.evaluate((input: HTMLInputElement, time) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(time));
        input.dispatchEvent(new Event('input', {bubbles: true}));
      }, timeMs);
      await expect(timeline).toHaveValue(String(timeMs));
      await expect(visual).toHaveAttribute('data-pet-clip', clip);
    };
    const poses = reviewPoses(slug);
    const cards = [];
    for (const {clip, timeMs} of poses) {
      await seek(clip, timeMs);
      for (const [label, bg] of [['habitat', ''], ['putih', '#ffffff'], ['gelap', '#252825'], ['magenta', '#ed34bc']]) {
        await visual.evaluate((svg, color) => {(svg as SVGSVGElement).style.backgroundColor = color;}, bg);
        const image = await visual.screenshot();
        cards.push({label: `${clip} · ${timeMs} ms · ${label}`, data: image.toString('base64')});
      }
    }
    await writeFile(`${output(slug)}/worst-poses.png`, await contactSheet(page, cards, 4));
    await writeFile(`${output(slug)}/worst-poses.json`, JSON.stringify(poses, null, 2) + '\n');
    await visual.evaluate(svg => {(svg as SVGSVGElement).style.backgroundColor = '';});

    const compare: {label: string; data: string}[] = [];
    for (const [label, name] of [['Ilustrasi sumber', `Ilustrasi asli ${plants[slug]}`], ['Pose netral', `${plants[slug]} dalam pose netral`]]) {
      compare.push({label, data: (await page.getByRole('img', {name, exact: true}).screenshot()).toString('base64')});
    }
    await writeFile(`${output(slug)}/renderer-source-versus-neutral.png`, await contactSheet(page, compare, 2));
    const states: typeof compare = [];
    for (const [label, clip] of [['Normal', 'idle'], ['Layu', 'needs-care']]) {
      await seek(clip, 900);
      states.push({label, data: (await visual.screenshot()).toString('base64')});
    }
    await writeFile(`${output(slug)}/renderer-normal-versus-wilted.png`, await contactSheet(page, states, 2));

    await seek(special(slug), poses.find(pose => pose.clip === special(slug))!.timeMs);
    for (const [label, name] of [
      ['Tampilkan titik kontak', 'anatomy'], ['Tampilkan lintasan gerak', 'trajectories'], ['Tampilkan titik putar', 'pivots'],
    ]) {
      const guide = page.getByLabel(label);
      await guide.check();
      if (name === 'anatomy' && slug !== 'cabai') {
        await page.getByRole('combobox', {name: 'Titik kontak berlabel'}).selectOption(slug === 'selada' ? 'Pangkal rumpun' : 'Pijakan buah');
      }
      await visual.screenshot({path: `${output(slug)}/renderer-${name}.png`});
      await guide.uncheck();
    }
    const contactsGuide = page.getByLabel('Tampilkan titik kontak');
    await contactsGuide.check();
    await seek('wind-gust', poses.find(pose => pose.clip === 'wind-gust')!.timeMs);
    await visual.screenshot({path: `${output(slug)}/wind-gust-guides.png`});
    if (slug === 'cabai') {
      const selector = page.getByRole('combobox', {name: 'Buah yang diperiksa'});
      const arcs = page.getByLabel('Tampilkan lintasan gerak');
      await arcs.check();
      await seek('fruit-sway', poses.find(pose => pose.clip === 'fruit-sway')!.timeMs);
      const fruitCards: typeof compare = [];
      for (const label of await selector.locator('option').allTextContents()) {
        await selector.selectOption({label});
        fruitCards.push({label, data: (await visual.screenshot()).toString('base64')});
      }
      await writeFile(`${output(slug)}/renderer-fruit-contacts-and-trajectories.png`, await contactSheet(page, fruitCards, 3));
      await arcs.uncheck();
    }
    await contactsGuide.uncheck();
    const contacts: typeof compare = [];
    for (const [clip, timeMs] of [['water-recover', 1760], ['water-wilted', 1760], ['fertilize-recover', 1675]] as const) {
      await seek(clip, timeMs);
      contacts.push({label: `${clip} · ${timeMs} ms`, data: (await visual.screenshot()).toString('base64')});
    }
    await writeFile(`${output(slug)}/renderer-care-contacts.png`, await contactSheet(page, contacts, 3));
  });

  test(`${slug} records the complete normal sequence and desktop frame timing`, async ({browser, baseURL}) => {
    test.setTimeout(240_000);
    const normal = ['breeze-left', 'breeze-right', 'wind-gust', 'leaf-flutter', 'sway-wave', special(slug), 'settle'];
    const expected = [...normal.flatMap(clip => ['idle', clip]), 'idle'];
    const recording = await record(browser, baseURL!, slug, 'normal-sequence', async (page, scene) => {
      await condition(page).selectOption('resting');
      await condition(page).selectOption('normal');
      await expect(scene).toHaveAttribute('data-pet-clip', 'idle');
      const metrics = await observeSequence(page, scene, expected);
      if (metrics) await writeFile(`${output(slug)}/frame-timing-normal.json`, JSON.stringify(metrics, null, 2) + '\n');
    });
    expect(recording.clips.slice(-expected.length)).toEqual(expected);
    expect(recording.durationMs).toBeGreaterThanOrEqual(70_000);
  });

  test(`${slug} records the complete wilted sequence and desktop frame timing`, async ({browser, baseURL}) => {
    test.setTimeout(160_000);
    const expected = ['needs-care', 'wilted-breeze', 'needs-care', 'wilted-leaf-sway', 'needs-care'];
    const recording = await record(browser, baseURL!, slug, 'wilted-sequence', async (page, scene) => {
      await condition(page).selectOption('wilted');
      await expect(scene).toHaveAttribute('data-pet-clip', 'needs-care');
      const metrics = await observeSequence(page, scene, expected);
      if (metrics) await writeFile(`${output(slug)}/frame-timing-wilted.json`, JSON.stringify(metrics, null, 2) + '\n');
    });
    expect(recording.clips.slice(-expected.length)).toEqual(expected);
    expect(recording.durationMs).toBeGreaterThanOrEqual(20_000);
  });

  for (const recovery of [true, false]) {
    test(`${slug} records watering ${recovery ? 'with' : 'without'} recovery`, async ({browser, baseURL}) => {
      test.setTimeout(160_000);
      const clip = recovery ? 'water-recover' : 'water-wilted';
      const recording = await record(browser, baseURL!, slug, recovery ? 'water-recovery' : 'water-remains-wilted', async (page, scene) => {
        await condition(page).selectOption('wilted');
        await page.getByLabel('Pulih setelah tindakan').setChecked(recovery);
        await expect(scene).toHaveAttribute('data-pet-clip', 'needs-care');
        await care(page, scene, 'Siram', clip, recovery ? 'idle' : 'needs-care');
      });
      expect(recording.clips).toContain(clip);
    });
  }

  test(`${slug} records fertilizer and light-check recovery`, async ({browser, baseURL}) => {
    test.setTimeout(160_000);
    const recording = await record(browser, baseURL!, slug, 'fertilize-and-light-check', async (page, scene) => {
      for (const [action, clip] of [['Beri pupuk', 'fertilize-recover'], ['Cek cahaya', 'sunlight-recover']]) {
        await condition(page).selectOption('wilted');
        await expect(scene).toHaveAttribute('data-pet-clip', 'needs-care');
        await care(page, scene, action, clip, 'idle');
      }
    });
    expect(recording.clips).toEqual(expect.arrayContaining(['fertilize-recover', 'sunlight-recover']));
  });
}

for (const slug of ['melon', 'semangka', 'cabai'] as const) test(`${slug} records the complete ${special(slug)} clip on its own`, async ({browser, baseURL}) => {
  test.setTimeout(160_000);
  const clip = special(slug);
  const recording = await record(browser, baseURL!, slug, clip, async (page) => {
    await switchToInspection(page);
    const visual = page.getByRole('img', {name: `${plants[slug]} saat dianimasikan`});
    await visual.scrollIntoViewIfNeeded();
    await clipSelector(page).selectOption(clip);
    await page.getByRole('button', {name: 'Putar ulang', exact: true}).click();
    await expect(visual).toHaveAttribute('data-pet-motion', 'playing');
    await observeSequence(page, visual, [clip, 'idle']);
  });
  expect(recording.clips.slice(-2)).toEqual([clip, 'idle']);
  expect(recording.durationMs).toBeGreaterThanOrEqual(5000);
});
