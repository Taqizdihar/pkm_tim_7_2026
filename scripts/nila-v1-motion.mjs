const segmentMs = 5000;
export const neutralOrigin = [93, 72];
const careOrigin = [93, 95];
const motionRoot = 'fish-motion-root';
const frames = (...entries) => entries.map(([at, pose]) => ({at, ...pose}));
const angle = (...entries) => entries.map(([at, rotation]) => ({at, rotation}));

const propulsion = {
  'spine-shoulder': ['y', .45, -10],
  'spine-anterior': ['y', 1.35, -28],
  'spine-middle': ['y', 2.8, -58],
  'spine-rear': ['y', 5.8, -91],
  'spine-peduncle': ['y', 8.7, -126],
  'tail-fin': ['rotation', 16.5, -158],
};

function rounded(value) {
  return Number(value.toFixed(3));
}

function tangent(before, after) {
  return before * after > 0 ? 2 * before * after / (before + after) : 0;
}

// Interpolate the artist's waypoints with continuous tangents and no overshoot on any axis.
function curve(knots) {
  const parts = knots.slice(1).map(([end, ...to], index) => {
    const [start, ...from] = knots[index];
    const previous = knots[index - 1];
    const following = knots[index + 2];
    const span = end - start;
    const slopes = from.map((value, axis) => (to[axis] - value) / span);
    const incoming = from.map((value, axis) => previous
      ? span * tangent((value - previous[axis + 1]) / (start - previous[0]), slopes[axis]) : 0);
    const outgoing = to.map((value, axis) => following
      ? span * tangent(slopes[axis], (following[axis + 1] - value) / (following[0] - end)) : 0);
    return {start, end, span, from, to, incoming, outgoing};
  });
  return at => {
    const {start, span, from, to, incoming, outgoing} = parts.find(part => at <= part.end);
    const t = (at - start) / span;
    return from.map((value, axis) =>
      (2 * t ** 3 - 3 * t ** 2 + 1) * value + (t ** 3 - 2 * t ** 2 + t) * incoming[axis] +
      (-2 * t ** 3 + 3 * t ** 2) * to[axis] + (t ** 3 - t ** 2) * outgoing[axis]);
  };
}

function sampleTimes(knots, step) {
  const times = new Set(knots.map(([at]) => at));
  for (let at = 0; at < knots.at(-1)[0]; at += step) times.add(at);
  return [...times].sort((a, b) => a - b);
}

function swim(knots) {
  const position = curve(knots.map(([at, x, y, rotation = 0]) => [at, x, y, rotation]));
  return sampleTimes(knots, 160).map(at => {
    const [x, y, rotation] = position(at).map(rounded);
    return {at, x, y, rotation, ...(at && {ease: 'linear'})};
  });
}

function pacedPropulsion(knots) {
  const pace = curve(knots);
  const samples = sampleTimes(knots, 90).map(at => [at, ...pace(at)]);
  return Object.fromEntries(Object.entries(propulsion).map(([id, [property, amplitude, phase]]) => [
    id, samples.map(([at, cycles, strength]) => ({
      at, [property]: rounded(amplitude * strength * Math.sin(2 * Math.PI * cycles + phase * Math.PI / 180)),
      ...(at && {ease: 'linear'}),
    })),
  ]));
}

function oscillations({beats = 4, bend = 1, pectoral = 1, pelvic = 1, breathing = 1, paced} = {}) {
  const beat = (property, amplitude, phase, cycles = beats) => ({property, amplitude: rounded(amplitude), phase, cycles});
  return {
    ...(!paced && Object.fromEntries(Object.entries(propulsion).map(([id, [property, amplitude, phase]]) =>
      [id, beat(property, amplitude * bend, phase)]))),
    'pectoral-near': beat('rotation', 5.6 * pectoral, 43, pectoral >= 1.75 ? 8 : beats + 1),
    'pelvic-near': beat('rotation', 3.8 * pelvic, -85, Math.max(2, beats - 1)),
    'gill-cover': beat('rotation', 1.2 * breathing, 16, 3),
  };
}

