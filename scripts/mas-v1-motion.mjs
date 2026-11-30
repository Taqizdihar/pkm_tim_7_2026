export const neutralOrigin = [96, 75];
export const motionRoot = 'fish-motion-root';

const segmentMs = 5000;
const careOrigin = [96, 99];
const frames = (...entries) => entries.map(([at, pose]) => ({at, ...pose}));
const rotations = (...entries) => entries.map(([at, rotation]) => ({at, rotation}));
const rounded = value => Number(value.toFixed(3));

const propulsion = {
  'spine-shoulder': ['y', .65, -12],
  'spine-anterior': ['y', 1.9, -31],
  'spine-middle': ['y', 3.9, -59],
  'spine-rear': ['y', 7, -98],
  'spine-peduncle': ['y', 10, -132],
  'tail-fin': ['rotation', 17.8, -160],
};

function slope(a, b, axis) {
  return (b[axis] - a[axis]) / (b[0] - a[0]);
}

function tangent(a, b, c, axis) {
  if (!a || !c) return 0;
  const previous = slope(a, b, axis);
  const next = slope(b, c, axis);
  return previous * next > 0 ? 2 * previous * next / (previous + next) : 0;
}

// Sample monotone Hermite curves so a stroke can accelerate through a waypoint without overshooting it.
function spline(knots, step) {
  const times = new Set(knots.map(([at]) => at));
  for (let at = 0; at < knots.at(-1)[0]; at += step) times.add(at);
  const tangents = knots.map((knot, index) => knot.slice(1).map((_, axis) =>
    tangent(knots[index - 1], knot, knots[index + 1], axis + 1)));
  let segment = 0;
  return [...times].sort((a, b) => a - b).map(at => {
    while (at > knots[segment + 1][0]) segment++;
    const [from, to] = [knots[segment], knots[segment + 1]];
    const length = to[0] - from[0];
    const t = (at - from[0]) / length;
    const values = from.slice(1).map((value, i) =>
      (1 - t) ** 2 * ((1 + 2 * t) * value + t * length * tangents[segment][i]) +
      t ** 2 * ((3 - 2 * t) * to[i + 1] + (t - 1) * length * tangents[segment + 1][i]));
    return [at, ...values];
  });
}

function pathFrames(waypoints) {
  return spline(waypoints.map(([at, x, y, rotation = 0]) => [at, x, y, rotation]), 140)
    .map(([at, x, y, rotation]) => ({at, x: rounded(x), y: rounded(y), rotation: rounded(rotation), ease: 'linear'}));
}

function drivenStrokes(knots, tuck, step = 148) {
  const samples = spline(knots, step);
  return Object.fromEntries(Object.entries(propulsion).map(([id, [property, amplitude, phase]]) => [id,
    samples.map(([at, cycles, strength]) => {
      const wave = Math.sin((360 * cycles + phase) * Math.PI / 180);
      return {at, [property]: rounded(wave * amplitude * strength), ease: 'linear',
        ...(id === 'tail-fin' && tuck && {scaleX: rounded(1 - tuck * Math.abs(wave) * strength)})};
    }),
  ]));
}

function movement({beats = 4, power = 1, pectoral = 1, pelvic = 1, breath = 1, feelers = 1, strokes} = {}) {
  const wave = (property, amplitude, phase, cycles) => ({property, amplitude: rounded(amplitude), phase, cycles});
  return {
    ...(!strokes && Object.fromEntries(Object.entries(propulsion).map(([id, [property, amplitude, phase]]) =>
      [id, wave(property, amplitude * power, phase, beats)]))),
    head: wave('rotation', .48 * power, 5, beats),
    'pectoral-near': wave('rotation', 6.8 * pectoral, 51, beats + 1),
    'pelvic-near': wave('rotation', 4.5 * pelvic, -75, Math.max(2, beats - 1)),
    'gill-cover': wave('rotation', 1.35 * breath, 28, 3),
    'barbel-near': wave('rotation', 3.7 * feelers, -59, beats),
    'barbel-far': wave('rotation', 3 * feelers, -104, beats),
  };
}

