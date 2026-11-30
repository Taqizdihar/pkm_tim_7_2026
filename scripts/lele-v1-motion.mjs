const segmentDurationMs = 5000;

const frames = (...entries) => entries.map(([at, pose]) => ({at, ...pose}));
const swim = (...entries) => entries.map(([at, x, y, rotation = 0, ease]) => ({at, x, y, rotation, ...(ease && {ease})}));
const angle = (...entries) => entries.map(([at, rotation]) => ({at, rotation}));
const visible = (...entries) => entries.map(([at, opacity]) => ({at, opacity}));

function waves({beats = 4, bend = 1, fins = 1, barbels = 1} = {}) {
  const oscillation = (property, amplitude, phase, cycles = beats) => ({property, amplitude, phase, cycles});
  return {
    'spine-anterior': oscillation('y', 3 * bend, -24),
    'spine-middle': oscillation('y', 7.5 * bend, -56),
    'spine-rear': oscillation('y', 13 * bend, -103),
    'spine-peduncle': oscillation('y', 16 * bend, -146),
    'tail-fin': oscillation('rotation', 14 * bend, -169),
    'pectoral-near': oscillation('rotation', 6 * fins, 34),
    'pelvic-near': oscillation('rotation', 4.5 * fins, -48),
    'gill-cover': oscillation('rotation', 2 * fins, -42, 3),
    'barbel-upper': oscillation('rotation', 3 * barbels, 19),
    'barbel-upper-tip': oscillation('rotation', 7 * barbels, -56),
    'barbel-lower': oscillation('rotation', 3.5 * barbels, 103),
    'barbel-lower-tip': oscillation('rotation', 5.8 * barbels, 44),
    'barbels-chin': oscillation('rotation', 2 * barbels, 27, 3),
  };
}

function gulps(...beats) {
  const jaw = [[0, 0]];
  const mouth = [[0, {variant: 'default'}]];
  for (const [at, opening] of beats) {
    jaw.push([at - 62, 0], [at + 92, -opening], [at + 172, -opening * .82], [at + 318, 0]);
    mouth.push([at - 4, {variant: 'half-open'}], [at + 68, {variant: opening >= 15 ? 'open' : 'half-open'}],
      [at + 195, {variant: 'half-open'}], [at + 310, {variant: 'default'}]);
  }
  return {'jaw-lower': angle(...jaw), 'mouth-interior': frames(...mouth)};
}

function clip(durationMs, root, tracks = {}, motion, loop = false, cues) {
  return {
    durationMs,
    ...(loop && {loop}),
    tracks: {'fish-motion-root': root, ...tracks},
    waves: waves(motion),
    ...(cues && {cues: cues.map(([at, id]) => ({at, id}))}),
  };
}

function segment(root, tracks, motion, loop = false) {
  return clip(segmentDurationMs, root, tracks, motion, loop);
}

const normalStart = [0, 118, 93];
const normalEnd = [5000, 118, 93];
const careStart = [0, 111, 116];
const careEnd = [5000, 111, 116];

function schedule(...ids) {
  return {mode: 'fixed-segments', segmentDurationMs, alternateBase: true, selection: 'round-robin',
    variations: ids.map(clip => ({clip}))};
}

export const ambient = {
  idle: schedule('swim-up', 'mouth-gulp', 'swim-down', 'turn-around', 'barbel-sense', 'swim-burst',
    'fin-flutter', 'explore-bottom', 'surface-gulp'),
  'needs-care': schedule('needs-care-hover', 'needs-care-swim'),
};

