// Every tuning number, name and colour in one place. The screen is a fixed
// 104x36 character grid; the renderer paints it to a 1248x720 canvas, so no
// rule below depends on the window size.
export const COLS = 104;
export const ROWS = 36;
export const CELL_W = 12;
export const CELL_H = 20;

// The mountain pass: 60x24 tiles, nine regions in a winding snake.
// Region ids follow the trail: 1 Base Camp -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 -> 8 -> 9 Summit.
export const MAP_W = 60;
export const MAP_H = 24;
export const MAP_X = 2;
export const MAP_Y = 3;
export const REGION_W = 20;
export const REGION_H = 8;

// Region (row, col) on the 3x3 grid, in trail order.
export const REGION_POS = {
  1: [0, 0], 2: [0, 1], 3: [0, 2],
  4: [1, 2], 5: [1, 1], 6: [1, 0],
  7: [2, 0], 8: [2, 1], 9: [2, 2],
};
export const REGION_NAME = {
  1: 'Base Camp', 2: 'Pinewood', 3: 'Scree Slope',
  4: 'Ice Field', 5: 'Bramble Rise', 6: 'Chasm Cut',
  7: 'Old Shrine', 8: 'Beast Den', 9: 'The Summit',
};
// The trail's passes, in order. hazard: null | 'bramble' | 'chasm' | 'ice'.
// The gear that opens each gated pass is found in an earlier region.
export const PASSES = [
  { a: 1, b: 2, hazard: null },
  { a: 2, b: 3, hazard: null },
  { a: 3, b: 4, hazard: 'bramble' },
  { a: 4, b: 5, hazard: null },
  { a: 5, b: 6, hazard: 'chasm' },
  { a: 6, b: 7, hazard: 'ice' },
  { a: 7, b: 8, hazard: null },
  { a: 8, b: 9, hazard: null },
];
// Vertical neighbours that are NOT on the trail. One of them cracks open as a
// shortcut on the return journey, depending on the quest.
export const SHORTCUTS = { relic: [9, 4], beast: [8, 5], curse: [6, 1] };
// The pass the rockfall blocks on the return journey (never on the way home).
export const ROCKFALL_PASS = { relic: [8, 9], beast: [7, 8], curse: [5, 6] };

export const PLAYER = { maxHp: 12, maxStam: 10, strike: 2 };

export const GEAR = {
  ROPE: { ch: 'R', name: 'ROPE', use: 'cross chasms' },
  TORCH: { ch: 'T', name: 'TORCH', use: 'burn bramble, break curses, drive off beasts' },
  CRAMPONS: { ch: 'C', name: 'CRAMPONS', use: 'walk ice without slipping' },
  LANTERN: { ch: 'L', name: 'LANTERN', use: 'see in the dark den' },
  HERBS: { ch: '+', name: 'HERBS', use: '+4 HP in a fight' },
  RATIONS: { ch: 'o', name: 'RATIONS', use: '+5 stamina' },
};

export const QUESTS = {
  relic: { label: 'RECOVER THE SUN RELIC', targetRegion: 9, targetCh: '&', verb: 'Take the Sun Relic in Region 9' },
  curse: { label: 'BREAK THE STONE CURSE', targetRegion: 7, targetCh: 'M', verb: 'Break the curse at the Old Shrine (needs TORCH)' },
  beast: { label: 'DRIVE OUT THE GREY BEAST', targetRegion: 8, targetCh: 'B', verb: 'Drive out the beast in Region 8' },
};

export const FOES = {
  goblin: { ch: 'g', name: 'RIDGE GOBLIN', hp: 3, dmg: 1 },
  wolf: { ch: 'w', name: 'SNOW WOLF', hp: 4, dmg: 2 },
  beast: { ch: 'B', name: 'THE GREY BEAST', hp: 6, dmg: 3 },
};

export const TILE_COLOR = {
  '#': '#5a6b7c', '.': '#8a97a8', H: '#c9a86a', f: '#ff9f43',
  t: '#4ade80', '^': '#9aa7b8', '*': '#a5d8ff', '%': '#4ade80',
  '=': '#3b82f6', X: '#f97316', '?': '#c9a86a', '&': '#ffd75e',
  M: '#d8b4fe', A: '#c9a86a', x: '#7d6b52', o: '#4fc3f7',
  R: '#4fc3f7', T: '#ff9f43', C: '#4fc3f7', L: '#ffd75e', '+': '#7ee081',
  g: '#7ee081', w: '#e5534b', B: '#ff6b6b', '@': '#ffd75e',
};
export const TILE_BG = {
  '#': '#1a2230', X: '#2a1a10', '=': '#0e1e3a', '*': '#12233a',
};
export const PALETTE = {
  bg: '#0d1117', panel: '#131a26', border: '#2a3648', title: '#ffd75e',
  text: '#dbe4ee', muted: '#8b93a3', danger: '#e5534b', good: '#7ee081',
  accent: '#4fc3f7', warn: '#ff9f43', dim: '#3a4556',
};
export const FONT = '16px "DejaVu Sans Mono", monospace';
export const BEST_KEY = 'mountain-calls.best-turns';
