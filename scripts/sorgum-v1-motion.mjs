export const geometry = {
  width: 704, height: 840, origin: [96, 32],
  care: {canX: 0, canHeight: 218, bagHeight: 170, lightY: 34},
};

export const style = {
  stems: {
    'stem-base': {idle: .42, wind: 1.08, offset: 0, side: 1},
    'stem-lower': {idle: .64, wind: 1.58, offset: 34, side: 1},
    'stem-middle': {idle: .82, wind: 2.15, offset: 76, side: 1},
    'stem-upper': {idle: 1.06, wind: 2.82, offset: 130, side: 1},
    'stem-top': {idle: 1.19, wind: 3.32, offset: 199, side: 1},
  },
  tips: ['leaf-middle-left-tip'],
  crown: {idle: 1.88, wind: 4.2, offset: 265},
  leaves: {idle: 1.88, wind: 5.1, delay: 128, lag: 23},
  idleCycles: {stem: 1, leaf: 2, tip: 2, crown: 1},
  idlePhase: .51,
  left: [[780, .21], [1660, .78], [2290, .95], [3380, .40], [4210, -.10]],
  right: [[940, .19], [1810, .90], [2450, .75], [3600, .27], [4290, -.11]],
  gust: [[620, -.16], [1320, .89], [2060, 1.48], [2960, .66], [3890, -.36], [4440, .14]],
  gustPower: {stem: 1, leaf: 1.12, tip: 1.2, crown: 1.13},
  flutter: {stem: .46, leaf: 2.33, tip: 3.14, crown: .59},
  flutterCycles: {stem: 1, leaf: 4, tip: 5, crown: 1},
  flutterCue: 790,
  traveling: {stem: 1.58, leaf: 1.61, tip: 2.08, crown: 1.21},
  travelingPhase: .92,
  special: {
    id: 'panicle-sway', fan: false, power: {stem: .56, leaf: .47, tip: .56, crown: 1.9},
    curve: [[840, -.35], [1620, .84], [2600, 1.13], [3500, -.59], [4340, .18]],
  },
  settle: [[570, .65], [1180, -.47], [2000, .33], [2780, -.17], [3630, .085], [4320, -.027]],
  wilted: [[1100, .27], [2250, .65], [3460, .23], [4310, -.11]],
};
