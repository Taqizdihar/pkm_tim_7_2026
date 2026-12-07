import { setTimeout as delay } from 'node:timers/promises';
import { HttpError } from '../../utils/http.js';

export const maxPrivatePhotoBytes = 5 * 1024 * 1024;
const maxEncryptedBytes = maxPrivatePhotoBytes + 28;
const maxMetadataBytes = 32 * 1024;
const fileIdPattern = /^[A-Za-z0-9_-]{1,150}$/;

export const validCdnFileId = (value: unknown): value is string =>
  typeof value === 'string' && fileIdPattern.test(value);

export function bridgeUrl(value: string) {
  const url = new URL(value);
  const path = url.pathname.replace(/\/+$/, '');
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      !['', '/api', '/api/bridge'].includes(path)) throw new Error('Invalid CDN_BASE_URL');
  return url.origin + '/api/bridge';
}

function deliveryUrl(value: string, base: string, resolveAgainst = base) {
  const url = new URL(value, resolveAgainst);
  if (url.protocol !== 'https:' || url.username || url.password) throw unavailable();
  const host = url.hostname;
  if (url.origin === new URL(base).origin || (!url.port && (
    host === 'drive.google.com' || host === 'drive.usercontent.google.com' ||
    host === 'storage.googleapis.com' || host.endsWith('.googleusercontent.com')
  ))) return url.href;
  throw unavailable();
}

const unavailable = () => new HttpError(503, 'Penyimpanan foto sedang tidak tersedia. Coba lagi nanti.', 'PHOTO_STORAGE_UNAVAILABLE');

async function readBytes(response: Response, limit: number) {
  if (!response.body) throw unavailable();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) throw unavailable();
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function metadata(response: Response): Promise<Record<string, unknown>> {
  const value = JSON.parse((await readBytes(response, maxMetadataBytes)).toString('utf8'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw unavailable();
  return value;
}

interface CdnConfig { apiKey: string; baseUrl: string; projectId: string }

export function createPhotoCdn(config: CdnConfig, fetcher: typeof fetch = fetch) {
  const base = bridgeUrl(config.baseUrl);
  const headers = {'x-api-key': config.apiKey};
  const projectName = config.projectId + '/virtual-farm-private';

  async function discard(id: string) {
    if (!validCdnFileId(id)) throw unavailable();
    const response = await fetcher(`${base}/files/${id}`, {
      method: 'DELETE', headers, redirect: 'error', signal: AbortSignal.timeout(5_000),
    });
    await response.body?.cancel();
    if (!response.ok && response.status !== 404) throw unavailable();
  }

  async function download(url: string, signal: AbortSignal, firstHeaders?: HeadersInit) {
    for (let hop = 0; hop < 4; hop++) {
      const response = await fetcher(url, {headers:firstHeaders, redirect:'manual', signal});
      if (response.status >= 300 && response.status < 400 && response.headers.has('location')) {
        const next = response.headers.get('location')!;
        await response.body?.cancel();
        url = deliveryUrl(next, base, url);
        firstHeaders = undefined;
        continue;
      }
      const type = response.headers.get('content-type')?.toLowerCase() ?? '';
      if (response.ok && !type.startsWith('text/') && !type.includes('json')) return readBytes(response, maxEncryptedBytes);
      await response.body?.cancel();
      return undefined;
    }
    throw unavailable();
  }

  async function readFile(id: string, signal: AbortSignal) {
    const data = await download(`${base}/view/${id}`, signal, headers);
    if (data) return data;
    const response = await fetcher(`${base}/files/${id}`, {headers, redirect:'error', signal});
    if (!response.ok) {
      await response.body?.cancel();
      return undefined;
    }
    const {url, webContentLink, directUrl} = await metadata(response);
    for (const candidate of [directUrl, webContentLink, url]) {
      if (typeof candidate !== 'string') continue;
      const address = deliveryUrl(candidate, base, base + '/');
      if (address === `${base}/view/${id}`) continue;
      const buffer = await download(address, signal);
      if (buffer) return buffer;
    }
  }

  return {
    async put(filename: string, bytes: Buffer) {
      const signal = AbortSignal.timeout(25_000);
      let fileId: string | undefined;
      try {
        const body = new FormData();
        body.set('file', new Blob([new Uint8Array(bytes)], {type:'application/octet-stream'}), filename);
        body.set('projectName', projectName);
        body.set('projectId', config.projectId);
        const response = await fetcher(base + '/upload', {method:'POST', headers, body, redirect:'error', signal});
        if (!response.ok) {
          await response.body?.cancel();
          if (response.status === 507) throw new HttpError(503, 'Penyimpanan foto penuh. Hubungi pengelola.', 'PHOTO_STORAGE_FULL');
          throw unavailable();
        }
        const result = await metadata(response);
        const id = result.fileId ?? result.id;
        if (!validCdnFileId(id)) throw unavailable();
        fileId = id;
        for (const wait of [0, 400, 1_000, 2_500, 5_000, 7_000]) {
          if (wait) await delay(wait, undefined, {signal});
          const uploaded = await readFile(fileId, signal);
          if (!uploaded) continue;
          if (uploaded.equals(bytes)) return fileId;
          throw unavailable();
        }
        throw unavailable();
      } catch (error) {
        if (fileId) await discard(fileId).catch(() => {});
        throw error instanceof HttpError ? error : unavailable();
      }
    },
    async get(id: string) {
      if (!validCdnFileId(id)) throw unavailable();
      try {
        const bytes = await readFile(id, AbortSignal.timeout(10_000));
        if (bytes) return bytes;
      } catch { /* Hide upstream errors and URLs from members. */ }
      throw unavailable();
    },
    discard,
  };
}

export type PhotoCdn = ReturnType<typeof createPhotoCdn>;
