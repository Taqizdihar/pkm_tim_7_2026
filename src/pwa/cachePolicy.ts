export interface BuildAsset {
  path: string;
  bytes: number;
  digest: string;
}

export const coreCachePrefix = 'dewi-sri-shell-v1-';
export const releaseMetaName = 'dewi-sri-pwa-release';
export const publicCachePrefix = 'dewi-sri-assets-v1-';
export const runtimeEntryLimit = 220;
export const runtimeByteLimit = 40 * 1024 * 1024;
export const runtimeAgeMs = 30 * 24 * 60 * 60 * 1000;

const navigationPaths = new Set(['/', '/login', '/register', '/forgot-password', '/change-password']);
export const isMemberNavigationPath = (path: string) => navigationPaths.has(path);
export const isAdminPath = (path: string) => path === '/admin' || path.startsWith('/admin/');

export function cacheRoute(
  request: Pick<Request, 'url' | 'method' | 'mode' | 'referrer' | 'headers'>,
  origin: string,
  corePaths: ReadonlySet<string>,
  publicPaths: ReadonlySet<string>,
) {
  const url = new URL(request.url);
  if (url.origin !== origin || request.method !== 'GET' || request.headers.has('authorization') || request.headers.has('range')) return;
  const path = url.pathname;
  if (request.mode === 'navigate') return isMemberNavigationPath(path) ? 'navigation' : undefined;
  if (url.search || url.hash || isAdminPath(path) || path === '/api' || path.startsWith('/api/')) return;
  if (request.referrer && isAdminPath(new URL(request.referrer).pathname)) return;
  if (corePaths.has(path)) return 'core';
  if (publicPaths.has(path)) return 'public';
}

const mimeTypes: Record<string, readonly string[]> = {
  html: ['text/html'],
  js: ['text/javascript', 'application/javascript'],
  css: ['text/css'],
  webmanifest: ['application/manifest+json', 'application/json'],
  json: ['application/json'],
  png: ['image/png'],
  webp: ['image/webp'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  svg: ['image/svg+xml'],
  woff: ['font/woff', 'application/font-woff'],
  woff2: ['font/woff2', 'application/font-woff2'],
};

export function publicResponseCanBeCached(response: Response, path: string) {
  const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
  const visibility = response.headers.get('cache-control') ?? '';
  return response.status === 200 && !response.redirected && response.type !== 'opaque' &&
    !response.headers.has('set-cookie') && !/(?:^|,)\s*(?:no-store|private)\b/i.test(visibility) &&
    !!mimeTypes[path.split('.').at(-1) ?? '']?.includes(type);
}
