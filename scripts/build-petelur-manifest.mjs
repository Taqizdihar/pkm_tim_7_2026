import {readFileSync, writeFileSync} from 'node:fs';

const root = new URL('../', import.meta.url);
const geometry = JSON.parse(readFileSync(new URL('.artifacts/pet-animation/petelur-v1/geometry.json', root)));
const packagePath = new URL('public/assets/pets/petelur/v1/', root);
const frames = (...poses) => poses.map(([at, pose]) => ({at, ...pose}));
const turn = (...poses) => frames(...poses.map(([at, rotation]) => [at, {rotation}]));
const eye = (...poses) => frames(...poses.map(([at, variant]) => [at, {variant}]));
const opacity = (...poses) => frames(...poses.map(([at, value]) => [at, {opacity: value}]));
const cues = (...beats) => beats.map(([at, id]) => ({at, id: `hen-${id}`}));
const neckFold = (start, narrow, folded, rise, widen, finish) => frames(
  [0, {opacity: 1, scaleX: 1}],
  [start, {opacity: 1, scaleX: 1}],
  [narrow, {opacity: 0.85, scaleX: 0.52}],
  [folded, {opacity: 0, scaleX: 0.3}],
  [rise, {opacity: 0, scaleX: 0.3}],
  [widen, {opacity: 0.85, scaleX: 0.52}],
  [finish, {opacity: 1, scaleX: 1}],
);

const blink = eye([0, 'default'], [47, 'half'], [86, 'closed'], [148, 'half'], [207, 'default']);
const feedDip = frames(
  [0, {rotation: 0, x: 0, y: 0}],
  [280, {rotation: -5, x: -3, y: 1}],
  [640, {rotation: 63, x: 10, y: 9}],
  [790, {rotation: 72, x: 12, y: 10, ease: 'in'}],
  [943, {rotation: 55, x: 11, y: 7, ease: 'out'}],
  [1110, {rotation: 73, x: 14, y: 10, ease: 'in'}],
  [1295, {rotation: 54, x: 10, y: 7, ease: 'out'}],
  [1470, {rotation: 72, x: 11, y: 10, ease: 'in'}],
  [1610, {rotation: 59, x: 10, y: 8, ease: 'out'}],
  [2130, {rotation: -4, x: -1, y: 0}],
  [2500, {rotation: 0, x: 0, y: 0}],
);