function mouthGestures(...gestures) {
  const jaw = [[0, 0]];
  const gill = [[0, 0]];
  const nearBarbel = [[0, 0]];
  const farBarbel = [[0, 0]];
  const mouth = [[0, {variant: 'default'}]];
  for (const [at, opening] of gestures) {
    jaw.push([at - 170, 0], [at - 48, -opening * .66], [at, -opening], [at + 62, -opening * .86], [at + 242, 0]);
    gill.push([at - 120, 0], [at + 42, 1.25], [at + 222, 0]);
    nearBarbel.push([at - 96, 0], [at + 32, -5.8], [at + 146, 2.8], [at + 263, 0]);
    farBarbel.push([at - 80, 0], [at + 71, -3.6], [at + 172, 2.3], [at + 284, 0]);
    mouth.push([at - 98, {variant: 'half-open'}], [at - 27, {variant: opening >= 13 ? 'open' : 'half-open'}],
      [at + 98, {variant: 'half-open'}], [at + 224, {variant: 'default'}]);
  }
  return {
    'jaw-lower': rotations(...jaw),
    'gill-cover': rotations(...gill),
    'mouth-interior': frames(...mouth),
    'barbel-near': rotations(...nearBarbel),
    'barbel-far': rotations(...farBarbel),
  };
}

function clip(durationMs, path, tracks = {}, motion = {}, loop = false, cues) {
  return {
    durationMs,
    ...(loop && {loop}),
    tracks: {[motionRoot]: pathFrames(path), ...(motion.strokes && drivenStrokes(motion.strokes, motion.tuck, motion.strokeStep)), ...tracks},
    waves: movement(motion),
    ...(cues && {cues: cues.map(([at, id]) => ({at, id}))}),
  };
}

function segment(waypoints, tracks, motion, loop = false, origin = neutralOrigin) {
  return clip(segmentMs, [[0, ...origin], ...waypoints, [segmentMs, ...origin]], tracks, motion, loop);
}

function alternation(...ids) {
  return {mode: 'fixed-segments', segmentDurationMs: segmentMs, alternateBase: true, selection: 'round-robin',
    variations: ids.map(clip => ({clip}))};
}

export const ambient = {
  idle: alternation('swim-up', 'mouth-gulp', 'swim-down', 'turn-around', 'barbel-sense', 'swim-burst',
    'tail-sweep', 'glide', 'bottom-forage'),
  'needs-care': alternation('needs-care-hover', 'needs-care-swim'),
};

const firstBite = 1390;
const secondBite = 2380;
const pelletUntil = (bite, appeared) => frames([0, {opacity: 0}], [appeared, {opacity: 0}],
  [appeared + 160, {opacity: .96}], [bite - 1, {opacity: .96}], [bite, {opacity: 0}]);

