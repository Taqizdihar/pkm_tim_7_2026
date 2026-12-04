import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { cultivationTutorials, type CultivationStep } from '../backend/src/content/cultivation.ts';
import { AnimationController } from '../src/features/pets/animation/animationController.ts';
import { validatePetAnimationManifest } from '../src/features/pets/animation/manifest.ts';
import { createRig } from '../src/features/pets/animation/rig.ts';
import type { Frame, LayerPose, PetAnimationLayer, Point } from '../src/features/pets/animation/types.ts';

const width = 640;
const height = 420;
const sharp = createRequire(resolve('backend/package.json'))('sharp') as typeof import('../backend/node_modules/sharp').default;
const output = resolve('public/assets/cultivation-tutorials/v1');
const leafColors = {
  grass: ['#396533', '#93b653'], narrow: ['#285638', '#75a756'],
  brassica: ['#2b593a', '#86ad60'], ruffled: ['#396c3b', '#a5c769'],
  round: ['#366337', '#83a654'], lobed: ['#36663d', '#7da264'],
  pointed: ['#28583c', '#70994e'],
};
type LeafShape = keyof typeof leafColors;
const blades: Record<LeafShape, string> = {
  grass: 'M0 0 Q20 -26 90 -28 Q48 -8 0 0',
  narrow: 'M0 0 Q25 -32 80 -22 Q47 -15 35 -5 Q15 5 0 0',
  brassica: 'M0 0 C7 -10 16 -13 20 -27 C27 -54 65 -58 75 -29 C72 -3 38 8 0 0',
  ruffled: 'M0 0 Q12 -21 20 -16 Q13 -28 28 -31 Q24 -46 39 -39 Q44 -55 51 -43 Q69 -54 68 -38 Q85 -43 80 -28 Q94 -21 80 -15 Q82 0 63 -3 Q54 10 38 1 Q19 12 0 0',
  round: 'M0 0 C5 -5 18 -10 18 -18 C8 -43 38 -49 48 -38 C66 -51 90 -38 79 -20 C70 -2 37 10 0 0',
  lobed: 'M0 0 Q15 -10 23 -13 Q9 -23 20 -32 Q36 -36 41 -24 Q43 -49 56 -43 Q67 -34 60 -23 Q86 -41 90 -28 Q88 -15 64 -12 Q74 4 60 7 Q49 8 43 -2 Q30 10 0 0',
  pointed: 'M0 0 Q13 -6 21 -16 Q44 -34 86 -27 Q68 -9 49 -4 Q22 7 0 0',
};
const defs = `<defs>
  <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#ebf3d9"/><stop offset="1" stop-color="#fff3d9"/></linearGradient>
  <linearGradient id="earth" x2="0" y2="1"><stop stop-color="#ad7752"/><stop offset="1" stop-color="#69412e"/></linearGradient>
  <linearGradient id="pot" x2="1" y2=".5"><stop stop-color="#af5c38"/><stop offset=".45" stop-color="#d58c5e"/><stop offset="1" stop-color="#83422d"/></linearGradient>
  <linearGradient id="steel" x2="0" y2="1"><stop stop-color="#f5f2df"/><stop offset="1" stop-color="#8d9f94"/></linearGradient>
  <linearGradient id="fruit" x2=".7" y2="1"><stop stop-color="#e2cf82"/><stop offset=".48" stop-color="#b1b975"/><stop offset="1" stop-color="#768e54"/></linearGradient>
  ${Object.entries(leafColors).map(([key, [dark, light]]) => `<linearGradient id="${key}" x1=".25" y1="1" x2=".65" y2="0"><stop stop-color="${dark}"/><stop offset="1" stop-color="${light}"/></linearGradient>`).join('')}
</defs>`;
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${defs}${body}</svg>`;
const at = (x: number, y: number, body: string, rest = '') => `<g transform="translate(${x} ${y}) ${rest}">${body}</g>`;
const stem = (d: string, size = 5, color = '#5c7d40') => `<path d="${d}" stroke="${color}" stroke-width="${size}" stroke-linecap="round" fill="none"/>`;
function leaf(shape: LeafShape, x: number, y: number, angle: number, size: number) {
  return at(x, y, `<path d="${blades[shape]}" fill="url(#${shape})" stroke="${leafColors[shape][0]}" stroke-width="1.2"/>
    <path d="M2 -1 Q28 -6 63 -21 M24 -6 l10 -13 M34 -9 l13 3 M44 -13 l9 -12 M54 -17 l10 2" fill="none" stroke="#d5dd9d" stroke-opacity=".56" stroke-width="1.1"/>`,
  `rotate(${angle}) scale(${size})`);
}

const pattern = (x: number, y: number, count: number, dx: number, dy: number, color: string) =>
  Array.from({length: count}, (_, i) => `<ellipse cx="${x + (i * 37 % dx)}" cy="${y + (i * 19 % dy)}" rx="${1 + i % 4}" ry="${1 + i % 2}" fill="${color}" opacity="${.26 + i % 3 * .14}"/>`).join('');
const landscape = `<rect width="640" height="420" fill="url(#sky)"/>
  <path d="M0 232 Q70 173 145 216 T294 219 Q424 163 640 213V420H0Z" fill="#d9e4bc"/>
  <path d="M0 273 Q179 233 321 261 T640 247V420H0Z" fill="#ede8ca"/>
  <path d="M0 340 Q338 312 640 332V420H0Z" fill="#efe1bf"/>
  <ellipse cx="320" cy="368" rx="234" ry="21" fill="#9f855a" opacity=".20"/>
  ${pattern(91, 341, 65, 452, 55, '#a89670')}`;
const ground = `<path d="M91 326 Q128 283 239 282H442Q520 288 551 337L518 367Q308 384 96 354Z" fill="url(#earth)"/>
  <path d="M93 326 Q149 276 244 279H432Q512 284 548 334Q343 365 93 326Z" fill="#a2704d"/>
  <path d="M115 329Q320 360 528 333" stroke="#c09162" fill="none" stroke-width="3"/>${pattern(122, 301, 57, 398, 46, '#633d2b')}`;
const potBack = `<ellipse cx="312" cy="304" rx="132" ry="30" fill="#75452f"/><ellipse cx="312" cy="307" rx="116" ry="23" fill="#8c5e41"/>`;
const potFront = `<path d="M181 306Q312 341 443 306L418 365Q312 401 205 365Z" fill="url(#pot)"/>
  <path d="M183 309Q312 343 441 309L437 320Q312 355 187 320Z" fill="#cc8357"/>
  <path d="M215 360Q316 383 410 361" stroke="#8e5038" stroke-width="2" fill="none"/>
  <ellipse cx="266" cy="376" rx="8" ry="3" fill="#65412c"/><ellipse cx="358" cy="377" rx="8" ry="3" fill="#65412c"/>`;
const tray = `<path d="M177 284H445L467 326L440 357H185L164 327Z" fill="#4d5848"/>
  <path d="M181 288H441L460 325H171Z" fill="#657054"/>
  ${[198, 258, 318, 378].map(x => `<path d="M${x} 295h38l9 24h-49z" fill="#76523c" stroke="#3c473a" stroke-width="3"/>`).join('')}`;
const mound = `<path d="M213 313Q248 304 278 290Q318 262 355 288Q395 304 411 312Q303 335 213 313Z" fill="url(#earth)"/>${pattern(237, 301, 26, 150, 17, '#dba87b')}`;
const level = `<ellipse cx="312" cy="308" rx="100" ry="18" fill="#a57350"/>${pattern(224, 300, 30, 175, 16, '#5f402e')}`;
const scoop = `<path d="M300 146q22 -18 67 4l-13 24q-37 17-57 -6z" fill="#785039"/>
  <path d="M289 160q26 13 79 -5l-16 25q-36 23-59 1z" fill="url(#steel)" stroke="#677c70" stroke-width="2"/>
  <path d="M354 167l58 -28" stroke="#845439" stroke-width="12" stroke-linecap="round"/>`;
const rake = `<path d="M289 286l102 -60" stroke="#855b37" stroke-width="8" stroke-linecap="round"/>
  <path d="M257 281l59 20m-54 -18l-2 12m14 -8l-2 12m14 -8l-2 12m14 -8l-2 12m14 -8l-2 12" stroke="#64786f" stroke-width="4" fill="none" stroke-linecap="round"/>`;
const drops = `<path d="M266 381q-10 12 0 16q10 -4 0 -16m92 0q-10 12 0 16q10 -4 0 -16" fill="#529eaa"/>`;
const trowel = `<path d="M307 296q-19 -9 -13 -30l9 -15l16 9q5 19-12 36z" fill="url(#steel)" stroke="#657d6c" stroke-width="2"/>
  <path d="M308 259l20 -37" stroke="#a57245" stroke-width="9" stroke-linecap="round"/>`;
const hole = `<ellipse cx="312" cy="301" rx="29" ry="9" fill="#65412e"/><path d="M285 300q26 -14 54 0" stroke="#d49b68" stroke-width="3" fill="none"/>`;
const waterCan = `<path d="M423 151q41 -27 58 8q9 26-23 41" fill="none" stroke="#326b60" stroke-width="11"/>
  <path d="M398 182l-52 14l-15 -11l61 -39z" fill="#558f7e" stroke="#315f54" stroke-width="3"/>
  <path d="M329 178l16 16l-9 10l-17 -16z" fill="#a6bcb0" stroke="#487569" stroke-width="3"/>
  <path d="M378 139q32 -14 77 0l8 61q-43 19-83 -1z" fill="#548f7c" stroke="#346858" stroke-width="3"/>
  <ellipse cx="417" cy="139" rx="26" ry="7" fill="#315f53"/><path d="M388 155q21 -7 40 -5" fill="none" stroke="#90b8a5" stroke-width="4"/>`;
const stream = `<path d="M329 195q-34 41-47 109m52 -109q-31 45-38 109m30 -111q-45 47-58 109" stroke="#4a9db2" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="7 9" fill="none"/>
  <path d="M260 308q30 4 47 0" stroke="#6eaaae" stroke-width="3" fill="none"/>`;
const probe = `<path d="M260 213l21 70" stroke="#bfa781" stroke-width="10" stroke-linecap="round"/>
  <path d="M278 274l3 9" stroke="#785339" stroke-width="8" stroke-linecap="round"/><ellipse cx="282" cy="303" rx="20" ry="5" fill="#805339"/>`;
const lens = `<circle cx="344" cy="234" r="43" fill="#f0f3c6" fill-opacity=".17" stroke="#516756" stroke-width="5"/>
  <path d="M378 262l33 27" stroke="#855838" stroke-width="12" stroke-linecap="round"/><path d="M318 211q8 -8 18 -10" stroke="#fff6dc" stroke-width="4" fill="none" stroke-linecap="round"/>`;
const sun = `<circle cx="126" cy="90" r="29" fill="#e8b65b"/><path d="M126 47v-12m0 98v12M82 90H69m101 0h13M95 59l-10 -10m72 72l10 10m-10 -72l10 -10m-72 72l-10 10" stroke="#d6a654" stroke-width="3" stroke-linecap="round"/>`;
const screen = `<path d="M204 216l-10 93m217 -93l10 93" stroke="#947752" stroke-width="6"/>
  <path d="M190 174h221l29 49H160Z" fill="#d4c8a3" stroke="#a69168" stroke-width="3"/>
  <path d="M208 177l-15 42m55 -42l-7 42m47 -42v42m39 -42l8 42m31 -42l15 42" stroke="#ac9977" stroke-width="2"/>`;
const rootBall = `<path d="M288 298q22 -11 48 0l-6 29q-19 8-36 0z" fill="url(#earth)"/>
  <path d="M312 298q-5 14-13 26m13 -23q7 8 9 21m-6 -18q11 8 14 17" stroke="#e0b887" stroke-width="2" fill="none"/>`;
const trellis = `<path d="M233 304V89m167 215V89m-170 8h175" stroke="#886741" stroke-width="8" stroke-linecap="round"/>
  <path d="M237 146h160m-160 52h160m-160 52h160M271 98v201m46 -201v201m47 -201v201" stroke="#ac9672" stroke-width="2.4" fill="none"/>`;
const tie = `<path d="M319 178q-15 -10 -20 0q0 11 20 7q13 -3 16 6m-19 -6l-1 14" stroke="#dbab67" stroke-width="4" fill="none" stroke-linecap="round"/>`;
const sling = `<path d="M265 197l14 54q23 38 61 9l16 -62" stroke="#906247" stroke-width="3" fill="none"/>
  <path d="M278 244q25 39 65 0l-7 24q-31 27-52 -3z" fill="#c98a52" stroke="#985f39" stroke-width="2"/>
  <path d="M286 257q24 23 48 0" stroke="#ecc189" stroke-width="2" fill="none"/>`;
const mulch = `<path d="M341 315l92 26m-87 -12l87 -9m-91 18l77 -19m-70 0l72 22m-52 -26l86 19m-89 7l83 -17" stroke="#e2bd78" stroke-width="4" stroke-linecap="round"/>`;
const basket = `<ellipse cx="504" cy="335" rx="75" ry="23" fill="#745037" stroke="#b47e45" stroke-width="5"/>`;
const basketFront = `<path d="M429 336q75 31 150 0l-18 41q-58 23-114 0z" fill="#bc8550" stroke="#946234" stroke-width="3"/>
  <path d="M439 351q62 27 130 0m-124 12q61 26 119 0m-113 11q51 22 106 0m-102 -31l8 39m16 -32l5 38m20 -34v36m23 -40l-5 39m28 -45l-9 39" fill="none" stroke="#e1b477" stroke-width="2.5"/>`;
const scissors = (open: boolean) => `<path d="M337 239L285 ${open ? 215 : 236}Q307 ${open ? 217 : 230} 341 234L286 ${open ? 265 : 243}Q320 ${open ? 264 : 245} 340 240Z" fill="url(#steel)" stroke="#66796f" stroke-width="2"/>
  <g fill="none" stroke="#a45d43" stroke-width="7"><ellipse cx="361" cy="223" rx="17" ry="10" transform="rotate(-20 361 223)"/>
  <ellipse cx="361" cy="254" rx="17" ry="10" transform="rotate(20 361 254)"/></g><circle cx="334" cy="239" r="4.5" fill="#53695c"/>`;
const bee = `<ellipse cx="137" cy="153" rx="11" ry="7" fill="#cf9e47" stroke="#685438" stroke-width="2"/>
  <path d="M135 147l2 12m3 -13l2 11" stroke="#43392d" stroke-width="2"/>
  <path d="M136 149q-15 -13-6 -15q6 0 10 14q3 -12 9 -9q4 6-9 12" fill="#eef5e2" stroke="#a5ae88" stroke-width="1.2"/>`;
const glove = (x: number, y: number, small: boolean) => at(x, y, `
  <path d="M29 -3l37 5l-2 19l-35 -3" fill="#5e775f" stroke="#3d594b" stroke-width="2"/>
  <path d="M31 -4q-12 -5-26 -2l-11 -5q-8 -3-10 3q1 4 10 9l-19 -2q-5 1-5 5q3 8 21 9l12 3q14 7 31 0Z"
    fill="#e4bd88" stroke="#926844" stroke-width="2"/>
  <path d="M-11 8q9 7 21 6" stroke="#a57752" stroke-width="1.3" fill="none"/>`,
  small ? 'scale(.57)' : '');

const shapes: Record<string, LeafShape> = {sorgum:'grass', kangkung:'narrow', sawi:'brassica', selada:'ruffled', melon:'round', semangka:'lobed', cabai:'pointed'};
function seeds(slug: string, x = 312, y = 300) {
  const form = {
    sorgum: ['#ac7049', 5.5, 4.6], kangkung: ['#725042', 5.5, 4.5], sawi: ['#62473b', 3.1, 3.1],
    selada: ['#ae9167', 5.1, 1.8], melon: ['#ecd3a1', 10, 4.2],
    semangka: ['#574039', 10.8, 4.9], cabai: ['#d9ba76', 4.7, 3.7],
  }[slug]!;
  const positions = slug === 'kangkung' ? [-69, -39, 0, 32, 64] : slug === 'sawi' || slug === 'selada' ? [-13, 0, 15] : [0];
  return positions.map((dx, index) => `<ellipse cx="${x + dx}" cy="${y + index % 2 * 4}" rx="${form[1]}" ry="${form[2]}" fill="${form[0]}" stroke="#725138" stroke-width=".85" transform="rotate(-23 ${x + dx} ${y})"/>`).join('');
}

function seedling(slug: string, phase: 0 | 1 | 2) {
  const shape = shapes[slug];
  const grass = slug === 'sorgum';
  const top = 270 - phase * 24;
  return stem(`M312 301Q310 279 312 ${top}`, grass ? 4 : 3.5) +
    (grass ? leaf(shape, 312, top + 3, -48, .56) + (phase ? leaf(shape, 312, top + 20, 195, .54) : '') :
      leaf('round', 312, top + 18, 192, .35) + leaf('round', 312, top + 16, -8, .37) +
      (phase ? leaf(shape, 312, top + 4, -27, .57) + leaf(shape, 312, top + 10, 201, .63) : '')) +
    (phase === 2 ? leaf(shape, 312, top + 37, -2, .74) : '');
}

function stalk(slug: string, cut = false) {
  const shape = shapes[slug];
  if (slug === 'sorgum') return stem(`M312 306Q309 214 315 ${cut ? 153 : 106}`, 8) +
    leaf(shape, 312, 258, -14, 1.35) + leaf(shape, 311, 237, 194, 1.4) +
    leaf(shape, 311, 200, -25, 1.19) + leaf(shape, 313, 172, 195, .98);
  if (slug === 'kangkung') return [-46, -24, 0, 25, 45].map((dx, i) => {
    const x = 312 + dx;
    const y = 208 + Math.abs(dx) * .6;
    return stem(`M${312 + dx * .57} 306Q${x - 7} 257 ${x} ${cut && i === 2 ? 261 : y}`, 4, '#68854b') +
      leaf(shape, x - 1, 274, i % 2 ? 186 : -8, .63) +
      (cut && i === 2 ? '' : leaf(shape, x, y + 5, i % 2 ? 195 : -22, .88) + leaf(shape, x - 2, y + 27, i % 2 ? 1 : 196, .76));
  }).join('');
  if (slug === 'sawi' || slug === 'selada') {
    const spread = slug === 'selada' ? [179, 165, 207, -10, -35, 7, -56] : [190, 207, 234, -15, -37, -64, -84];
    return spread.map((angle, i) => cut && i === 3 ? '' : stem(`M312 303L${307 + i * 1.4} ${292 - i * 2}`, 5, '#93ab65') +
      leaf(shape, 309 + i, 295 - i * 2, angle, (i < 4 ? 1.37 : 1.16) - i * .022)).join('');
  }
  if (slug === 'melon') return stem('M312 305Q299 268 317 242T310 187Q300 165 326 140Q341 122 330 105', 5) +
    leaf(shape, 311, 265, 187, .88) + leaf(shape, 318, 223, -8, .94) + leaf(shape, 309, 185, 192, .85) +
    leaf(shape, 327, 140, -10, .8) + leaf(shape, 329, 109, 183, .6) +
    stem('M312 185q-16 -13 -14 -24q3 -7 8 -2q3 4 -2 7M328 141q23 3 21 -12q-5 -5 -7 2', 2);
  if (slug === 'semangka') return stem('M254 302Q275 266 311 292Q332 317 373 287Q408 260 465 287', 5) +
    leaf(shape, 276, 286, 187, .75) + leaf(shape, 306, 287, -55, .9) + leaf(shape, 350, 303, 2, .7) +
    leaf(shape, 395, 278, -34, .85) + leaf(shape, 458, 285, 16, .6) +
    stem('M416 278q15 -17 25 -10q8 9 -2 12q-5 -1 -3 -6', 2);
  return stem('M312 304Q303 217 317 155M306 251Q274 229 258 199M308 223Q334 198 364 179M314 183Q289 169 276 144', 5) +
    leaf(shape, 303, 259, -14, .88) + leaf(shape, 273, 224, 195, .89) + leaf(shape, 258, 199, 203, .68) +
    leaf(shape, 326, 206, -22, .81) + leaf(shape, 359, 183, -17, .75) +
    leaf(shape, 292, 159, 188, .85) + leaf(shape, 317, 157, -54, .69);
}

function panicle(color: string) {
  return stem('M315 156V88', 4) + Array.from({length: 39}, (_, i) => {
    const y = 64 + (i * 19 % 63);
    const radius = 9 + (y - 65) * .23;
    return `<ellipse cx="${315 + (i * 13 % 23 - 11) * radius / 12}" cy="${y}" rx="4.1" ry="4.9" fill="${color}" stroke="#99734a" stroke-width=".65"/>`;
  }).join('');
}

function blossom(x: number, y: number, color: string, ovary = false) {
  return at(x, y, (ovary ? '<ellipse cy="10" rx="9" ry="7" fill="#76a24f"/>' : '') +
    Array.from({length: 5}, (_, i) => `<ellipse cy="-10" rx="7" ry="11" fill="${color}" stroke="#d5b66d" stroke-width="1" transform="rotate(${i * 72})"/>`).join('') +
    '<circle r="5" fill="#d5a847"/><circle r="2.3" fill="#8a793c"/>');
}

function fruit(slug: string, color: string, attached = true) {
  if (slug === 'melon') return (attached ? stem('M312 190q8 19 0 37', 4) : stem('M312 215l2 12', 4)) +
    '<ellipse cx="311" cy="247" rx="31" ry="28" fill="url(#fruit)" stroke="#758b54" stroke-width="2"/>' +
    `<path d="M287 233q15 20 41 31m-35 -39q23 16 35 42m-22 -47q19 14 29 35m-51 -9q15 -10 45 -15m-44 25q25 -11 53 -14m-45 23q17 -10 46 -12" stroke="${color}" fill="none" opacity=".76" stroke-width="1.4"/>`;
  if (slug === 'semangka') return (attached ? stem('M376 286q1 12 5 16', 4) : stem('M377 292l4 10', 4)) +
    '<ellipse cx="392" cy="314" rx="54" ry="29" fill="#58834a" stroke="#426539" stroke-width="2"/>' +
    `<path d="M351 304q15 3 21 33m-9 -48q22 12 23 52m-8 -55q23 13 24 56m-4 -55q25 21 21 50m-6 -48q25 15 20 42" stroke="${color}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  return (attached ? stem('M341 193q13 6 8 23', 3) : stem('M351 207l-2 9', 3)) +
    `<path d="M349 211q-13 0-9 20q6 22 29 29q-15 -13-15 -27q7 -19-5 -22z" fill="${color}" stroke="#87402e" stroke-width="1.4"/><path d="M346 220q-3 13 7 25" stroke="#f3be79" stroke-width="2" fill="none"/>`;
}

