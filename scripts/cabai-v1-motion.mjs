export const geometry = {
  width: 704, height: 680, origin: [96, 53],
  care: {canX: -10, canHeight: 177, bagX: 24, bagHeight: 122, lightY: 38},
};

function hangingFruit(id, idle, wind, offset, careDelay) {
  return {id, kind: 'fruit', idle, wind, offset, windDirection: -1, side: -1,
    careDelay, careStrength: 0, pettingStrength: .32};
}

export const style = {
  parts: [
    {id: 'trunk-middle', kind: 'stem', idle: .43, wind: .92, offset: 20, side: 1},
    {id: 'trunk-upper', kind: 'stem', idle: .82, wind: 1.85, offset: 64, side: 1},
    {id: 'branch-left-upper', kind: 'stem', idle: .85, wind: 1.66, offset: 87, side: -1},
    {id: 'branch-left-lower', kind: 'stem', idle: .67, wind: 1.23, offset: 129, side: -1},
    {id: 'branch-right-upper', kind: 'stem', idle: .92, wind: 1.83, offset: 111, side: 1},
    {id: 'branch-right-lower', kind: 'stem', idle: .64, wind: 1.12, offset: 152, side: 1},
    {id: 'leaf-left-wing', kind: 'leaf', idle: 1.33, wind: 2.51, offset: 158, side: -1, careStrength: 0},
    {id: 'leaf-left-low', kind: 'leaf', idle: 1.06, wind: 2.16, offset: 182, side: -1, careStrength: 0},
    {id: 'leaf-left-base', kind: 'leaf', idle: .91, wind: 1.84, offset: 207, side: -1, careStrength: 0},
    {id: 'leaf-right-wing', kind: 'leaf', idle: 1.46, wind: 2.54, offset: 190, side: 1, careStrength: 0},
    {id: 'leaf-right-low', kind: 'leaf', idle: 1.11, wind: 2.19, offset: 233, side: 1, careStrength: 0},
    {id: 'leaf-crown', kind: 'leaf', idle: 1.44, wind: 2.71, offset: 129, side: 1},
    {id: 'leaf-center', kind: 'leaf', idle: .60, wind: 1.16, offset: 182, side: -1, careStrength: 0, pettingStrength: 0},
    // These offsets lag each supporting branch by 160–235 ms during directional wind.
    hangingFruit('fruit-01', 1.02, 2.63, 248, 198),
    hangingFruit('fruit-02', 1.26, 3.29, 306, 245),
    hangingFruit('fruit-03', 1.08, 3.06, 345, 271),
    hangingFruit('fruit-04', 1.49, 3.91, 341, 254),
    hangingFruit('fruit-05', 1.24, 3.49, 297, 227),
    hangingFruit('fruit-06', 1.41, 4.09, 375, 289),
  ],
  idleCycles: {stem: 1, leaf: 1, fruit: 1},
  idlePhase: .52,
  left: [[670, .17], [1290, .77], [2070, 1], [2890, .36], [3500, -.17]],
  right: [[670, .19], [1370, .68], [2180, 1.06], [2940, .52], [3640, -.13]],
  gust: [[500, -.19], [1040, .57], [1690, 1.22], [2300, .79], [3030, -.45], [3730, .17]],
  gustPower: {stem: 1.08, leaf: .95, fruit: 1.03},
  flutter: {stem: .25, leaf: 1.39, fruit: .38},
  flutterCycles: {stem: 1, leaf: 3, fruit: 1},
  flutterCue: 835,
  traveling: {stem: 1.18, leaf: 1.12, fruit: .92},
  travelingCycles: {stem: 1, leaf: 1, fruit: 1},
  travelingPhase: .53,
  special: {
    id: 'fruit-sway', power: {stem: 1.15, leaf: .71, fruit: 1.14},
    curve: [[640, -.12], [1050, .37], [1530, .98], [2040, .73], [2720, .15], [3240, -.18], [3830, .045]],
    fruitCurve: [[740, .07], [1300, .35], [1930, 1], [2530, .48], [3140, -.66], [3670, .33], [4110, -.10], [4460, .025]],
  },
  settle: [[500, -.55], [1050, .31], [1690, -.19], [2340, .10], [3240, -.037]],
  fruitSettle: [[590, -.47], [1240, .46], [1920, -.33], [2570, .23], [3200, -.13], [3940, .043]],
  wilted: [[700, -.13], [1500, .43], [2410, .36], [3140, .11], [3810, -.06]],
};
