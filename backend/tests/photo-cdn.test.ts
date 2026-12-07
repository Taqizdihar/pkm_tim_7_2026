import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import sharp from 'sharp';
import { loadEnv } from '../src/config/env.js';
import { bridgeUrl } from '../src/integrations/cdn/client.js';
import { privateMediaFilename, readPrivatePhoto, stagePrivateImage } from '../src/modules/member/media.js';
import { photoCdnFixture } from './photo-cdn-fixture.js';

test('CDN settings are opt-in, complete, and use an HTTPS bridge', () => {
  const env = {DB_HOST:'fixture', DB_PORT:'3306', DB_USER:'fixture', DB_PASSWORD:'', DB_NAME:'fixture', FRONTEND_ORIGIN:'http://localhost:3000'};
  assert.equal(loadEnv(env).CDN_API_KEY, '');
  assert.throws(() => loadEnv({...env, CDN_API_KEY:'fixture'}), /CDN_BASE_URL.*CDN_PROJECT_ID/);
  assert.throws(() => loadEnv({...env, CDN_API_KEY:'fixture', CDN_PROJECT_ID:'fixture', CDN_BASE_URL:'http://example.test'}), /CDN_BASE_URL/);
  const cdn = {...env, CDN_API_KEY:'fixture', CDN_PROJECT_ID:'fixture', CDN_BASE_URL:'https://cdn.example.test/api'};
  assert.equal(bridgeUrl(loadEnv(cdn).CDN_BASE_URL), 'https://cdn.example.test/api/bridge');
});

test('CDN only receives sealed bytes and the backend can read them without a local photo', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'virtual-farm-cdn-'));
  t.after(() => rm(root, {recursive:true,force:true}));
  const fixture = photoCdnFixture();
  fixture.mode.pendingViews = 1;
  const input = await sharp({create:{width:64,height:48,channels:3,background:'#225533'}}).png().toBuffer();
  const asset = await stagePrivateImage(root,input,fixture.cdn);
  assert.equal(fixture.mode.pendingViews,0);
  assert.deepEqual(await readdir(root), []);
  const filename = privateMediaFilename(asset.storagePath)!;
  const id = [...fixture.objects.keys()][0];
  const encrypted = Buffer.from(fixture.objects.get(id)!);
  assert.equal(encrypted.length, asset.bytes + 28);
  await assert.rejects(sharp(encrypted).metadata());
  const data = await readPrivatePhoto(root,filename,asset.originalName,fixture.cdn);
  const image = await sharp(data).metadata();
  assert.equal(image.format,'webp');
  assert.equal(image.width,64);
  await assert.rejects(readPrivatePhoto(root,filename,asset.originalName), {status:503});
  await assert.rejects(readPrivatePhoto(root,`${randomUUID()}.webp`,asset.originalName,fixture.cdn), {status:503});
  fixture.mode.viaMetadata = true;
  assert.deepEqual(await readPrivatePhoto(root,filename,asset.originalName,fixture.cdn), data);
  encrypted[encrypted.length - 1] ^= 1;
  fixture.objects.set(id, encrypted);
  await assert.rejects(readPrivatePhoto(root,filename,asset.originalName,fixture.cdn), {status:503});
  await asset.discard();
  assert.deepEqual(fixture.deletes,[id]);
  assert.equal(fixture.objects.size,0);
});

test('a full CDN rejects the upload and creates no fallback file', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'virtual-farm-cdn-'));
  t.after(() => rm(root, {recursive:true,force:true}));
  const fixture = photoCdnFixture();
  fixture.mode.uploadStatus = 507;
  const image = await sharp({create:{width:32,height:24,channels:3,background:'#225533'}}).png().toBuffer();
  await assert.rejects(stagePrivateImage(root,image,fixture.cdn), {status:503,code:'PHOTO_STORAGE_FULL'});
  assert.deepEqual(await readdir(root), []);
});
