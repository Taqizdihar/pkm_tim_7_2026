export const geometry = {
  width: 704, height: 400, origin: [96, 69],
  care: {canX: -4, canHeight: 186, bagX: -22, bagHeight: 234, lightY: 23},
};

export const style = {
  // The soil, basal vine and complete fruit support share a fixed coordinate system.
  parts: [
    {id: 'vine-left', kind: 'stem', idle: .56, wind: 1.20, offset: 36, side: -1},
    {id: 'vine-left-upper', kind: 'stem', idle: .83, wind: 2.10, offset: 93, side: -1},
    {id: 'vine-upper', kind: 'stem', idle: 1.01, wind: 2.40, offset: 176, side: 1},
    {id: 'vine-right', kind: 'stem', idle: .65, wind: 1.61, offset: 281, side: 1},
    {id: 'leaf-left', kind: 'leaf', idle: 1.25, wind: 2.40, offset: 110, side: -1},
    {id: 'leaf-foreground', kind: 'leaf', idle: .92, wind: 1.80, offset: 147, side: -1},
    {id: 'leaf-left-upper', kind: 'leaf', idle: 1.53, wind: 3.05, offset: 197, side: -1},
    {id: 'leaf-upper', kind: 'leaf', idle: 1.80, wind: 3.50, offset: 248, side: -1},
    {id: 'leaf-upper-right', kind: 'leaf', idle: 1.56, wind: 3.09, offset: 301, side: 1},
    {id: 'leaf-right', kind: 'leaf', idle: 1.48, wind: 2.75, offset: 359, side: 1},
    {id: 'leaf-right-foreground', kind: 'leaf', idle: .96, wind: 1.87, offset: 402, side: 1},
    {id: 'flower-main', kind: 'tip', idle: .66, wind: 1.40, offset: 204, side: -1},
    {id: 'flower-left', kind: 'tip', idle: .67, wind: 1.35, offset: 226, side: -1},
    {id: 'tendril-upper', kind: 'tip', idle: .56, wind: 1.47, offset: 329, side: 1},
    {id: 'tendril-right', kind: 'tip', idle: .52, wind: 1.20, offset: 457, side: 1},
  ],
  idleCycles: {stem: 1, leaf: 1, tip: 1},
  idlePhase: .36,
  left: [[530, .19], [1200, .61], [2110, 1], [2910, .66], [3760, -.09], [4270, .03]],
  right: [[670, .24], [1390, .74], [2210, .95], [3180, .42], [3820, -.09], [4350, .025]],
  gust: [[590, -.19], [1110, .57], [1670, 1.33], [2410, .90], [3160, -.30], [4060, .045]],
  gustPower: {stem: .96, leaf: 1.08, tip: .88},
  flutter: {stem: .27, leaf: 1.52, tip: 1.37},
  flutterCycles: {stem: 1, leaf: 3, tip: 3},
  flutterCue: 790,
  traveling: {stem: 1.25, leaf: 1.15, tip: 1.03},
  travelingCycles: {stem: 1, leaf: 1, tip: 2},
  travelingPhase: .53,
  special: {
    id: 'vine-sway', power: {stem: 1.15, leaf: .91, tip: .94},
    curve: [[480, -.12], [980, .34], [1710, .96], [2440, .71], [3170, -.35], [3850, .13], [4290, -.025]],
  },
  settle: [[490, -.48], [1010, .42], [1690, -.24], [2380, .14], [3090, -.053], [3970, .015]],
  wilted: [[620, -.14], [1380, .45], [2230, .40], [3120, .17], [3820, -.08]],
};