function gulps(...bites) {
  const jaw = [[0, 0]];
  const gill = [[0, 0]];
  const mouth = [[0, {variant: 'default'}]];
  for (const [at, opening] of bites) {
    jaw.push([at - 134, 0], [at - 50, -opening * .62], [at, -opening], [at + 65, -opening * .83], [at + 240, 0]);
    gill.push([at - 90, 0], [at + 46, 1.8], [at + 235, 0]);
    mouth.push([at - 75, {variant: 'half-open'}], [at - 24, {variant: opening >= 13 ? 'open' : 'half-open'}],
      [at + 96, {variant: 'half-open'}], [at + 222, {variant: 'default'}]);
  }
  return {'jaw-lower': angle(...jaw), 'gill-cover': angle(...gill), 'mouth-interior': frames(...mouth)};
}

function clip(durationMs, path, tracks = {}, motion, loop = false, cues) {
  return {
    durationMs,
    ...(loop && {loop}),
    tracks: {[motionRoot]: swim(path), ...(motion?.paced && pacedPropulsion(motion.paced)), ...tracks},
    waves: oscillations(motion),
    ...(cues && {cues: cues.map(([at, id]) => ({at, id}))}),
  };
}

function segment(waypoints, tracks, motion, loop = false, origin = neutralOrigin) {
  return clip(segmentMs, [[0, ...origin], ...waypoints, [segmentMs, ...origin]], tracks, motion, loop);
}

function schedule(...ids) {
  return {mode: 'fixed-segments', segmentDurationMs: segmentMs, alternateBase: true, selection: 'round-robin',
    variations: ids.map(clip => ({clip}))};
}

export const ambient = {
  idle: schedule('swim-up', 'mouth-gulp', 'swim-down', 'turn-around', 'hover-fin', 'swim-burst',
    'fin-flutter', 'glide', 'surface-approach'),
  'needs-care': schedule('needs-care-hover', 'needs-care-swim'),
};

const firstBite = 1330;
const secondBite = 2260;

function pelletUntil(bite, appeared) {
  return frames([0, {opacity: 0}], [appeared, {opacity: .96}], [bite - 1, {opacity: .96}], [bite, {opacity: 0}]);
}

