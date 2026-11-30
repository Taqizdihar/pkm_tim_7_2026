export const geometry = {
  width: 680, height: 632, origin: [83, 33],
  care: {canX: -4, canHeight: 188, bagHeight: 151, lightY: 20},
};

export const style = {
  stems: {
    'shoot-core': {idle: 1.6, wind: 5.85, offset: 35, side: 1},
    'shoot-left': {idle: .63, wind: 1.35, offset: 178, side: -1},
    'shoot-right': {idle: .78, wind: 1.55, offset: 255, side: 1},
  },
  tips: [],
  leaves: {idle: 1.48, wind: 3.85, delay: 108, lag: 34},
  idleCycles: {stem: 1, leaf: 2, tip: 2, crown: 1},
  idlePhase: .68,
  left: [[640, .20], [1390, .81], [2120, 1.07], [3080, .46], [3990, -.14], [4440, .03]],
  right: [[890, .26], [1590, .66], [2410, 1.03], [3160, .27], [4000, -.15]],
  gust: [[680, -.27], [1240, .89], [1850, 1.35], [2720, .70], [3650, -.43], [4360, .14]],
  gustPower: {stem: 1.04, leaf: .88, tip: 1, crown: 1},
  flutter: {stem: .65, leaf: 2.7, tip: 1, crown: 1},
  flutterCycles: {stem: 2, leaf: 5, tip: 5, crown: 1},
  flutterCue: 710,
  traveling: {stem: 2.2, leaf: 1.65, tip: 1, crown: 1},
  travelingPhase: .9,
  special: {
    id: 'canopy-sway', fan: false, power: {stem: 1.12, leaf: .8, tip: 1, crown: 1},
    curve: [[680, -.29], [1450, .66], [2210, 1.12], [3200, -.58], [4000, .28], [4420, -.08]],
  },
  settle: [[470, -.58], [1130, .53], [1830, -.30], [2600, .17], [3470, -.08], [4260, .022]],
  wilted: [[900, -.17], [1680, .66], [2640, .35], [4020, -.14]],
};