export const clips = {
  idle: segment(swim(normalStart, [780, 126, 87, .8], [1820, 82, 83, 3.6], [2820, 57, 96, -2.2],
    [3860, 86, 103, -2.5], normalEnd), {}, undefined, true),

  'swim-up': segment(swim(normalStart, [620, 132, 108, -3], [1210, 119, 91, 12], [2070, 73, 52, 14],
    [2850, 51, 48, 4], [3630, 69, 67, -6], [4370, 97, 93, -4], normalEnd), {
    head: angle([0, 0], [890, 2], [1750, 5], [2770, -1.8], [4490, 0]),
    'pectoral-near': angle([0, 0], [1150, 8], [2100, -9], [2870, 8], [5000, 0]),
  }, {bend: 1.13}),

  'mouth-gulp': segment(swim(normalStart, [940, 87, 86, 3], [2020, 67, 91, 1.8], [3100, 82, 107, -1],
    [4150, 112, 107, -.8], normalEnd), {
    ...gulps([980, 14], [1930, 18], [2980, 15]),
    head: angle([0, 0], [1010, 3.8], [1420, -.8], [2060, 4], [2530, .6], [3080, 4], [4630, 0]),
  }),

  'swim-down': segment(swim(normalStart, [770, 119, 79, 5], [1420, 116, 94, -8], [2360, 69, 132, -11],
    [3060, 45, 144, -3], [3900, 76, 132, 4], normalEnd), {
    head: angle([0, 0], [1350, -3], [2170, -4], [3270, 2], [4700, 0]),
    'pelvic-near': angle([0, 0], [1270, 7], [2320, -7], [3350, 4], [5000, 0]),
  }, {bend: 1.12, fins: 1.2}),

  'turn-around': segment(swim(normalStart, [760, 64, 93, 1], [1260, 48, 106, -5], [1740, 65, 114, 5],
    [2620, 145, 112, 1.5], [3280, 173, 94, -2], [3820, 159, 83, 6], [4430, 135, 89, 2], normalEnd), {
    'orientation-root': frames([0, {scaleX: 1, flipX: false}], [670, {scaleX: 1}], [1060, {scaleX: .72}],
      [1330, {scaleX: .43}], [1350, {scaleX: .43, flipX: true}], [1770, {scaleX: .82}], [2150, {scaleX: 1}],
      [3000, {scaleX: 1}], [3320, {scaleX: .7}], [3540, {scaleX: .44}], [3560, {scaleX: .44, flipX: false}],
      [4060, {scaleX: .86}], [4410, {scaleX: 1}]),
    head: angle([0, 0], [800, 3], [1120, 9], [1480, -9], [1960, 0], [3300, -9], [3740, 7], [4340, 0]),
    'pectoral-near': angle([0, 0], [1020, -10], [1390, 13], [2000, 0], [3290, 13], [3630, -10], [4780, 0]),
  }, {bend: .9, fins: 1.16}),

  'barbel-sense': segment(swim(normalStart, [870, 89, 92, 2], [2170, 74, 112, -2], [3390, 93, 104, 1], normalEnd), {
    head: angle([0, 0], [710, 2], [1320, -4], [1960, 2], [2640, -5], [3570, 3], [4830, 0]),
    'barbel-upper': angle([0, 0], [920, 4], [1560, -8], [2480, 6], [3260, -5], [5000, 0]),
    'barbel-lower': angle([0, 0], [1130, -5], [1820, 7], [2740, -8], [3500, 4], [5000, 0]),
  }, {bend: .66, barbels: 2.35}),

  'swim-burst': segment(swim(normalStart, [620, 150, 100, -2], [1060, 165, 96, 2], [1350, 143, 79, 7, 'in'],
    [1770, 72, 79, -1, 'linear'], [2120, 34, 91, -5, 'out'], [2830, 39, 107, -2], [3900, 78, 103, 3], normalEnd), {
    head: angle([0, 0], [1030, 3], [1840, 0], [2460, -3], [4740, 0]),
    'tail-fin': angle([0, 0], [740, -2], [1050, -9], [2190, 3], [3530, 0]),
  }, {beats: 7, bend: 1.3, fins: 1.15}),

  'fin-flutter': segment(swim(normalStart, [900, 92, 84, 3], [1970, 78, 95, -3], [2980, 81, 90, 2],
    [4030, 103, 88, 1], normalEnd), {
    'pectoral-near': angle([0, 0], [720, 14], [980, -13], [1320, 16], [1690, -12], [2090, 14],
      [2460, -7], [3230, 10], [3760, -5], [5000, 0]),
    'pelvic-near': angle([0, 0], [910, -5], [1140, 11], [1490, -7], [1940, 10], [2410, -8], [2950, 4], [5000, 0]),
  }, {bend: .78, fins: 1.35}),

  'explore-bottom': segment(swim(normalStart, [800, 118, 109, -7], [1590, 94, 122, -9],
    [2420, 48, 142, -5], [3210, 46, 151, 2], [4150, 86, 124, 7], normalEnd), {
    ...gulps([2440, 12]),
    head: angle([0, 0], [1300, -3], [1960, -4], [2780, -2], [3760, 3], [4850, 0]),
  }, {bend: .8, barbels: 1.65}),

  'surface-gulp': segment(swim(normalStart, [610, 127, 95, 3], [1350, 96, 58, 17],
    [2070, 66, 38, 9], [2720, 62, 49, -3], [3910, 91, 82, -6], normalEnd), {
    ...gulps([1910, 16]),
    head: angle([0, 0], [1180, 4], [1980, 8], [2520, -2], [4820, 0]),
    bubbles: frames([0, {opacity: 0}], [1950, {x: 15, y: 7, opacity: 0}],
      [2080, {x: 11, y: -1, opacity: .58}], [2520, {x: 10, y: -22, opacity: .3}], [3050, {x: 12, y: -33, opacity: 0}]),
  }, {bend: 1.05}),

  'needs-care': segment(swim(careStart, [1050, 112, 113, .3], [2370, 83, 117, -.3],
    [3790, 91, 120, -.9], careEnd), {}, {beats: 2, bend: .46, fins: .65, barbels: .65}, true),

  'needs-care-hover': segment(swim(careStart, [1040, 102, 116, 1], [2540, 92, 112, 1.8], [3900, 101, 117, -.6], careEnd), {
    head: angle([0, 0], [1170, 2], [2910, -2], [4730, 0]),
    'pectoral-near': angle([0, 0], [1390, 6], [2640, -5], [3850, 4], [5000, 0]),
  }, {beats: 2, bend: .32, fins: .72, barbels: .68}),

  'needs-care-swim': segment(swim(careStart, [980, 112, 117, -.6], [2250, 80, 130, -5], [3000, 67, 131, -1],
    [4150, 84, 123, 2.4], careEnd), {
    ...gulps([2850, 8]),
    head: angle([0, 0], [2050, -2], [3430, 2], [4780, 0]),
  }, {beats: 3, bend: .5, fins: .65, barbels: .72}),

  rest: segment(swim([0, 104, 148], [1320, 101, 151, -.3], [3140, 99, 148, 1], [5000, 104, 148]),
    {}, {beats: 2, bend: .19, fins: .5, barbels: .48}, true),

  petting: clip(1900, swim([0, 111, 98], [370, 93, 94, 5], [820, 70, 84, 5], [1230, 77, 87, -1], [1900, 101, 97]), {
    head: angle([0, 0], [380, 4], [744, 8], [1100, -4], [1820, 0]),
    'pectoral-near': angle([0, 0], [410, -7], [756, 10], [1240, -5], [1900, 0]),
  }, {beats: 2, bend: .9, barbels: 1.35}, false, [[570, 'lele-pet']]),

  feed: clip(3540, swim([0, 118, 101], [420, 120, 92, 2], [900, 77, 71, 6], [1290, 44, 66, 0],
    [1550, 49, 67, 0], [1840, 85, 64, 7], [2060, 81, 49, 3], [2230, 65, 39, 0],
    [2420, 63, 43, -1.2], [2890, 78, 63, -5], [3540, 110, 96, -2]), {
    ...gulps([1165, 17], [2110, 16]),
    'feed-pellet-a': visible([0, 0], [180, .95], [1289, .95], [1290, 0]),
    'feed-pellet-b': visible([0, 0], [240, .95], [2229, .95], [2230, 0]),
  }, {beats: 4, bend: 1.04}, false, [[330, 'lele-feed-approach'], [1290, 'lele-feed-bite'], [2230, 'lele-feed-bite']]),

  'water-change': clip(3700, swim([0, 118, 93], [590, 139, 89, 3], [1140, 123, 75, 5], [1710, 77, 87, -3],
    [2390, 44, 105, -5], [2950, 57, 116, .4], [3700, 108, 102]), {
    'water-flow': frames([0, {opacity: 0, x: 97}], [330, {opacity: .55, x: 60}], [1200, {opacity: .62, x: -13}],
      [2220, {opacity: .36, x: -95}], [3150, {opacity: 0, x: -153}]),
    bubbles: frames([0, {opacity: 0}], [540, {opacity: 0, x: 170, y: 71}],
      [1020, {opacity: .65, x: 129, y: 38}], [2280, {opacity: .4, x: 85, y: -26}], [3250, {opacity: 0, x: 57, y: -41}]),
    'pectoral-near': angle([0, 0], [490, -5], [1210, 10], [1850, -8], [2640, 8], [3590, 0]),
  }, {beats: 4, bend: 1.16}, false, [[330, 'lele-water-flow'], [2780, 'lele-water-settle']]),

  clean: clip(3050, swim([0, 118, 102], [470, 126, 123, -6], [1030, 77, 133, -2], [1500, 53, 113, 9],
    [2090, 66, 93, 4], [3050, 105, 103]), {
    cleanup: frames([0, {opacity: 0, scaleX: .7, scaleY: .7}],
      [460, {opacity: .55, scaleX: 1, scaleY: .8}], [1360, {opacity: .54, scaleX: 1.5, scaleY: 1.05}],
      [2470, {opacity: 0, scaleX: 2.1, scaleY: 1.25}]),
    'pelvic-near': angle([0, 0], [450, 9], [1000, -6], [1600, 7], [2560, 0]),
  }, {beats: 3, bend: .95, fins: 1.1}, false, [[460, 'lele-clean']]),
};