const clips = {
  idle: {
    durationMs: 5200, loop: true, tracks: {
      body: frames([0, {scaleY: 1}], [1250, {scaleY: 1.013}], [2590, {scaleY: 1}],
        [3990, {scaleY: 1.011}], [5200, {scaleY: 1}]),
      neck: turn([0, 0], [1200, -1.6], [2520, .7], [3980, -1.1], [5200, 0]),
      head: frames([0, {rotation: 0, y: 0}], [900, {rotation: 1.8, y: 3.4}], [1200, {y: 5}],
        [1750, {y: 3.4}], [2310, {rotation: -1.1, y: 0}], [3410, {rotation: 2.8}],
        [3950, {y: 2.5}], [4650, {y: 1.5}], [5200, {rotation: 0, y: 0}]),
      tail: turn([0, 0], [1370, -1.6], [2930, 1.3], [4740, -.6], [5200, 0]),
      eye: eye([0, 'default'], [3060, 'half'], [3109, 'closed'], [3170, 'half'], [3230, 'default']),
    },
  },
  blink: {durationMs: 215, tracks: {eye: blink}},
  'look-around': {
    durationMs: 1780, tracks: {
      neck: turn([0, 0], [360, -5], [655, -2], [1115, 6], [1420, 3], [1780, 0]),
      head: frames([0, {rotation: 0, y: 0}], [300, {rotation: -3, y: 4}], [665, {rotation: -7, y: 4}],
        [990, {rotation: 3, y: 0}], [1285, {rotation: 5}], [1780, {rotation: 0}]),
      eye: eye([0, 'default'], [1240, 'half'], [1290, 'closed'], [1350, 'half'], [1405, 'default']),
    },
  },
  petting: {
    durationMs: 1820, tracks: {
      body: frames([0, {y: 0, scaleY: 1}], [585, {y: 5, scaleY: .986}], [1320, {y: 3, scaleY: .995}], [1820, {y: 0, scaleY: 1}]),
      neck: turn([0, 0], [345, 6], [870, 11], [1350, 7], [1820, 0]),
      head: turn([0, 0], [430, 4], [820, 9], [1420, 1], [1820, 0]),
      tail: turn([0, 0], [400, -3], [730, 2], [1200, 1], [1820, 0]),
      eye: eye([0, 'default'], [300, 'half'], [455, 'closed'], [1090, 'half'], [1305, 'default']),
    }, cues: cues([460, 'petting']),
  },
  feed: {
    durationMs: 2500, tracks: {
      neck: feedDip,
      'neck-upright': neckFold(400, 490, 570, 1770, 1865, 1960),
      'neck-flex': opacity([0, 0], [360, 0], [415, 1], [1960, 1], [2050, 0]),
      head: frames([0, {rotation: 0, y: 0}], [260, {rotation: -5, y: 2}], [650, {rotation: 21, y: 0}],
        [790, {rotation: 23}], [945, {rotation: 12}], [1110, {rotation: 23}], [1295, {rotation: 12}],
        [1470, {rotation: 24}], [1610, {rotation: 13}], [2110, {rotation: 2}], [2500, {rotation: 0}]),
      'beak-lower': turn([0, 0], [698, 0], [754, 6], [812, 0], [1035, 6], [1127, 0],
        [1400, 6], [1493, 0]),
      tail: turn([0, 0], [300, 2], [610, -6], [804, -8], [946, -5], [1125, -8],
        [1310, -5], [1490, -8], [1760, -3], [2260, 2], [2500, 0]),
      'feed-prop': opacity([0, 0], [320, 1], [1830, 1], [2240, 0]),
    }, cues: cues([230, 'feed-rustle'], [790, 'feed-peck'], [1110, 'feed-peck'], [1470, 'feed-peck']),
  },
  drink: {
    durationMs: 2590, tracks: {
      neck: frames([0, {rotation: 0, x: 0, y: 0}], [320, {rotation: 9, x: 2, y: 1}],
        [902, {rotation: 72, x: 12, y: 10}], [1160, {rotation: 70, x: 12, y: 9}],
        [1640, {rotation: 16, x: 6, y: 0}], [2000, {rotation: -4, x: 0, y: -2}],
        [2590, {rotation: 0, x: 0, y: 0}]),
      'neck-upright': neckFold(508, 592, 675, 1290, 1375, 1460),
      'neck-flex': opacity([0, 0], [470, 0], [525, 1], [1460, 1], [1530, 0]),
      head: frames([0, {rotation: 0, y: 0}], [440, {rotation: 5}], [902, {rotation: 24}], [1110, {rotation: 23, y: 0}],
        [1450, {rotation: -8, y: 4}], [1820, {rotation: -13, y: 7}], [2000, {y: 8}],
        [2590, {rotation: 0, y: 0}]),
      'beak-lower': turn([0, 0], [818, 0], [950, 4], [1090, 2], [1330, 0]),
      tail: turn([0, 0], [550, -3], [940, -5], [1250, -5], [1840, 1], [2590, 0]),
      'water-prop': opacity([0, 0], [310, 1], [1880, 1], [2290, 0]),
    }, cues: cues([915, 'drink']),
  },
  clean: {
    durationMs: 1930, tracks: {
      body: frames([0, {scaleY: 1}], [490, {scaleY: 1.012}], [980, {scaleY: .990}], [1930, {scaleY: 1}]),
      'wing-near': turn([0, 0], [440, 4], [762, -3], [1115, 3], [1470, -1], [1930, 0]),
      tail: turn([0, 0], [470, -4], [901, 2], [1320, -2], [1930, 0]),
      head: turn([0, 0], [600, 4], [1240, -2], [1930, 0]),
    }, cues: cues([410, 'clean']),
  },
  'wing-flap': {
    durationMs: 1780, tracks: {
      'wing-near': frames([0, {rotation: 0, scaleX: 1}], [292, {rotation: 2, scaleX: .996}],
        [732, {rotation: -8, scaleX: 1.022}], [1040, {rotation: -6, scaleX: 1.019}],
        [1330, {rotation: 2, scaleX: 1}], [1780, {rotation: 0, scaleX: 1}]),
      body: frames([0, {scaleY: 1}], [710, {scaleY: 1.014}], [1780, {scaleY: 1}]),
      neck: turn([0, 0], [610, 3.8], [1230, -1.5], [1780, 0]),
      head: frames([0, {y: 0}], [750, {y: 0}], [1075, {y: 4}], [1280, {y: 3}], [1780, {y: 0}]),
      tail: turn([0, 0], [740, 3.5], [1300, -1], [1780, 0]),
    }, cues: cues([586, 'wing-flutter']),
  },
  'tail-sway': {
    durationMs: 2240, tracks: {
      tail: turn([0, 0], [545, -5.5], [1130, 3.5], [1660, -1.5], [2240, 0]),
      head: turn([0, 0], [630, 1.1], [1250, -1.2], [2240, 0]),
    },
  },
  'small-step': {
    durationMs: 2290, tracks: {
      body: frames([0, {x: 0}], [360, {x: -3}], [920, {x: 2}], [1540, {x: -1}], [2290, {x: 0}]),
      'thigh-far': frames([0, {x: 0, y: 0}], [410, {x: 0, y: 0}], [620, {x: 4, y: -8}],
        [840, {x: 5, y: 0}], [1300, {x: 5, y: 0}], [1550, {x: 3, y: -6}], [1770, {x: 0, y: 0}]),
      'shank-far': turn([0, 0], [410, 0], [610, 3.5], [840, 0], [1300, 0], [1550, -2.5], [1770, 0]),
      'foot-far': turn([0, 0], [410, 0], [630, -5], [840, 0], [1300, 0], [1560, 3], [1770, 0]),
      head: turn([0, 0], [600, 2], [860, -2], [1510, 1], [2290, 0]),
    }, cues: cues([840, 'step'], [1770, 'step']),
  },
  rest: {
    durationMs: 6300, loop: true, tracks: {
      body: frames([0, {y: 8, scaleY: .98}], [3100, {y: 8, scaleY: .988}], [6300, {y: 8, scaleY: .98}]),
      neck: turn([0, 11], [3100, 10], [6300, 11]),
      head: turn([0, 7], [3100, 6], [6300, 7]),
      eye: eye([0, 'closed']),
    },
  },
  'needs-care': {
    durationMs: 6900, loop: true, tracks: {
      body: frames([0, {y: 5, scaleY: .99}], [3150, {y: 5, scaleY: .998}], [6900, {y: 5, scaleY: .99}]),
      neck: turn([0, 6], [3350, 7.5], [6900, 6]),
      head: turn([0, 2], [3250, 4], [6900, 2]),
      tail: turn([0, 1.3], [2960, 2.5], [6900, 1.3]),
      eye: eye([0, 'default'], [3840, 'half'], [3920, 'closed'], [4112, 'half'], [4270, 'default']),
    },
  },
};

const manifest = {
  schemaVersion: 1,
  assetVersion: '1.0.0',
  speciesSlug: 'petelur',
  renderer: 'layered-2d',
  sourceImage: '/assets/generated/ayam-petelur.webp',
  staticFallback: 'preview.webp',
  ...geometry,
  states: {normal: 'idle', needsCare: 'needs-care', resting: 'rest'},
  actions: {beri_makan: 'feed', beri_minum: 'drink', bersihkan_kandang: 'clean'},
  transitionMs: 170,
  clips,
  group: {representatives: 1},
};

writeFileSync(new URL('manifest.json', packagePath), JSON.stringify(manifest, null, 2) + '\n');
