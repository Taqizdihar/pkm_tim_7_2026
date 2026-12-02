import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const requireBackend = createRequire(new URL('../backend/package.json', import.meta.url));
const sharp = requireBackend('sharp');
const output = new URL('../public/icons/', import.meta.url);
const favicon = await readFile(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const [leaf, stem] = favicon.match(/<path [^>]+\/>/g);
const green = favicon.match(/<rect[^>]+fill="([^"]+)"/)[1];

await mkdir(output, { recursive: true });
const icons = [
  ['icon-192', 192, 'any'], ['icon-512', 512, 'any'],
  ['icon-maskable-192', 192, 'maskable'], ['icon-maskable-512', 512, 'maskable'],
  ['apple-touch-icon-180', 180, 'maskable'],
  ['notification-icon-192', 192, 'any'], ['notification-badge-96', 96, 'badge'],
];

for (const [name, size, purpose] of icons) {
  const background = purpose === 'badge' ? '' : `<rect width="48" height="48" rx="${purpose === 'any' ? 15 : 0}" fill="${green}"/>`;
  const symbol = purpose === 'badge' ? leaf.replace(/fill="[^"]+"/, 'fill="white"') : leaf + stem;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">${background}${symbol}</svg>`;
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(fileURLToPath(new URL(name + '.png', output)));
}
