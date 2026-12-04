import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import request from 'supertest';
import type { Pool } from 'mysql2/promise';
import { createApp } from '../src/app.js';
import { csrfFor } from '../src/modules/auth/service.js';
import type { CatalogRepository } from '../src/modules/catalog/repository.js';

const catalog = {
  categories: async () => [],
  species: async () => [],
  speciesBySlug: async () => null,
  media: async () => [],
  careActions: async () => [],
  guides: async () => [],
} as CatalogRepository;

test('health and database health report their actual states', async () => {
  const app = createApp({ frontendOrigin: 'http://localhost:3000', checkDatabase: async () => {}, catalog });
  assert.equal((await request(app).get('/api/v1/health')).body.success, true);
  assert.equal((await request(app).get('/api/v1/health/database')).status, 200);
  const failed = createApp({ frontendOrigin: 'http://localhost:3000', checkDatabase: async () => { throw Error('secret'); }, catalog });
  const response = await request(failed).get('/api/v1/health/database');
  assert.equal(response.status, 503);
  assert.doesNotMatch(JSON.stringify(response.body), /secret/);
});

test('catalog routes validate slugs and report missing species', async () => {
  const app = createApp({ frontendOrigin: 'http://localhost:3000', checkDatabase: async () => {}, catalog });
  assert.deepEqual((await request(app).get('/api/v1/categories')).body.data, []);
  assert.equal((await request(app).get('/api/v1/species')).status, 200);
  assert.equal((await request(app).get('/api/v1/species/unknown')).status, 404);
  assert.equal((await request(app).get('/api/v1/species/INVALID!')).status, 400);
  assert.equal((await request(app).get('/api/v1/nope')).status, 404);
});

test('catalog database failures do not disclose internals', async () => {
  const broken = { ...catalog, categories: async () => { throw Error('SQL private detail'); } };
  const app = createApp({ frontendOrigin: 'http://localhost:3000', checkDatabase: async () => {}, catalog: broken });
  const original = console.error;
  console.error = () => {};
  try {
    const response = await request(app).get('/api/v1/categories');
    assert.equal(response.status, 500);
    assert.doesNotMatch(JSON.stringify(response.body), /SQL private detail/);
  } finally {
    console.error = original;
  }
});

test('invalid or oversized JSON receives a safe client error', async () => {
  const app = createApp({ frontendOrigin: 'http://localhost:3000', checkDatabase: async () => {}, catalog });
  const malformed = await request(app).post('/api/v1/auth/login').type('json').send('{"value":').expect(400);
  assert.deepEqual(malformed.body.error, { code: 'INVALID_JSON', message: 'JSON tidak valid.' });
  const oversized = await request(app).post('/api/v1/auth/login').send({ value: 'x'.repeat(205_000) }).expect(413);
  assert.deepEqual(oversized.body.error, { code: 'PAYLOAD_TOO_LARGE', message: 'Ukuran permintaan terlalu besar.' });
});

test('malformed and oversized multipart uploads are rejected before image processing', async () => {
  const frontendOrigin = 'http://localhost:3000';
  const token = 'a'.repeat(64);
  const pool = {
    execute: async (sql: string) => {
      assert.match(sql, /JOIN member_sessions/);
      return [[{ id: '7', must_change_password: 0 }]];
    },
  } as unknown as Pool;
  const client = request(createApp({ frontendOrigin, pool, checkDatabase: async () => {}, catalog }));
  const upload = () => client.post('/api/v1/member/profile/avatar').set('Origin', frontendOrigin)
    .set('Cookie', `dewi_member=${token}`).set('X-CSRF-Token', csrfFor(token));

  const invalid = await upload().attach('unexpected', Buffer.from('fixture'), 'fixture.png').expect(400);
  assert.equal(invalid.body.error.code, 'INVALID_UPLOAD');
  const oversized = await upload().attach('image', Buffer.alloc(5 * 1024 * 1024 + 1), 'fixture.png').expect(413);
  assert.equal(oversized.body.error.code, 'PAYLOAD_TOO_LARGE');
});

test('configured hidden upload directories serve authorized files and missing files safely', async t => {
  const uploadRoot = await mkdtemp(path.join(tmpdir(), '.dewi-media-'));
  const privateRoot = path.join(uploadRoot, 'private');
  const filename = '123e4567-e89b-42d3-a456-426614174000.webp';
  const publicFile = path.join(uploadRoot, filename);
  const privateFile = path.join(privateRoot, filename);
  await mkdir(privateRoot);
  await Promise.all([writeFile(publicFile, 'fixture'), writeFile(privateFile, 'fixture')]);
  t.after(async () => {
    await Promise.all([unlink(publicFile), unlink(privateFile)]);
    await rmdir(privateRoot);
    await rmdir(uploadRoot);
  });
  const pool = {
    execute: async (sql: string) => [sql.includes('JOIN member_sessions') ? [{ id: '7', must_change_password: 0 }] : [{ id: '1' }]],
    query: async () => [[{ id: '1' }]],
  } as unknown as Pool;
  const client = request(createApp({ frontendOrigin: 'http://localhost:3000', pool, uploadRoot, checkDatabase: async () => {}, catalog }));
  await client.get(`/api/v1/media/${filename}`).expect(200);
  await client.get(`/api/v1/member/media/${filename}`).expect(401);
  const authorized = await client.get(`/api/v1/member/media/${filename}`).set('Cookie', `dewi_member=${'a'.repeat(64)}`).expect(200);
  assert.match(authorized.headers['cache-control'], /no-store/);
  await client.get('/api/v1/media/123e4567-e89b-42d3-a456-426614174001.webp').expect(404);
});