type Moment = readonly [fraction: number, pose: Partial<LayerPose>];
const show = {opacity: 1};
const hide = {opacity: 0};
const nearly = {scaleX: .24, scaleY: .24};
const full = {scaleX: 1, scaleY: 1};

function scene(slug: string, step: CultivationStep) {
  const layers: PetAnimationLayer[] = [];
  const artwork = new Map<string, string>();
  const tracks: Record<string, Frame[]> = {};
  function add(id: string, drawing: string, pivot: Point = [312, 304], moments: Moment[] = [], zIndex = layers.length * 2, parent?: string) {
    const unique = drawing === landscape ? 'landscape' : id.startsWith('shared-') ? id : `${step.clip}-${id}`;
    const asset = `textures/${unique}.webp`;
    artwork.set(asset, drawing);
    layers.push({id, asset, bounds: [0, 0, width, height], pivot, zIndex, parent});
    if (moments.length) tracks[id] = moments.map(([fraction, pose]) => ({at: Math.round(fraction * step.durationMs), ...pose}));
  }
  const trayScene = step.scene === 'media' && ['sawi', 'selada', 'cabai'].includes(slug) || step.scene === 'sow' && slug === 'melon';
  const field = slug === 'sorgum' || slug === 'semangka';
  const plants = (cut = false) => stalk(slug, cut);
  const isFruit = ['melon', 'semangka', 'cabai'].includes(slug);
  const ripeColor = slug === 'cabai' ? '#c7513b' : slug === 'semangka' ? '#345b38' : '#f5dc9b';
  add('shared-background', landscape, [0, 0], [], -50);
  add(trayScene ? 'shared-tray' : field ? 'shared-bed' : 'shared-pot-back', trayScene ? tray : field ? ground : potBack, [312, 304], [], -20);
  if (!field && !trayScene) add('shared-pot-front', potFront, [312, 304], [], 85);
  const seedDrop: Moment[] = [[0, {y: -76, ...hide}], [.18, {y: -44, ...show}], [.37, {y: 0, ...show}], [.54, show], [.66, hide]];
  const cover: Moment[] = [[0, hide], [.43, hide], [.61, show]];
  const seedTool: Moment[] = [[0, {x: 93, y: -22, ...hide}], [.12, show], [.26, {x: 1, y: 0}], [.39, {x: 22, y: -30}], [.53, hide]];
  const transplant: Moment[] = [[0, {x: -125, y: -45, rotation: -8}], [.18, {x: -106, y: -82, rotation: -3}], [.37, {x: 0, y: -58, rotation: 3}], [.59, {x: 0, y: 1, rotation: 0}]];
  const water: Moment[] = [[0, {x: 90, y: -48, ...hide}], [.27, hide], [.38, {x: 25, y: -18, ...show}], [.49, {x: 0, y: 0}], [.78, show], [.94, {x: 45, y: -45, ...hide}]];

  switch (step.scene) {
    case 'media':
      add('shared-sun', sun, [126, 90], [[0, {opacity: .35}], [.33, show]]);
      add('shared-scoop', scoop, [302, 165], [[0, {x: -123, y: -30}], [.26, {x: 0, y: 5, rotation: -12}], [.40, {rotation: 32}], [.59, {x: 96, y: -45, rotation: 42, ...hide}]]);
      add('shared-soil-pour', pattern(280, 175, 25, 52, 96, '#8a5b3e'), [306, 175], [[0, hide], [.28, {y: -17, ...hide}], [.37, show], [.52, {y: 62, ...hide}]]);
      add('shared-mound', mound, [312, 312], [[0, {...nearly, ...hide}], [.29, hide], [.53, {...full, ...show}], [.73, hide]]);
      add('shared-level', level, [312, 308], [[0, hide], [.52, hide], [.74, show]]);
      add('shared-rake', rake, [296, 286], [[0, {x: -91, y: -31, ...hide}], [.51, hide], [.61, {y: 4, ...show}], [.76, {x: 81, y: 7}], [.9, {x: 120, y: -31, ...hide}]]);
      if (!field && !trayScene) add('shared-drain', drops, [312, 380], [[0, hide], [.73, hide], [.87, {y: 3, ...show}], [1, {y: 12, ...hide}]], 90);
      if (field) add('shared-runoff', '<path d="M425 317q28 6 53 27q18 12 37 10" fill="none" stroke="#6ca5aa" stroke-width="5" stroke-dasharray="8 6"/>', [450, 324], [[0, hide], [.70, hide], [.87, {x: 6, ...show}], [1, {x: 12, opacity: .7}]]);
      if (slug === 'cabai' || slug === 'selada') add('seeds', seeds(slug), [312, 300], [[0, {y: -49, ...hide}], [.76, hide], [.88, {y: 0, ...show}], [1, {opacity: .45}]], 90);
      break;
    case 'sow':
      if (slug === 'kangkung') add('furrow', '<path d="M230 299q85 -9 165 0" fill="none" stroke="#67432d" stroke-width="7" stroke-linecap="round"/>',
        [312, 301], [[0, hide], [.21, show], [.59, show], [.73, hide]]);
      else if (slug === 'melon') add('seed-hole', at(25, 0, hole), [337, 301], [[0, hide], [.21, show], [.59, show], [.73, hide]]);
      else add('shared-hole', hole, [312, 301], [[0, hide], [.21, show], [.59, show], [.73, hide]]);
      if (slug === 'melon') add('trowel', at(25, 0, trowel), [331, 294], seedTool);
      else add('shared-trowel', trowel, [306, 294], seedTool);
      add('seeds', seeds(slug, slug === 'melon' ? 337 : 312), [slug === 'melon' ? 337 : 312, 300], seedDrop);
      add('shared-cover', level, [312, 302], cover, 82);
      break;
    case 'sprout':
      add('seeds', seeds(slug), [312, 300], [[0, show], [.24, show], [.38, hide]]);
      add('germination', stem('M312 300q1 -13 -7 -22q-8 -7 -15 -4', 3) + stem('M312 299q-4 9 -12 12', 2, '#dfba86'),
        [312, 304], [[0, {...nearly, ...hide}], [.2, hide], [.38, {...full, ...show}], [.56, hide]]);
      add('seedling', seedling(slug, 0), [312, 301], [[0, {...nearly, ...hide}], [.39, hide], [.57, {...full, ...show}], [.72, hide]]);
      add('true-leaves', seedling(slug, 2), [312, 301], [[0, {scaleX: .55, scaleY: .55, ...hide}], [.56, hide], [.86, {...full, ...show}]]);
      if (slug === 'kangkung') add('side-tun', at(-65, 0, seedling(slug, 1)) + at(65, 0, seedling(slug, 1)), [312, 300], [[0, {...nearly, ...hide}], [.48, hide], [.87, {...full, ...show}]]);
      break;
    case 'sow-transplant':
    case 'transplant': {
      const sowing = step.scene === 'sow-transplant';
      add('shared-hole', hole, [312, 301], [[0, hide], [.19, show], [.66, show], [.76, hide]], 9);
      add('shared-cover', level, [312, 312], [[0, hide], [.63, hide], [.81, show]], 75);
      if (sowing) {
        add('starter-tray', at(177, 306, at(-312, -305, tray), 'scale(.53)'), [177, 306], [], -2);
        add('seeds', seeds(slug, 177, 302), [177, 302], [[0, {y: -51}], [.18, {y: 0}], [.28, show], [.38, hide]], 10);
        add('starter', at(-135, 0, seedling(slug, 0)), [177, 301], [[0, {...nearly, ...hide}], [.21, hide], [.38, {...full, ...show}], [.45, hide]], 12);
      }
      const moving = sowing ? [[0, {x: -135, ...hide}], [.36, {x: -135, ...hide}], [.45, {x: -135, y: 0, ...show}], [.56, {x: -106, y: -78}], [.68, {x: 0, y: -54}], [.81, {x: 0, y: 0}]] as Moment[] : transplant;
      add('young-plant', seedling(slug, 2), [312, 302], moving, 25);
      add('shared-rootball', rootBall, [312, 302], [], 24, 'young-plant');
      break;
    }
    case 'water':
    case 'nutrition':
      add('plant', slug === 'sorgum' || slug === 'cabai' ? seedling(slug, 2) : plants());
      add('shared-probe', probe, [281, 285], [[0, {x: -88, y: -49, ...hide}], [.12, {x: -34, y: -18, ...show}], [.23, {x: 0, y: 13}], [.36, {x: -58, y: -47, ...hide}]]);
      add('shared-can', waterCan, [329, 195], water, 46);
      add('shared-water', stream, [329, 195], [[0, hide], [.47, hide], [.52, show], [.74, show], [.79, hide]], 45, 'shared-can');
      if (step.scene === 'nutrition') add('shared-nutrition', pattern(336, 289, 15, 69, 18, '#eccc92'), [353, 305],
        [[0, hide], [.76, {y: -20, ...hide}], [.90, {y: 0, ...show}]], 65);
      break;
    case 'light':
      add('shared-sun', sun, [126, 90], [[0, {x: 0, y: 17}], [.65, {x: 238, y: -21}], [1, {x: 386, y: 7}]]);
      add('plant', plants());
      add('shared-shade', screen, [312, 218], [[0, {y: -38, ...hide}], [.43, hide], [.72, {y: -32, ...show}]]);
      break;
    case 'leaves':
      add('young-plant', seedling(slug, 2), [312, 303], [[0, show], [.25, show], [.55, hide]]);
      add('plant', plants(), [312, 303], [[0, {scaleX: .38, scaleY: .55, ...hide}], [.25, hide], [.81, {...full, ...show}]]);
      break;
    case 'inspect':
      add('plant', plants());
      add('shared-lens', lens, [344, 234], [[0, {x: 100, y: -25, ...hide}], [.20, {x: 27, y: -5, ...show}], [.50, {x: -49, y: -22}], [.77, {x: 13, y: 7}], [1, {x: 13, y: 7}]]);
      add('leaf-marks', '<circle cx="335" cy="244" r="4" fill="#d7d49f"/><circle cx="341" cy="250" r="2.8" fill="#c6b77b"/>', [335, 244], [[0, hide], [.43, hide], [.60, show]], 3);
      break;
    case 'panicle':
      add('plant', plants(), [312, 304], [[0, {scaleX: .7, scaleY: .58}], [.53, full]]);
      add('green-head', panicle('#b5a856'), [315, 153], [[0, hide], [.33, {...nearly, ...hide}], [.58, {...full, ...show}], [.87, hide]], 35, 'plant');
      add('grain-head', panicle('#a16b42'), [315, 153], [[0, hide], [.58, hide], [.93, show]], 36, 'plant');
      break;
    case 'trellis':
      add('shared-trellis', trellis, [317, 303], [[0, {y: -46, ...hide}], [.41, {y: 0, ...show}]], -9);
      add('plant', plants(), [312, 304], [[0, {scaleX: .56, scaleY: .54}], [.57, full]]);
      add('shared-tie', tie, [312, 187], [[0, {x: 36, ...hide}], [.54, hide], [.74, {x: 0, ...show}]], 37);
      break;
    case 'vine':
      add('young-plant', at(-59, 0, seedling(slug, 1)), [254, 302], [[0, show], [.32, show], [.59, hide]]);
      add('plant', plants(), [254, 302], [[0, {scaleX: .23, ...hide}], [.25, hide], [.78, {...full, ...show}]]);
      break;
    case 'pollination': {
      const melon = slug === 'melon';
      if (melon) add('shared-trellis', trellis, [317, 303], [], -9);
      add('plant', plants());
      const from: Point = melon ? [292, 187] : [305, 253];
      const to: Point = melon ? [356, 221] : [406, 251];
      add('flowers', stem(melon ? 'M308 191l-16 -4M316 227l40 -6' : 'M310 288l-5 -35M393 279l13 -28', 3) +
        blossom(...from, '#efc557') + blossom(...to, '#efc557', true));
      const approach = (target: Point, y = 0) => ({x: target[0] - 137, y: target[1] - 153 + y});
      add('shared-bee', bee, [137, 153], [[0, {...approach(from, -61), x: from[0] - 200, ...hide}],
        [.26, {...approach(from, -11), ...show}], [.39, approach(from, -7)], [.52, approach([(from[0] + to[0]) / 2, from[1]], -64)],
        [.67, approach(to, -9)], [.82, approach(to, -9)], [1, {...approach(to, -70), ...hide}]], 54);
      add('pollen', pattern(to[0] - 9, to[1] - 9, 12, 18, 18, '#a47725'), to, [[0, hide], [.69, hide], [.80, show]], 55);
      break;
    }
    case 'flower':
      add('plant', plants());
      add('branch', stem('M341 193q13 6 8 23', 3));
      add('bloom', blossom(349, 216, '#fbf3da'), [349, 216], [[0, nearly], [.18, {scaleX: .45, scaleY: .47}], [.59, full]]);
      break;
    case 'fruit': {
      if (slug === 'melon') add('shared-trellis', trellis, [317, 303], [], -9);
      add('plant', plants());
      if (slug === 'semangka') add('shared-mulch', mulch, [390, 335], [[0, {x: -45, ...hide}], [.31, {x: 0, ...show}]], 28);
      const pivot: Point = slug === 'semangka' ? [392, 341] : slug === 'melon' ? [311, 274] : [349, 215];
      const growth: Moment[] = [[0, {scaleX: .56, scaleY: .53}], [.34, {scaleX: .65, scaleY: .62}], [.83, full]];
      const connection = slug === 'semangka' ? stem('M376 286q2 15 5 28', 4) : slug === 'melon' ? stem('M312 190q8 28 0 62', 4) : stem('M341 193q13 6 8 23', 3);
      add('fruit-stem', connection, pivot, [], 30);
      add('young-fruit', fruit(slug, slug === 'cabai' ? '#7a9c50' : ripeColor, false), pivot, slug === 'cabai' ? [...growth, [.91, hide]] : growth, 42);
      if (slug === 'cabai') add('ripening-fruit', fruit(slug, ripeColor, false), pivot, [[0, hide], [.62, hide], [.92, show]], 43);
      if (slug === 'melon') add('shared-sling', sling, [311, 245], [[0, {y: 22, ...hide}], [.28, {y: 14, ...show}], [.68, {y: 0}]], 46);
      break;
    }
    case 'harvest': {
      if (slug === 'melon') add('shared-trellis', trellis, [317, 303], [], -10);
      add('shared-basket', basket, [504, 335], [], 29);
      add('shared-basket-front', basketFront, [504, 335], [], 80);
      const target: Point = {sorgum:[315,153], kangkung:[312,261], sawi:[312,299], selada:[312,289],
        melon:[313,216], semangka:[379,297], cabai:[351,207]}[slug] as Point;
      const cutting = {x: target[0] - 301, y: target[1] - 239, ...show};
      const landing: Partial<LayerPose> = slug === 'sawi'
        ? {x: 511 - target[0], y: 331 - target[1], rotation: -9, scaleX: .76, scaleY: .76}
        : isFruit
        ? {x: (slug === 'semangka' ? 491 : 499) - target[0], y: slug === 'melon' ? 83 : slug === 'semangka' ? 13 : 94, rotation: -9}
        : {x: (slug === 'selada' ? 472 : 547) - target[0], y: 336 - target[1], rotation: slug === 'selada' ? 24 : -78};
      const flying: Moment[] = [[0, show], [.51, show], [.67, {x: (507 - target[0]) * .49, y: -37, rotation: -16}], [.89, landing]];
      if (isFruit) {
        add('plant', plants());
        const joint = slug === 'melon' ? stem('M312 190q5 14 1 26', 4) : slug === 'semangka' ? stem('M376 286q1 6 3 11', 4) : stem('M341 193q10 4 10 14', 3);
        add('vine-connection', joint);
        if (slug === 'melon') add('shared-sling', sling, [311, 245], [], 55);
        add('crop', fruit(slug, ripeColor, false), target, flying, 50);
        const grip: Point = slug === 'melon' ? [329, 257] : slug === 'semangka' ? [420, 319] : [363, 238];
        add('glove', glove(...grip, slug === 'cabai'), grip,
          [[0, {x: 25, y: -10, ...hide}], [.27, hide], [.44, {x: 0, y: 0, ...show}],
            [.83, show], [.97, {x: 31, y: -22, ...hide}]], 67, 'crop');
      } else if (slug === 'sorgum') {
        add('plant', plants(true));
        add('crop', panicle('#a16b42'), target, flying, 50);
      } else if (slug === 'kangkung') {
        add('plant', plants(true));
        add('crop', stem('M312 261q0 -24 0 -53', 4) + leaf('narrow', 312, 212, -22, .88) + leaf('narrow', 310, 235, 196, .76), target, flying, 50);
      } else if (slug === 'sawi') {
        add('crop', plants(), target, flying, 50);
      } else {
        add('plant', plants(true));
        add('crop', leaf('ruffled', 312, 289, -10, 1.304), target, flying, 50);
      }
      if (slug !== 'selada') {
        add('shared-scissors', scissors(true), [301, 239], [[0, {...cutting, x: cutting.x + 72, y: cutting.y - 46, ...hide}], [.16, show], [.40, cutting], [.47, show], [.51, hide]], 72);
        add('shared-scissors-closed', scissors(false), [301, 239], [[0, {...cutting, ...hide}], [.46, hide], [.52, show], [.71, {x: cutting.x + 66, y: cutting.y - 37, ...hide}]], 73);
      }
      break;
    }
  }

  const fallback = `stills/${step.clip}.webp`;
  const manifest = validatePetAnimationManifest({
    schemaVersion: 1, assetVersion: '1.0.0', speciesSlug: slug, renderer: 'layered-2d',
    sourceImage: `/assets/cultivation-tutorials/v1/${fallback}`, staticFallback: fallback,
    canvas: {width, height}, layers, states: {normal: step.clip}, actions: {}, transitionMs: 0,
    clips: {[step.clip]: {durationMs: step.durationMs, tracks}},
  });
  return { manifest, artwork, fallback };
}