export const clips = {
  idle: segment([[520, 91, 70, 1.5], [1480, 67, 67, 2.1], [2370, 48, 76, .2],
    [3380, 63, 88, -2.5], [4300, 89, 81, -1.7]], {}, {}, true),

  'swim-up': segment([[440, 103, 80, -1.2], [1040, 100, 79, 7.5], [1770, 78, 56, 12.5],
    [2540, 52, 43, 6.8], [3310, 57, 52, -2], [4240, 80, 66, -3.5]], {
    head: rotations([0, 0], [980, 1.4], [1810, 2.8], [2680, .6], [4050, -1.2], [4970, 0]),
    'pectoral-near': rotations([0, 0], [1020, -4], [1700, -6.2], [2580, 5.5], [3590, 2], [4870, 0]),
    'pelvic-near': rotations([0, 0], [1180, 2.8], [2270, 4.1], [3240, -2.8], [4860, 0]),
  }, {beats: 5, power: 1.06, pectoral: 1.12}),

  'mouth-gulp': segment([[830, 70, 69, 2], [1720, 58, 68, .8], [2560, 55, 75, -.7],
    [3670, 70, 87, -1.5], [4450, 92, 82, -.6]], {
    ...mouthGestures([1070, 13], [2060, 16], [3080, 14]),
    head: rotations([0, 0], [1050, 2.5], [1430, -.4], [2040, 2.8], [2450, -.3], [3080, 2.1], [3600, 0]),
  }, {power: .86, feelers: 1.05}),

  'swim-down': segment([[560, 100, 66, 3.2], [1260, 89, 75, -5.3], [1940, 74, 95, -10.2],
    [2640, 51, 117, -6.8], [3310, 55, 115, .8], [4300, 83, 91, 3.2]], {
    head: rotations([0, 0], [1180, -.7], [1950, -2.9], [2780, -.9], [3690, 1.9], [4800, 0]),
    'pectoral-near': rotations([0, 0], [850, 3.3], [1800, 7.5], [2550, -6.8], [3440, 2], [4740, 0]),
    'pelvic-near': rotations([0, 0], [1230, -2], [1980, -4.3], [2930, 4], [4740, 0]),
  }, {power: .96, pectoral: 1.16, pelvic: 1.2}),

  'turn-around': segment([[540, 71, 72, -1.5], [1050, 54, 85, -6.2], [1380, 56, 102, -8.2],
    [1970, 72, 106, -6.6], [2750, 126, 96, -1], [3260, 147, 85, 3.8],
    [3740, 146, 70, 7.2], [4260, 124, 68, 4.4]], {
    'orientation-root': frames([0, {scaleX: 1, scaleY: 1, flipX: false}], [610, {scaleX: 1}],
      [1060, {scaleX: .72, scaleY: .984}], [1379, {scaleX: .4, scaleY: .96}], [1380, {scaleX: .4, flipX: true}],
      [1820, {scaleX: .86, scaleY: .993}], [2220, {scaleX: 1, scaleY: 1}], [2990, {scaleX: 1}],
      [3400, {scaleX: .75, scaleY: .985}], [3739, {scaleX: .42, scaleY: .96}], [3740, {scaleX: .42, flipX: false}],
      [4190, {scaleX: .83, scaleY: .992}], [4610, {scaleX: 1, scaleY: 1}]),
    head: rotations([0, 0], [1150, -1.7], [1490, 2.2], [2110, 0], [3480, 2.3], [3890, -1.8], [4510, 0]),
    'pectoral-near': rotations([0, 0], [995, -5], [1420, 8], [1860, -4], [2320, 0],
      [3300, 6], [3780, -8], [4160, 4], [4670, 0]),
    'barbel-near': rotations([0, 0], [1360, 2.5], [1530, -4.2], [2160, 0], [3630, -2.5], [3920, 4], [4590, 0]),
  }, {power: .82, pectoral: 1.1, feelers: .85}),

  'barbel-sense': segment([[760, 84, 77, -.5], [1480, 73, 80, -1.4], [2220, 66, 76, 1.3],
    [3100, 66, 81, -1.6], [4130, 81, 83, -.8]], {
    ...mouthGestures([1520, 12], [2920, 13]),
    head: rotations([0, 0], [890, 1.9], [1490, -2.1], [1980, 2.3], [2640, .6], [2940, -2.4], [3520, 1.5], [4430, 0]),
    'pectoral-near': rotations([0, 0], [1000, 3], [1580, -5], [2270, 4], [2980, -6], [3830, 3.7], [4680, 0]),
  }, {beats: 3, power: .61, pectoral: 1.28, feelers: 1.22}),

  'swim-burst': segment([[570, 119, 82, -2.5], [970, 130, 76, 1.7], [1290, 115, 70, 5.3],
    [1650, 74, 61, 3.3], [2130, 26, 70, -1.2], [2570, 23, 83, -4.2], [3460, 52, 91, -1.8],
    [4290, 84, 82, .3]], {
    'pectoral-near': rotations([0, 0], [910, 5.5], [1300, -7.4], [2300, 5.2], [3540, -1], [4630, 0]),
    'pelvic-near': rotations([0, 0], [1170, -3.4], [2050, 3.1], [2820, -1.9], [4500, 0]),
  }, {beats: 5, pectoral: 1.1, tuck: .075, strokeStep: 104, strokes: [[0, 0, 1], [700, .56, .74], [1200, 1.12, 1.09],
    [1770, 2.43, 1.29], [2340, 3.66, 1.23], [3260, 4.83, .84], [4250, 5.78, .8], [5000, 6.5, 1]]}),

  'tail-sweep': segment([[660, 99, 76, 1.2], [1410, 91, 71, 2.7], [2120, 72, 73, -.4],
    [2860, 65, 82, -2.2], [3760, 76, 87, -1.2], [4540, 90, 79, 1]], {
    'pectoral-near': rotations([0, 0], [980, -3.2], [1710, 6.1], [2240, -5.1], [2820, 5], [3650, -3.5], [4700, 0]),
  }, {beats: 4, pectoral: .97, tuck: .105, strokes: [[0, 0, .82], [710, .55, .8], [1290, .94, 1.35],
    [1930, 1.57, 1.54], [2600, 2.29, 1.48], [3070, 2.78, 1.3], [3690, 3.23, .73],
    [4430, 3.65, .68], [5000, 4, 1]]}),

  glide: segment([[480, 105, 75, .6], [1020, 96, 69, 2.6], [1770, 72, 64, 2.2],
    [2710, 47, 65, .8], [3370, 40, 72, -.4], [3950, 58, 82, -1.9], [4590, 84, 80, -1.1]], {
    'pectoral-near': rotations([0, 0], [870, -3], [1670, -4.7], [2790, 1.8], [3560, 5], [4730, 0]),
    'pelvic-near': rotations([0, 0], [990, 2.3], [2220, -2.2], [3280, -.5], [4460, 0]),
  }, {beats: 3, pectoral: .69, pelvic: .66, feelers: .7, strokes: [[0, 0, .95], [710, .62, 1.07],
    [1160, 1.14, .94], [1620, 1.62, .32], [2580, 1.97, .16], [3390, 2.34, .19],
    [4090, 2.74, .46], [5000, 3.45, 1]]}),

  'bottom-forage': segment([[610, 101, 81, -3], [1120, 90, 100, -9.9], [1690, 68, 125, -15.2],
    [2290, 61, 131, -15], [2910, 57, 123, -11.4], [3480, 64, 111, .8],
    [4070, 78, 92, 6.4], [4580, 89, 79, 3.2]], {
    ...mouthGestures([1840, 13], [2530, 15]),
    head: rotations([0, 0], [880, -1.2], [1630, -2.4], [1840, -.4], [2260, -2.8], [2530, -1],
      [2950, -2], [3580, 2.2], [4260, 1], [4900, 0]),
    'pectoral-near': rotations([0, 0], [1130, 5], [1730, 8.5], [2060, -4], [2450, 6.4],
      [2830, -4.1], [3580, 7.2], [4220, -5.2], [4880, 0]),
    'pelvic-near': rotations([0, 0], [1360, -3.1], [2140, 3.7], [2810, -3.4], [3540, 4.4], [4710, 0]),
  }, {beats: 3, power: .67, pectoral: 1.24, pelvic: 1.13, feelers: 1.15}),

  'needs-care': segment([[890, 90, 100, .8], [2020, 79, 108, -.6], [3170, 73, 113, -1.1],
    [4140, 85, 107, -.5]], {}, {beats: 2, power: .38, pectoral: .63, pelvic: .53, breath: .79, feelers: .61}, true, careOrigin),

  'needs-care-hover': segment([[1110, 94, 102, -.2], [2240, 88, 98, .8], [3270, 87, 102, -.6],
    [4260, 94, 99, .2]], {
    'pectoral-near': rotations([0, 0], [1200, 2.1], [2310, -4.6], [3230, 2], [4560, 0]),
  }, {beats: 2, power: .21, pectoral: .88, pelvic: .41, breath: .83, feelers: .55}, false, careOrigin),

  'needs-care-swim': segment([[740, 98, 102, -.6], [1530, 89, 110, -2.6], [2560, 72, 115, -2.3],
    [3260, 66, 109, .2], [4310, 83, 103, 1.6]], {},
  {beats: 3, power: .45, pectoral: .57, pelvic: .53, breath: .81, feelers: .63}, false, careOrigin),

  rest: segment([[980, 94, 117, -.7], [2210, 91, 119, -.2], [3380, 90, 114, .7], [4390, 95, 113, .4]],
    {}, {beats: 2, power: .14, pectoral: .45, pelvic: .28, breath: .75, feelers: .36}, true, [96, 115]),

  petting: clip(1930, [[0, ...neutralOrigin], [360, 94, 71, 2.8], [750, 70, 65, 5.3],
    [1090, 63, 63, 2.5], [1510, 77, 70, -.6], [1930, ...neutralOrigin]], {
    head: rotations([0, 0], [450, 1.9], [765, 3], [1100, 1.1], [1530, -.7], [1930, 0]),
    'pectoral-near': rotations([0, 0], [470, -5.4], [790, 7.4], [1100, -4.2], [1530, 2.5], [1930, 0]),
    'barbel-near': rotations([0, 0], [690, -3.5], [850, 3.7], [1120, 0]),
  }, {beats: 2, power: .57, pectoral: 1.08}, false, [[680, 'lele-pet']]),

  feed: clip(3860, [[0, ...neutralOrigin], [375, 103, 78, -.2], [820, 83, 76, 4.2],
    [firstBite, 49, 61, 1.8], [1600, 48, 61, -.3], [1840, 63, 64, 1.6], [2080, 53, 49, 7.3],
    [secondBite, 31, 40, 8.4], [2570, 33, 46, 1.2], [2910, 49, 60, -3.2], [3400, 75, 70, -2.8],
    [3860, ...neutralOrigin]], {
    ...mouthGestures([firstBite, 17], [secondBite, 16]),
    head: rotations([0, 0], [580, -1.6], [1040, 2.2], [firstBite, .7], [1650, -.5],
      [2060, 1.2], [secondBite, 1.8], [2720, -1.6], [3570, 0]),
    'pectoral-near': rotations([0, 0], [610, 4], [1000, -6], [1530, 5.3], [2170, -6], [2500, 5.3], [3380, 0]),
    'feed-pellet-a': pelletUntil(firstBite, 100),
    'feed-pellet-b': pelletUntil(secondBite, 310),
  }, {beats: 4, power: .79, pectoral: 1.03, feelers: .85}, false, [[340, 'lele-feed-approach'],
    [firstBite, 'lele-feed-bite'], [secondBite, 'lele-feed-bite']]),

  'water-change': clip(3730, [[0, ...neutralOrigin], [530, 126, 82, -2.5], [1060, 126, 69, 3.2],
    [1720, 108, 59, 5.2], [2390, 72, 72, -2.1], [2980, 63, 92, -3.8], [3400, 79, 88, -1.6],
    [3730, ...neutralOrigin]], {
    'water-flow': frames([0, {opacity: 0, x: 117}], [370, {opacity: .58, x: 81}], [1240, {opacity: .77, x: 6}],
      [2240, {opacity: .41, x: -62}], [3130, {opacity: 0, x: -119}]),
    bubbles: frames([0, {opacity: 0}], [420, {opacity: 0, x: 129, y: 105}], [1030, {opacity: .63, x: 91, y: 77}],
      [1960, {opacity: .59, x: 40, y: 17}], [2820, {opacity: .28, x: -27, y: -32}], [3200, {opacity: 0, x: -58, y: -48}]),
    'pectoral-near': rotations([0, 0], [520, -4.8], [1220, 7], [1690, -5.4], [2480, 5.5], [3150, -2.7], [3730, 0]),
    'barbel-near': rotations([0, 0], [620, 4.5], [1430, -1.8], [2170, 3.1], [2780, -2.2], [3490, 0]),
  }, {beats: 5, power: 1.09, pectoral: 1.16, feelers: 1.05}, false, [[370, 'lele-water-flow'], [2740, 'lele-water-settle']]),

  clean: clip(3150, [[0, ...neutralOrigin], [490, 105, 105, -5.9], [1060, 81, 121, -3.7],
    [1610, 57, 107, 3.9], [2230, 62, 80, 6], [2730, 80, 72, 2.4], [3150, ...neutralOrigin]], {
    cleanup: frames([0, {opacity: 0, scaleX: .62, scaleY: .77}], [475, {opacity: .71, scaleX: .95, scaleY: .94}],
      [1310, {opacity: .59, scaleX: 1.29}], [2480, {opacity: 0, scaleX: 1.92, scaleY: 1.14}]),
    'pectoral-near': rotations([0, 0], [520, 3.5], [1120, -5.9], [1620, 4.4], [2170, -3.2], [2970, 0]),
    'pelvic-near': rotations([0, 0], [470, 2.5], [1270, -4.8], [1830, 5], [2690, 0]),
  }, {beats: 3, power: .84, pectoral: 1.06, pelvic: 1.16}, false, [[475, 'lele-clean']]),
};
