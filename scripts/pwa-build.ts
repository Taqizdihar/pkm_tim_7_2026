import { createHash } from 'node:crypto';
import { readdir, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';
import type { Plugin, ResolvedConfig } from 'vite';
import { releaseMetaName, type BuildAsset } from '../src/pwa/cachePolicy.ts';

const commonPaths = [
  '/favicon.svg',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-192.png', '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon-180.png', '/icons/notification-icon-192.png', '/icons/notification-badge-96.png',
];
const publicMedia = /^(?:\/assets\/(?:environment|generated|pets)\/[a-z0-9_.\/-]+\.(?:webp|png|jpe?g|svg)|\/assets\/pets\/[a-z0-9-]+\/v\d+(?:\.\d+)*\/manifest\.json|\/assets\/kebun_rumahan\.jpg|\/fonts\/[a-z0-9_.-]+\.woff2?)$/i;
const maxPublicAssetBytes = 4 * 1024 * 1024;
const coreLimit = 5 * 1024 * 1024;
const developmentMedia = new Set([
  'ayam-petelur', 'cabai', 'care-tools-v1', 'daily-calendar-v2', 'garden', 'ikan-mas', 'kandang',
  'kangkung', 'lele', 'melon', 'nila', 'pet-chicken', 'pet-fish', 'pet-plant', 'photo-leaf-v1', 'pond',
  'sawi', 'selada', 'semangka', 'sky-morning-v1', 'sorgum', 'sorgum-wilted',
].map(name => `assets/generated/${name}.png`).concat('assets/generated/prompts.json'));

function isDevelopmentMedia(path: string) {
  return developmentMedia.has(path) || path.startsWith('assets/aistudio/');
}

async function relativeFiles(directory: string, paths: string[]) {
  const candidates = await Promise.all(paths.map(path =>
    readdir(join(directory, path), {recursive: true, withFileTypes: true}).catch(error => {
      if (error.code === 'ENOENT') return [];
      throw error;
    })));
  return candidates.flat().filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name).slice(directory.length + 1).replaceAll('\\', '/'));
}

function describe(path: string, contents: Uint8Array | string): BuildAsset {
  return {path, bytes: Buffer.byteLength(contents), digest: createHash('sha256').update(contents).digest('hex')};
}

async function listMedia(directory: string) {
  const paths = (await relativeFiles(directory, ['assets', 'fonts'])).filter(path => !isDevelopmentMedia(path)).map(path => `/${path}`);
  return (await Promise.all(paths.filter(path => publicMedia.test(path)).sort().map(async path =>
    describe(path, await readFile(join(directory, path)))))).filter(asset => asset.bytes <= maxPublicAssetBytes);
}

function shellImports(html: string) {
  return [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"[^>]*>/g)]
    .map(match => match[1]);
}

export function pwaBuild(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'dewi-sri-pwa',
    apply: 'build',
    enforce: 'post',
    configResolved(resolved) { config = resolved; },
    generateBundle: {order: 'post', async handler(_options, bundle) {
      if (config.base !== '/') throw new Error('The Dewi Sri PWA expects deployment at the origin root.');
      const html = bundle['index.html'];
      if (!html || html.type !== 'asset') throw new Error('The member HTML shell is missing from the build.');
      const [offline, manifest] = await Promise.all([
        readFile(join(config.publicDir, 'offline.html'), 'utf8'),
        readFile(join(config.publicDir, 'manifest.webmanifest'), 'utf8'),
      ]);
      const manifestPath = '/assets/manifest-' + describe('', manifest).digest.slice(0, 16) + '.json';
      this.emitFile({type: 'asset', fileName: manifestPath.slice(1), source: manifest});
      const source = typeof html.source === 'string' ? html.source : Buffer.from(html.source).toString('utf8');
      const htmlText = source.replace('href="/manifest.webmanifest"', `href="${manifestPath}"`);
      const documents = [
        {path: '/index.html', body: htmlText, type: 'text/html; charset=utf-8'},
        {path: '/offline.html', body: offline, type: 'text/html; charset=utf-8'},
        {path: '/manifest.webmanifest', body: manifest, type: 'application/manifest+json'},
        {path: manifestPath, body: manifest, type: 'application/manifest+json'},
      ];
      const paths = [...new Set(shellImports(htmlText))];
      if (!paths.some(path => path.endsWith('.js')) || !paths.some(path => path.endsWith('.css'))) {
        throw new Error('The member shell requires an entry script and stylesheet.');
      }
      const bundled = paths.map(path => {
        const asset = bundle[path.slice(1)];
        if (!asset) throw new Error('Missing shell dependency: ' + path);
        return describe(path, asset.type === 'chunk' ? asset.code : asset.source);
      });
      const common = await Promise.all(commonPaths.map(async path => describe(path, await readFile(join(config.publicDir, path)))));
      const core = [...bundled, ...common];
      const bytes = core.reduce((total, asset) => total + asset.bytes, 0)
        + documents.reduce((total, document) => total + Buffer.byteLength(document.body), 0);
      if (bytes > coreLimit) throw new Error('The member shell exceeded its 5 MiB limit.');
      const media = await listMedia(config.publicDir);
      const worker = await build({
        entryPoints: [join(config.root, 'src/pwa/service-worker.ts')], bundle: true, platform: 'browser',
        format: 'iife', target: 'es2022', write: false, minify: true, legalComments: 'none',
        define: {__PWA_CORE__: JSON.stringify(core), __PWA_PUBLIC__: JSON.stringify(media),
          __PWA_DOCUMENTS__: JSON.stringify(documents)},
      });
      const code = worker.outputFiles[0].text;
      const release = createHash('sha256').update(code).digest('hex').slice(0, 16);
      html.source = htmlText.replace('</head>', `  <meta name="${releaseMetaName}" content="${release}" />\n</head>`);
      this.emitFile({type: 'asset', fileName: 'service-worker.js', source: `const __PWA_RELEASE__='${release}';\n${code}`});
      this.info(`Member PWA shell ${release} has ${core.length + documents.length} entries and ${bytes} bytes.`);
    }},
    writeBundle: {order: 'post', async handler(options) {
      if (!options.dir) return;
      const files = await relativeFiles(options.dir, ['assets/generated', 'assets/aistudio']);
      await Promise.all(files.filter(isDevelopmentMedia).map(path => unlink(join(options.dir!, path))));
    }},
  };
}
