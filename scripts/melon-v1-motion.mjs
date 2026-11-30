export const geometry = {
  width: 704, height: 470, origin: [96, 61],
  care: {canX: 0, canHeight: 164, bagX: -50, bagHeight: 218, lightY: 31},
};

export const style = {
  // The root, load-bearing vine, peduncle and fruit are intentionally absent.
  parts: [
    {id: 'vine-left', kind: 'stem', idle: .72, wind: 1.7, offset: 45, side: -1},
    {id: 'vine-left-upper', kind: 'stem', idle: .54, wind: 1.45, offset: 76, side: -1},
    {id: 'vine-upper', kind: 'stem', idle: .72, wind: 1.85, offset: 96, side: 1},
    {id: 'vine-right', kind: 'stem', idle: .56, wind: 1.25, offset: 135, side: 1},
    {id: 'leaf-foreground', kind: 'leaf', idle: 1.18, wind: 2.65, offset: 130, side: -1},
    {id: 'leaf-left-lower', kind: 'leaf', idle: 1.48, wind: 3.15, offset: 153, side: -1},
    {id: 'leaf-left-side', kind: 'leaf', idle: 1.46, wind: 2.95, offset: 186, side: -1},
    {id: 'leaf-left-upper', kind: 'leaf', idle: 1.32, wind: 2.6, offset: 216, side: -1},
    {id: 'leaf-upper', kind: 'leaf', idle: 1.65, wind: 3.2, offset: 238, side: 1},
    {id: 'leaf-fruit-rear', kind: 'leaf', idle: .35, wind: .65, offset: 252, side: 1},
    {id: 'leaf-right', kind: 'leaf', idle: 1.52, wind: 2.9, offset: 278, side: 1},
    {id: 'flower-main', kind: 'tip', idle: .79, wind: 1.7, offset: 303, side: 1},
    {id: 'flower-left', kind: 'tip', idle: .72, wind: 1.65, offset: 315, side: -1},
    {id: 'tendril-upper', kind: 'tip', idle: .73, wind: 1.6, offset: 326, side: 1},
    {id: 'tendril-right', kind: 'tip', idle: .65, wind: 1.4, offset: 346, side: 1},
  ],
  idleCycles: {stem: 1, leaf: 1, tip: 2, crown: 1},
  idlePhase: .65,
  left: [[650, .16], [1400, .69], [2190, 1.02], [3130, .49], [4070, -.08]],
  right: [[790, .23], [1540, .80], [2350, 1.05], [3250, .50], [4170, -.10]],
  gust: [[590, -.23], [1180, .65], [1880, 1.32], [2580, .86], [3290, -.30], [4210, .10]],
  gustPower: {stem: 1.08, leaf: .99, tip: .93, crown: 1},
  flutter: {stem: .27, leaf: 1.43, tip: 1.70, crown: 1},
  flutterCycles: {stem: 1, leaf: 2, tip: 3, crown: 1},
  flutterCue: 830,
  traveling: {stem: 1.58, leaf: 1.38, tip: 1.22, crown: 1},
  travelingPhase: 1.01,
  special: {
    id: 'vine-sway', power: {stem: 1.15, leaf: .91, tip: .84, crown: 1},
    curve: [[560, -.24], [1240, .43], [2020, 1.04], [2700, .66], [3410, -.27], [4220, .05]],
  },
  settle: [[590, -.48], [1220, .36], [1830, -.22], [2550, .12], [3420, -.052], [4190, .015]],
  wilted: [[710, -.10], [1520, .47], [2530, .35], [3800, -.09]],
};