await mkdir(resolve(output, 'textures'), {recursive: true});
await mkdir(resolve(output, 'stills'), {recursive: true});
const cached = new Map<string, string>();
const review = process.argv.includes('--review');
const reviewDirectory = resolve('.artifacts/phase-11a/frames');
if (review) await mkdir(reviewDirectory, {recursive: true});
for (const {slug, steps} of cultivationTutorials) {
  const sheets: {input: Buffer; left: number; top: number}[] = [];
  for (const [row, step] of steps.entries()) {
    const {manifest, artwork, fallback} = scene(slug, step);
    for (const [asset, drawing] of artwork) {
      if (cached.has(asset)) {
        if (cached.get(asset) !== drawing) throw new Error(`Texture collision: ${asset}`);
        continue;
      }
      cached.set(asset, drawing);
      await sharp(Buffer.from(svg(drawing))).webp({quality: 84, alphaQuality: 94}).toFile(resolve(output, asset));
    }
    const controller = new AnimationController(manifest);
    const rig = createRig(manifest.layers);
    const render = (time: number) => {
      controller.seek(step.clip, time);
      const transforms = rig.calculate(controller.pose);
      const still = manifest.layers.map((layer, i) => ({layer, ...transforms[i]})).sort((a, b) => a.layer.zIndex - b.layer.zIndex)
        .map(({layer, matrix, opacity}) => `<g opacity="${opacity}" transform="matrix(${matrix.join(' ')})">${artwork.get(layer.asset!)}</g>`).join('');
      return sharp(Buffer.from(svg(still)));
    };
    await render(step.staticAtMs).webp({quality: 84}).toFile(resolve(output, fallback));
    await writeFile(resolve(output, `${step.clip}.json`), JSON.stringify(manifest));
    if (review) {
      for (const [column, fraction] of [0, .25, .5, .75, 1].entries()) {
        const input = await render(step.durationMs * fraction).resize(256, 168).png().toBuffer();
        sheets.push({input, left: column * 256, top: row * 168});
      }
    }
  }
  if (review) await sharp({create:{width:1280,height:1008,channels:3,background:'#fff8f5'}})
    .composite(sheets).png().toFile(resolve(reviewDirectory, `${slug}.png`));
}
console.log(`Generated ${cultivationTutorials.reduce((sum, tutorial) => sum + tutorial.steps.length, 0)} scenes and ${cached.size} layer textures.`);
