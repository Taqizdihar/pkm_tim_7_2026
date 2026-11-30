export const geometry = {
  width: 680, height: 632, origin: [83, 33],
  care: {canX: -4, canHeight: 188, bagHeight: 151, lightY: 20},
};

export const style = {
  stems: {
    'shoot-left-front': {idle: 1.09, wind: 3.45, offset: 35, side: -1},
    'shoot-left-rear': {idle: 1.36, wind: 4.16, offset: 147, side: -1},
    'shoot-center': {idle: 1.43, wind: 4.05, offset: 219, side: 1},
    'shoot-center-upper': {idle: .55, wind: 1.55, offset: 255, side: 1},
    'shoot-right': {idle: 1.27, wind: 4.66, offset: 326, side: 1},
  },
  tips: [],
  leaves: {idle: 2.32, wind: 6.15, delay: 117, lag: 42},
  idleCycles: {stem: 1, leaf: 2, tip: 2, crown: 1},
  idlePhase: .76,
  left: [[640, .20], [1390, .81], [2120, 1.07], [3080, .46], [3990, -.14], [4440, .03]],
  right: [[890, .26], [1590, .66], [2410, 1.03], [3160, .27], [4000, -.15]],
  gust: [[680, -.22], [1240, .91], [1850, 1.43], [2720, .79], [3650, -.46], [4360, .15]],
  gustPower: {stem: 1.15, leaf: 1.05, tip: 1.14, crown: 1},
  flutter: {stem: .54, leaf: 2.49, tip: 2.5, crown: 1},
  flutterCycles: {stem: 2, leaf: 5, tip: 5, crown: 1},
  flutterCue: 710,
  traveling: {stem: 2.03, leaf: 1.66, tip: 1.7, crown: 1},
  travelingPhase: 1.08,
  special: {
    id: 'canopy-sway', fan: true, power: {stem: 1.02, leaf: .74, tip: .76, crown: 1},
    curve: [[740, -.26], [1550, .82], [2390, 1.10], [3160, -.64], [4150, .34]],
  },
  settle: [[470, -.58], [1130, .53], [1830, -.30], [2600, .17], [3470, -.08], [4260, .022]],
  wilted: [[900, -.17], [1680, .66], [2640, .35], [4020, -.14]],
};
