const frames = (...poses) => poses.map(([at, pose]) => ({at, ...pose}));
const turn = (...poses) => frames(...poses.map(([at, rotation]) => [at, {rotation}]));
const eye = (...poses) => frames(...poses.map(([at, variant]) => [at, {variant}]));
const cues = (...beats) => beats.map(([at, id]) => ({at, id: `hen-${id}`}));

export const ambient = {
  idle: {
    intervalMs: {min: 4400, max: 9200},
    variations: [
      {clip: 'look-around', weight: 3, cooldownMs: 14000},
      {clip: 'idle-peck', weight: 4, cooldownMs: 16000},
      {clip: 'idle-scratch', weight: 3, cooldownMs: 17000},
      {clip: 'idle-feather-settle', weight: 2, cooldownMs: 13000},
      {clip: 'wing-flap', weight: 1, cooldownMs: 22000},
      {clip: 'small-step', weight: 1, cooldownMs: 22000},
      {clip: 'tail-sway', weight: 1, cooldownMs: 15000},
    ],
  },
  'needs-care': {
    intervalMs: {min: 12500, max: 22000},
    variations: [{clip: 'needs-care-look', weight: 1, cooldownMs: 23000}],
  },
};

export function buildAmbientClips(v1) {
  return {
    idle: {
      durationMs: 5600, loop: true, tracks: {
        torso: frames([0, {x: 0, y: 0, rotation: 0}], [1450, {x: 8, y: -2, rotation: 1.1}],
          [2950, {x: -4, y: 1, rotation: -1.2}], [4250, {x: 4, y: -2, rotation: .7}],
          [5600, {x: 0, y: 0, rotation: 0}]),
        body: frames([0, {scaleY: 1}], [1290, {scaleY: 1.025}], [2620, {scaleY: 1}],
          [4020, {scaleY: 1.022}], [5600, {scaleY: 1}]),
        neck: turn([0, 0], [1040, -4.5], [2450, 2.6], [3790, -3.5], [4890, 2.1], [5600, 0]),
        head: turn([0, 0], [990, -3], [2130, 5.5], [3420, -4], [4580, 3.5], [5600, 0]),
        tail: turn([0, 0], [1250, -5.2], [2600, 3.4], [3880, -3.7], [5600, 0]),
        'wing-near': turn([0, 0], [1530, -1.6], [2610, 0], [3790, 3.8], [4810, 1], [5600, 0]),
        eye: eye([0, 'default'], [2820, 'half'], [2870, 'closed'], [2940, 'half'], [3010, 'default']),
      },
    },
    blink: v1.blink,
    'look-around': {
      durationMs: 1910, tracks: {
        torso: frames([0, {x: 0}], [450, {x: -7}], [1080, {x: 7}], [1910, {x: 0}]),
        neck: turn([0, 0], [350, -7], [690, -5], [1140, 7], [1470, 4], [1910, 0]),
        head: turn([0, 0], [340, -8], [690, -10], [1040, 6], [1410, 9], [1910, 0]),
        tail: turn([0, 0], [590, -3], [1250, 4], [1910, 0]),
        eye: eye([0, 'default'], [1250, 'half'], [1300, 'closed'], [1370, 'half'], [1450, 'default']),
      },
    },
    petting: {
      ...v1.petting,
      tracks: {
        ...v1.petting.tracks,
        torso: frames([0, {x: 0, y: 0, rotation: 0}], [580, {x: 5, y: 5, rotation: 1}],
          [1240, {x: 3, y: 3, rotation: .5}], [1820, {x: 0, y: 0, rotation: 0}]),
        body: frames([0, {scaleY: 1}], [585, {scaleY: .987}], [1320, {scaleY: .995}], [1820, {scaleY: 1}]),
        tail: turn([0, 0], [400, -4.5], [730, 4], [1200, 1], [1820, 0]),
      },
    },
    clean: {
      durationMs: 1930, tracks: {
        torso: frames([0, {x: 0, y: 0}], [440, {x: -4, y: -3}], [902, {x: 4, y: 2}],
          [1240, {x: -2, y: -2}], [1930, {x: 0, y: 0}]),
        body: frames([0, {scaleY: 1}], [490, {scaleY: 1.022}], [980, {scaleY: .99}], [1930, {scaleY: 1}]),
        'wing-near': turn([0, 0], [430, -7], [690, 4], [951, -6], [1180, 3], [1570, -1], [1930, 0]),
        tail: turn([0, 0], [474, -6], [880, 4], [1320, -2], [1930, 0]),
        neck: turn([0, 0], [520, -3], [981, 4], [1360, -1.4], [1930, 0]),
        head: turn([0, 0], [590, 5], [1210, -4], [1930, 0]),
      }, cues: cues([430, 'clean']),
    },
    'wing-flap': {
      durationMs: 1810, tracks: {
        'wing-near': turn([0, 0], [260, 2.8], [620, -11], [790, -8], [1000, -11], [1340, 2], [1810, 0]),
        torso: frames([0, {y: 0, rotation: 0}], [650, {y: -6, rotation: -1.8}],
          [1060, {y: -4, rotation: -.8}], [1810, {y: 0, rotation: 0}]),
        body: frames([0, {scaleY: 1}], [710, {scaleY: 1.022}], [1810, {scaleY: 1}]),
        neck: turn([0, 0], [610, 4.5], [1230, -2], [1810, 0]),
        head: turn([0, 0], [720, -4], [1150, 4], [1810, 0]),
        tail: turn([0, 0], [740, 6], [1300, -2.6], [1810, 0]),
      }, cues: cues([570, 'wing-flutter']),
    },
    'tail-sway': {
      durationMs: 2160, tracks: {
        tail: turn([0, 0], [502, -8], [1040, 6], [1590, -2.8], [2160, 0]),
        neck: turn([0, 0], [501, 3], [1100, -3], [2160, 0]),
        head: turn([0, 0], [660, 3], [1190, -4], [2160, 0]),
      },
    },
    'small-step': {
      durationMs: 2180, tracks: {
        torso: frames([0, {x: 0, y: 0}], [340, {x: -9, y: 4}], [750, {x: 5, y: -2}],
          [1120, {x: -6, y: 3}], [1690, {x: 4, y: -2}], [2180, {x: 0, y: 0}]),
        'foot-far': frames([0, {x: 0, y: 0, rotation: 0}], [350, {x: 0, y: 0, rotation: 0}],
          [545, {x: 12, y: -22, rotation: -8}], [760, {x: 20, y: 0, rotation: 0}],
          [1130, {x: 20, y: 0, rotation: 0}], [1400, {x: 11, y: -20, rotation: 6}],
          [1650, {x: 0, y: 0, rotation: 0}]),
        neck: turn([0, 0], [420, 4], [740, -5], [1240, 4], [1620, -3.5], [2180, 0]),
        head: turn([0, 0], [560, -3.5], [795, 3.5], [1420, -3], [1730, 3], [2180, 0]),
        tail: turn([0, 0], [440, -4], [810, 5], [1370, -4.4], [2180, 0]),
      }, cues: cues([760, 'step'], [1650, 'step']),
    },
    'idle-scratch': {
      durationMs: 1830, tracks: {
        torso: frames([0, {x: 0, y: 0, rotation: 0}], [360, {x: 19, y: 13, rotation: 1.6}],
          [780, {x: 15, y: 11, rotation: 2.5}], [1130, {x: 13, y: 7, rotation: 1.4}],
          [1830, {x: 0, y: 0, rotation: 0}]),
        'foot-near': frames([0, {x: 0, y: 0, rotation: 0}], [360, {x: 0, y: 0, rotation: 0}],
          [550, {x: 13, y: -26, rotation: -6}], [700, {x: -8, y: -12, rotation: 4}],
          [880, {x: -37, y: -4, rotation: 2, ease: 'out'}], [1130, {x: -18, y: -25, rotation: -5}],
          [1370, {x: 0, y: 0, rotation: 0}]),
        neck: turn([0, 0], [390, 7], [878, 10], [1240, 3], [1830, 0]),
        head: turn([0, 0], [620, 6], [1040, 3.5], [1830, 0]),
        tail: turn([0, 0], [360, -4], [840, -7], [1200, 3], [1830, 0]),
        'wing-near': turn([0, 0], [525, -5], [1030, -2.4], [1830, 0]),
      },
    },
    'idle-peck': {
      durationMs: 1810, tracks: {
        torso: frames([0, {x: 0, y: 0, rotation: 0}], [260, {x: 4, y: 6, rotation: 2}],
          [660, {x: -40, y: 90, rotation: 23}], [790, {x: -62, y: 123, rotation: 27, ease: 'in'}],
          [935, {x: -43, y: 90, rotation: 25, ease: 'out'}], [1390, {x: -7, y: 14, rotation: 6}],
          [1810, {x: 0, y: 0, rotation: 0}]),
        neck: frames([0, {x: 0, y: 0, rotation: 0}], [260, {x: 0, y: 0, rotation: 5}],
          [465, {x: 1, y: 16, rotation: 21}], [660, {x: 3, y: 39, rotation: 45}],
          [790, {x: 5, y: 53, rotation: 61, ease: 'in'}], [935, {x: 3, y: 38, rotation: 46, ease: 'out'}],
          [1190, {x: 2, y: 17, rotation: 25}], [1500, {x: 0, y: 0, rotation: 5}],
          [1810, {x: 0, y: 0, rotation: 0}]),
        'neck-mantle': frames([0, {x: 0, y: 0, opacity: 1}], [205, {x: 0, y: 0, opacity: 1}],
          [280, {x: 6, y: 24, opacity: 0}], [1380, {x: 6, y: 24, opacity: 0}],
          [1550, {x: 0, y: 0, opacity: 1}]),
        head: turn([0, 0], [265, 7], [660, -7], [790, -15], [935, -9], [1390, 1], [1810, 0]),
        tail: turn([0, 0], [278, -3], [690, -13], [808, -16], [1060, -7], [1450, 3], [1810, 0]),
        'beak-lower': turn([0, 0], [710, 0], [764, 4], [827, 0]),
      },
    },
    'idle-feather-settle': {
      durationMs: 1520, tracks: {
        torso: frames([0, {x: 0, y: 0}], [310, {x: 4, y: 4}], [590, {x: -4, y: -4}],
          [830, {x: 4, y: 1}], [1060, {x: -2, y: 1}], [1520, {x: 0, y: 0}]),
        body: frames([0, {scaleY: 1}], [580, {scaleY: 1.029}], [930, {scaleY: .993}], [1520, {scaleY: 1}]),
        'wing-near': turn([0, 0], [340, -4], [570, -9], [825, 3], [1080, -2], [1520, 0]),
        tail: turn([0, 0], [465, -6], [709, 6], [985, -3.1], [1520, 0]),
        head: turn([0, 0], [410, -4], [720, 6], [1020, -2], [1520, 0]),
        eye: eye([0, 'default'], [520, 'half'], [550, 'closed'], [628, 'half'], [690, 'default']),
      },
    },
    rest: {
      durationMs: 6300, loop: true, transitionMs: 580, tracks: {
        torso: frames([0, {x: 15, y: 130, rotation: 3}], [3100, {x: 15, y: 128, rotation: 2.8}],
          [6300, {x: 15, y: 130, rotation: 3}]),
        body: frames([0, {scaleY: 1.005}], [3070, {scaleY: 1.025}], [6300, {scaleY: 1.005}]),
        'foot-near': frames([0, {x: 31, y: -1, opacity: .85}]),
        'foot-far': frames([0, {x: -19, y: -1, opacity: .85}]),
        neck: turn([0, 10], [3130, 8], [6300, 10]),
        head: turn([0, 8], [3120, 6.4], [6300, 8]),
        'wing-near': turn([0, 5], [3100, 4], [6300, 5]),
        tail: turn([0, -6.2], [3100, -5.2], [6300, -6.2]),
        eye: eye([0, 'closed']),
      },
    },
    'needs-care': {
      durationMs: 7100, loop: true, tracks: {
        torso: frames([0, {x: 0, y: 12, rotation: 2.3}], [3400, {x: 3, y: 9, rotation: 1.5}],
          [7100, {x: 0, y: 12, rotation: 2.3}]),
        body: frames([0, {scaleY: 1}], [3140, {scaleY: 1.017}], [7100, {scaleY: 1}]),
        neck: turn([0, 10], [3250, 7], [7100, 10]),
        head: turn([0, 6], [3330, 2.5], [7100, 6]),
        'wing-near': turn([0, 4.8], [3500, 3], [7100, 4.8]),
        tail: turn([0, -4.8], [3280, -1.5], [7100, -4.8]),
        eye: eye([0, 'default'], [3930, 'half'], [4000, 'closed'], [4150, 'half'], [4250, 'default']),
      },
    },
    'needs-care-look': {
      durationMs: 2390, tracks: {
        torso: frames([0, {x: 0, y: 12, rotation: 2.3}], [880, {x: -4, y: 10, rotation: 1.4}],
          [2390, {x: 0, y: 12, rotation: 2.3}]),
        body: frames([0, {scaleY: 1}], [890, {scaleY: 1.017}], [2390, {scaleY: 1}]),
        neck: turn([0, 10], [750, 5], [1270, 6.3], [2390, 10]),
        head: turn([0, 6], [700, -.8], [1170, 2], [2390, 6]),
        'wing-near': turn([0, 4.8], [920, 3.4], [2390, 4.8]),
        tail: turn([0, -4.8], [860, -2], [2390, -4.8]),
        eye: eye([0, 'default'], [1530, 'half'], [1600, 'closed'], [1700, 'half'], [1800, 'default']),
      },
    },
  };
}