export const clips = {
  idle: segment([[470, 91, 70, 1.2], [1410, 60, 65, 3.4], [2260, 55, 76, -.8],
    [3570, 75, 83, -2.6], [4430, 90, 76, -.5]], {}, undefined, true),

  'swim-up': segment([[660, 108, 84, -3], [1230, 105, 73, 8], [2090, 76, 47, 12],
    [2780, 58, 55, 4], [3730, 72, 67, -3.5]], {
    head: angle([0, 0], [1100, 1.8], [1940, 3], [2790, -.9], [4680, 0]),
    'pectoral-near': angle([0, 0], [1230, 5], [2090, -8], [2900, 6], [4710, 0]),
  }, {beats: 5, bend: 1.08, pectoral: 1.22}),

  'mouth-gulp': segment([[760, 75, 67, 2.2], [1770, 59, 72, 1.1],
    [2860, 67, 80, -.7], [3980, 83, 82, -2.3]], {
    ...gulps([1080, 13], [2120, 16], [3180, 14]),
    head: angle([0, 0], [1060, 2.4], [1460, 0], [2130, 3.2], [2510, 0], [3190, 2], [4040, 0]),
  }, {bend: .86}),

  'swim-down': segment([[730, 109, 60, 4], [1400, 102, 74, -7], [2240, 77, 105, -12],
    [3040, 54, 117, -4], [3900, 68, 101, 3.6]], {
    head: angle([0, 0], [1380, -2], [2280, -3], [3130, 1], [4540, 0]),
    'pelvic-near': angle([0, 0], [1310, 5], [2220, -6], [3120, 3], [4740, 0]),
    'pectoral-near': angle([0, 0], [1260, -5], [2140, 7], [3020, -4], [4710, 0]),
  }, {beats: 5, bend: 1.06, pelvic: 1.25}),

  'turn-around': segment([[790, 57, 73, -1], [1399, 47, 94, -8], [1880, 72, 110, -5],
    [2830, 125, 97, -1.5], [3360, 147, 81, 5], [3609, 145, 70, 7], [4140, 116, 67, 2]], {
    'orientation-root': frames([0, {scaleX: 1, scaleY: 1, flipX: false}], [760, {scaleX: 1}],
      [1110, {scaleX: .72, scaleY: .985}], [1399, {scaleX: .42, scaleY: .95}],
      [1400, {scaleX: .42, flipX: true}], [1860, {scaleX: .87, scaleY: .99}], [2230, {scaleX: 1, scaleY: 1}],
      [3070, {scaleX: 1}], [3360, {scaleX: .71, scaleY: .98}], [3609, {scaleX: .44, scaleY: .95}],
      [3610, {scaleX: .44, flipX: false}], [4050, {scaleX: .83, scaleY: .99}], [4480, {scaleX: 1, scaleY: 1}]),
    'pectoral-near': angle([0, 0], [1010, -7], [1440, 11], [1930, -5], [2300, 0],
      [3320, 9], [3660, -9], [4170, 3], [4730, 0]),
    head: angle([0, 0], [1100, -2.2], [1490, 2.5], [2140, 0], [3370, 2], [3730, -2.3], [4580, 0]),
  }, {bend: .78, pectoral: 1.15}),

  'hover-fin': segment([[830, 89, 76, 2.7], [1910, 85, 70, 1], [2840, 83, 77, -2],
    [3690, 88, 75, -1], [4330, 91, 70, .6]], {
    'pectoral-near': angle([0, 0], [1080, 3], [2130, -5], [3380, 4], [4730, 0]),
  }, {beats: 3, bend: .43, pectoral: 1.9, pelvic: 1.1, breathing: 1.1}),

  'swim-burst': segment([[600, 113, 80, -3], [1010, 129, 74, 3], [1300, 116, 66, 5.7],
    [1650, 72, 63, 1.5], [2020, 34, 70, -2.2], [2480, 30, 81, -4], [3640, 58, 88, -1.8]], {
    head: angle([0, 0], [980, 1.5], [1590, .4], [2390, -1.8], [4270, 0]),
    'pectoral-near': angle([0, 0], [1020, 8], [1410, -10], [1980, -6], [2640, 6], [4450, 0]),
  }, {beats: 5, pectoral: 1.2, paced: [[0, 0, 1], [875, .65, 1], [1390, 1.65, 1.32],
    [2110, 3.12, 1.34], [3000, 4.1, .7], [4180, 5.1, .75], [5000, 6, 1]]}),

  'fin-flutter': segment([[630, 95, 67, 2], [1530, 81, 63, 4], [2580, 68, 76, -2.5],
    [3440, 61, 86, -1.8], [4200, 80, 79, 2]], {
    'pectoral-near': angle([0, 0], [1080, 7], [1280, -9], [1510, 11], [1730, -10], [1980, 10],
      [2230, -8], [2550, 7], [3010, -3], [4100, 0]),
    'pelvic-near': angle([0, 0], [1240, -5], [1450, 7], [1670, -5], [1920, 7], [2150, -6], [2700, 3], [4080, 0]),
    'spine-rear': frames([0, {y: 0}], [1680, {y: -2.4}], [2260, {y: 2.8}], [2960, {y: 0}]),
  }, {bend: .81, pectoral: 1.45, pelvic: 1.12}),

  glide: segment([[560, 102, 75, 1.6], [1220, 87, 70, 3.3], [2030, 65, 66, 2],
    [3100, 47, 70, -.6], [3850, 52, 78, -1.6], [4450, 74, 79, -.8]], {
    'pectoral-near': angle([0, 0], [1260, -5], [2420, -3], [3410, 4], [4670, 0]),
    'pelvic-near': angle([0, 0], [910, 3], [1810, -2.2], [3140, -1.5], [4370, 0]),
  }, {beats: 3, pectoral: .72, pelvic: .7, paced: [[0, 0, 1], [660, .55, 1.03], [1190, 1.05, .69],
    [1820, 1.42, .2], [3060, 1.84, .17], [3910, 2.2, .31], [5000, 3, 1]]}),

  'surface-approach': segment([[580, 104, 78, 1.5], [1240, 94, 58, 11], [2040, 74, 35, 9],
    [2510, 66, 32, 4], [3090, 63, 42, -2], [4030, 75, 61, -4]], {
    ...gulps([2500, 9]),
    head: angle([0, 0], [1340, 2], [2360, 3.5], [3020, -.7], [4550, 0]),
    'pectoral-near': angle([0, 0], [1140, -6], [2150, 8], [2860, -6], [4510, 0]),
  }, {bend: .88, pectoral: 1.13}),

  'needs-care': segment([[860, 91, 97, .6], [2370, 76, 104, -1.4], [3770, 81, 102, -.4]],
    {}, {beats: 2, bend: .41, pectoral: .68, pelvic: .58, breathing: .8}, true, careOrigin),

  'needs-care-hover': segment([[1030, 88, 97, .8], [2170, 87, 93, 1.1], [3680, 92, 100, -.7]], {
    'pectoral-near': angle([0, 0], [1120, 4], [2280, -3.4], [3560, 3], [4580, 0]),
  }, {beats: 2, bend: .29, pectoral: .82, pelvic: .5, breathing: .8}, false, careOrigin),

  'needs-care-swim': segment([[1020, 94, 98, -.9], [2260, 78, 111, -4], [3100, 67, 111, -.7],
    [4140, 82, 104, 1.6]], {
    'pectoral-near': angle([0, 0], [1330, 3.2], [2590, -3.2], [3850, 2], [4750, 0]),
  }, {beats: 3, bend: .46, pectoral: .62, pelvic: .55, breathing: .78}, false, careOrigin),

  rest: segment([[1260, 90, 115, -.5], [2890, 89, 113, .7], [3800, 92, 112, .3]],
    {}, {beats: 2, bend: .15, pectoral: .47, pelvic: .35, breathing: .74}, true, [93, 113]),

  petting: clip(1950, [[0, ...neutralOrigin], [390, 88, 69, 4], [810, 66, 61, 5.5],
    [1210, 68, 64, 1], [1650, 82, 71, -1.2], [1950, ...neutralOrigin]], {
    head: angle([0, 0], [480, 3], [810, 4.5], [1260, -1.3], [1870, 0]),
    'pectoral-near': angle([0, 0], [430, -6], [795, 10], [1120, -5], [1610, 3.5], [1950, 0]),
  }, {beats: 2, bend: .63, pectoral: 1.25}, false, [[710, 'lele-pet']]),

  feed: clip(3650, [[0, ...neutralOrigin], [370, 98, 74, 2.2], [800, 74, 66, 7],
    [firstBite, 44, 58, 1], [1540, 46, 60, -2], [1800, 60, 54, 6], [secondBite, 34, 32, 3],
    [2500, 37, 43, -4], [3140, 65, 61, -3], [3650, ...neutralOrigin]], {
    ...gulps([firstBite, 17], [secondBite, 16]),
    head: angle([0, 0], [880, 2], [firstBite, 1], [1560, 0], [secondBite, 2], [2560, -1.5], [3500, 0]),
    'feed-pellet-a': pelletUntil(firstBite, 190),
    'feed-pellet-b': pelletUntil(secondBite, 430),
  }, {bend: .94, pectoral: 1.05}, false, [[330, 'lele-feed-approach'],
    [firstBite, 'lele-feed-bite'], [secondBite, 'lele-feed-bite']]),

  'water-change': clip(3810, [[0, ...neutralOrigin], [580, 125, 77, -1.8], [1190, 116, 58, 6],
    [1810, 80, 65, .7], [2420, 48, 92, -5], [3130, 66, 94, -1.3], [3810, ...neutralOrigin]], {
    'water-flow': frames([0, {opacity: 0, x: 110}], [350, {opacity: .59, x: 73}],
      [1140, {opacity: .66, x: -7}], [2220, {opacity: .36, x: -81}], [3170, {opacity: 0, x: -145}]),
    bubbles: frames([0, {opacity: 0}], [535, {opacity: 0, x: 190, y: 121}],
      [1050, {opacity: .64, x: 151, y: 71}], [2180, {opacity: .48, x: 95, y: 6}],
      [3140, {opacity: 0, x: 49, y: -34}]),
    'pectoral-near': angle([0, 0], [610, -7], [1190, 9], [1800, -6], [2360, 6], [3540, 0]),
  }, {beats: 5, bend: 1.13, pectoral: 1.3, pelvic: 1.15}, false, [[350, 'lele-water-flow'], [2810, 'lele-water-settle']]),

  clean: clip(3120, [[0, ...neutralOrigin], [580, 105, 100, -6], [1120, 79, 106, -2],
    [1740, 57, 85, 6], [2330, 66, 72, 3], [3120, ...neutralOrigin]], {
    cleanup: frames([0, {opacity: 0, scaleX: .65, scaleY: .8}], [455, {opacity: .64, scaleX: 1, scaleY: .9}],
      [1340, {opacity: .55, scaleX: 1.36, scaleY: 1}], [2490, {opacity: 0, scaleX: 1.95, scaleY: 1.2}]),
    'pelvic-near': angle([0, 0], [535, 6], [1130, -5], [1810, 5.5], [2710, 0]),
  }, {beats: 3, bend: .85, pectoral: 1.05, pelvic: 1.2}, false, [[455, 'lele-clean']]),
};
