export const geometry = {
  width: 704, height: 568, origin: [96, 46],
  care: {canX: -20, canHeight: 153, bagHeight: 121, lightY: 26},
};

export const style = {
  parts: [
    {id: 'foliage-center-rear', kind: 'leaf', idle: .48, wind: 1.45, offset: 94, side: 1},
    {id: 'foliage-left-rear', kind: 'leaf', idle: .63, wind: 1.78, offset: 155, side: -1},
    {id: 'petiole-right-outer', kind: 'stem', idle: .91, wind: 2.73, offset: 123, side: 1},
    {id: 'leaf-right-outer', kind: 'leaf', idle: 1.49, wind: 2.37, offset: 229, side: 1},
    {id: 'foliage-right-rear', kind: 'leaf', idle: .57, wind: 1.69, offset: 186, side: 1},
    {id: 'petiole-left-outer', kind: 'stem', idle: 1.06, wind: 3.05, offset: 51, side: -1},
    {id: 'leaf-left-outer', kind: 'leaf', idle: 1.63, wind: 2.29, offset: 159, side: -1},
    {id: 'foliage-inner', kind: 'leaf', idle: .30, wind: .78, offset: 264, side: -1},
  ],
  idleCycles: {stem: 1, leaf: 1, tip: 2, crown: 1},
  idlePhase: .36,
  left: [[670, .22], [1380, .73], [2210, 1], [3090, .44], [3900, -.12], [4300, .03]],
  right: [[760, .26], [1430, .69], [2220, .95], [3160, .48], [3970, -.13], [4350, .03]],
  gust: [[560, -.23], [1140, .63], [1760, 1.22], [2430, .94], [3100, .25], [3750, -.20], [4280, .04]],
  gustPower: {stem: 1.03, leaf: .95, tip: 1, crown: 1},
  flutter: {stem: .31, leaf: 1.45, tip: 1, crown: 1},
  flutterCycles: {stem: 1, leaf: 3, tip: 4, crown: 1},
  flutterCue: 810,
  traveling: {stem: 1.49, leaf: 1.18, tip: 1, crown: 1},
  travelingPhase: .82,
  special: {
    id: 'rosette-sway', fan: true, power: {stem: 1.05, leaf: .72, tip: 1, crown: 1},
    curve: [[610, -.23], [1240, .40], [2030, 1], [2710, .78], [3500, -.19], [4190, .07]],
  },
  settle: [[570, -.50], [1120, .38], [1750, -.21], [2490, .12], [3240, -.045], [4110, .014]],
  wilted: [[730, -.18], [1500, .42], [2380, .55], [3200, .26], [3950, -.07]],
};
