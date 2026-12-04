import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'mysql2/promise';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import type { CatalogRepository } from '../src/modules/catalog/repository.js';

const frontendOrigin = 'https://dewisri.example.test';
const env = {
  DB_HOST: 'fixture', DB_PORT: '3306', DB_USER: 'fixture', DB_PASSWORD: '', DB_NAME: 'fixture',
  FRONTEND_ORIGIN: frontendOrigin,
};
const catalog = {} as CatalogRepository;

test('proxy trust is off by default and requires explicit IP addresses or CIDRs', () => {
  assert.equal(loadEnv(env).TRUST_PROXY, false);
  assert.equal(loadEnv({ ...env, TRUST_PROXY: '' }).TRUST_PROXY, false);
  assert.equal(loadEnv({ ...env, TRUST_PROXY: 'false' }).TRUST_PROXY, false);
  assert.deepEqual(loadEnv({ ...env, TRUST_PROXY: '127.0.0.1, 10.10.12.0/24, ::1' }).TRUST_PROXY,
    ['127.0.0.1', '10.10.12.0/24', '::1']);
  for (const invalid of ['true', '*', '1', 'proxy.example.test', '0.0.0.0/0', '::/0', '::1/129', '127.0.0.1/33', '127.0.0.1,', 'fe80::1%eth0']) {
    assert.throws(() => loadEnv({ ...env, TRUST_PROXY: invalid }), /Invalid backend environment variables: TRUST_PROXY(?:\.\d+)?$/);
  }
});

test('Express stops reading forwarded addresses at the first untrusted hop', () => {
  const remoteAddress = '::ffff:127.0.0.1';
  const forwarded = Object.create(createApp({ catalog, frontendOrigin, checkDatabase: async () => {} }).request, {
    socket: { value: { remoteAddress } },
    headers: { value: { 'x-forwarded-for': '203.0.113.5, 198.51.100.9, 10.10.12.1' } },
  });
  assert.equal(forwarded.ip, remoteAddress);
  const proxied = createApp({ catalog, frontendOrigin, checkDatabase: async () => {},
    trustedProxies: ['127.0.0.1', '10.10.12.0/24'] });
  Object.setPrototypeOf(forwarded, proxied.request);
  assert.equal(forwarded.ip, '198.51.100.9');
  assert.deepEqual(forwarded.ips, ['198.51.100.9', '10.10.12.1']);
});

test('both login limits bind to the socket or verified client as configured', async () => {
  const pool = {} as Pool;
  const dependencies = { pool, catalog, frontendOrigin, checkDatabase: async () => {} };
  for (const trustedProxies of [false as const, ['127.0.0.1']]) {
    const client = request(createApp({ ...dependencies, trustedProxies }));
    for (const loginPath of ['/api/v1/auth/login', '/api/v1/admin/auth/login']) {
      const login = () => client.post(loginPath).set('Origin', frontendOrigin).send({});
      await login().expect(422);
      for (let attempt = 0; attempt < 10; attempt++) {
        const unscreened = `203.0.113.${attempt + 1}`;
        const chain = trustedProxies ? `${unscreened}, 198.51.100.9` : unscreened;
        await login().set('X-Forwarded-For', chain).expect(attempt === 9 && !trustedProxies ? 429 : 422);
      }
      if (trustedProxies) {
        await login().set('X-Forwarded-For', '198.51.100.9').expect(429);
        await login().set('X-Forwarded-For', '198.51.100.10').expect(422);
      }
    }
  }
});
