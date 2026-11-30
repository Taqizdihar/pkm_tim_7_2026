export const geometry = {
  width: 704, height: 616, origin: [96, 41],
  care: {canX: -5, canHeight: 166, bagHeight: 139, lightY: 32},
};

export const style = {
  stems: {
    'petiole-left-outer': {idle: .97, wind: 3.7, offset: 35, side: -1},
    'petiole-left-rear': {idle: .72, wind: 2.7, offset: 85, side: -1},
    'petiole-center-rear': {idle: .68, wind: 2.35, offset: 122, side: 1},
    'petiole-center-front': {idle: .59, wind: 2.15, offset: 177, side: 1},
    'petiole-right-rear': {idle: .85, wind: 2.8, offset: 209, side: 1},
    'petiole-right-outer': {idle: .95, wind: 3.8, offset: 258, side: 1},
  },
  tips: [],
  leaves: {idle: 1.25, wind: 3.15, delay: 135, lag: 35},
  idleCycles: {stem: 1, leaf: 1, tip: 2, crown: 1},
  idlePhase: .48,
  left: [[680, .20], [1420, .77], [2290, 1.03], [3220, .41], [4020, -.13]],
  right: [[830, .28], [1540, .67], [2340, 1.00], [3250, .45], [4140, -.13]],
  gust: [[670, -.22], [1290, .73], [1980, 1.36], [2800, .83], [3540, -.32], [4260, .10]],
  gustPower: {stem: 1.13, leaf: .93, tip: 1, crown: 1},
  flutter: {stem: .37, leaf: 1.76, tip: 1.9, crown: 1},
  flutterCycles: {stem: 1, leaf: 3, tip: 4, crown: 1},
  flutterCue: 800,
  traveling: {stem: 1.78, leaf: 1.3, tip: 1.5, crown: 1},
  travelingPhase: .67,
  special: {
    id: 'rosette-sway', fan: true, power: {stem: 1.19, leaf: .87, tip: 1, crown: 1},
    curve: [[610, -.16], [1310, .47], [2090, 1.05], [2860, .76], [3610, -.26], [4260, .06]],
  },
  settle: [[610, -.54], [1260, .42], [1930, -.25], [2610, .13], [3470, -.055], [4230, .016]],
  wilted: [[900, -.15], [1730, .53], [2690, .35], [3920, -.12]],
};
