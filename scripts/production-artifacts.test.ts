import assert from 'node:assert/strict';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join, posix} from 'node:path';
import {test} from 'node:test';
import {animationPreviewProfiles} from '../src/admin/petAnimationPreviewProfiles.ts';
import {cultivationTutorials} from '../backend/src/content/cultivation.ts';
import {getPetAnimationPackage} from '../src/features/pets/animation/registry.ts';
import {validatePetAnimationManifest} from '../src/features/pets/animation/manifest.ts';

function asset(path: string) {
  assert.deepEqual(readFileSync(`dist${path}`), readFileSync(`public${path}`), path);
}

function animation(path: string) {
  asset(path);
  const manifest = validatePetAnimationManifest(JSON.parse(readFileSync(`dist${path}`, 'utf8')));
  for (const file of [manifest.sourceImage, manifest.staticFallback, ...manifest.layers.flatMap(layer =>
    [layer.asset, ...Object.values(layer.variants ?? {})])]) {
    if (file) asset(file.startsWith('/') ? file : posix.join(posix.dirname(path), file));
  }
}

test('production preserves 11 active Pet packages and historical CMS previews byte for byte', () => {
  assert.equal(animationPreviewProfiles.length, 11);
  for (const {species, versions} of animationPreviewProfiles) {
    assert.equal(getPetAnimationPackage(species), versions[0].entry, species.slug);
    for (const {entry} of versions) {
      animation(entry.manifestUrl);
      for (const path of entry.sourceImages) asset(path);
      if (entry.wiltedFallback) asset(entry.wiltedFallback);
    }
  }
});

test('production preserves all 42 lessons, fallback media and installable shell', () => {
  const steps = cultivationTutorials.flatMap(item => item.steps);
  assert.equal(steps.length, 42);
  for (const {clip} of steps) animation(`/assets/cultivation-tutorials/v1/${clip}.json`);
  for (const file of ['/manifest.webmanifest', '/offline.html', '/assets/generated/avatar-penyuluh.png', '/assets/generated/garden.webp',
    '/assets/generated/farm-landing-portrait.webp', '/assets/generated/farm-landing-wide.webp']) asset(file);
  assert(existsSync('dist/service-worker.js'));
  assert(!existsSync('dist/assets/generated/garden.png'));
  assert(!existsSync('dist/assets/generated/prompts.json'));
  assert(!existsSync('dist/assets/aistudio') || readdirSync('dist/assets/aistudio').length === 0);
});

test('production knowledge artifact contains each of the 30 registered TXT files and its manifest', () => {
  const source = 'backend/knowledge';
  const output = 'backend/dist/knowledge';
  assert.deepEqual(readFileSync(join(output,'manifest.json')), readFileSync(join(source,'manifest.json')));
  const dir = 'documents/v1';
  const files = readdirSync(join(output,dir)).filter(file => file.endsWith('.txt'));
  assert.equal(files.length, 30);
  for (const file of files) assert.deepEqual(readFileSync(join(output,dir,file)), readFileSync(join(source,dir,file)), file);
  assert(!readdirSync('dist', {recursive:true}).some(file => /KB-.*\.txt$/i.test(String(file))));
});
