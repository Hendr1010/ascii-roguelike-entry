// Drawing only: the game state in, pixels out. Everything is first composed
// into a 104x36 character grid (map, side panel, banners, modals), then painted
// cell by cell onto the canvas, so the layout reads the same at any size.
import {
  CELL_H, CELL_W, COLS, FONT, GEAR, MAP_H, MAP_W, MAP_X, MAP_Y,
  PALETTE, REGION_NAME, ROWS, TILE_BG, TILE_COLOR,
} from './config.js';
import {
  STATE_ENCOUNTER, STATE_OVER, clueText, currentRegion, encounterOptions, questStatus,
} from './world.js';

const PANEL_X = 64;
const PANEL_W = 39;

function blankGrid() {
  const grid = [];
  for (let y = 0; y < ROWS; y += 1) {
    const row = [];
    for (let x = 0; x < COLS; x += 1) row.push({ ch: ' ', fg: PALETTE.text, bg: PALETTE.bg });
    grid.push(row);
  }
  return grid;
}

function wrap(text, width) {
  const words = text.split(' ');
  const lines = [''];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last.length + (last ? 1 : 0) + word.length <= width) lines[lines.length - 1] = last ? `${last} ${word}` : word;
    else lines.push(word);
  }
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  canvas.width = COLS * CELL_W;
  canvas.height = ROWS * CELL_H;

  function put(grid, x, y, text, fg = PALETTE.text, bg = PALETTE.bg) {
    if (y < 0 || y >= ROWS) return;
    for (let i = 0; i < text.length && x + i < COLS; i += 1) {
      if (x + i < 0) continue;
      grid[y][x + i] = { ch: text[i], fg, bg };
    }
  }

  function fillRect(grid, x0, y0, x1, y1, bg) {
    for (let y = Math.max(0, y0); y <= Math.min(ROWS - 1, y1); y += 1) {
      for (let x = Math.max(0, x0); x <= Math.min(COLS - 1, x1); x += 1) grid[y][x].bg = bg;
    }
  }

  function box(grid, x0, y0, x1, y1, fg, bg) {
    fillRect(grid, x0, y0, x1, y1, bg);
    // Clear the interior characters too: the box sits over the map, and a
    // stale tile glyph would otherwise show through the empty space.
    for (let y = y0 + 1; y < y1; y += 1) {
      for (let x = x0 + 1; x < x1; x += 1) grid[y][x].ch = ' ';
    }
    for (let x = x0; x <= x1; x += 1) {
      grid[y0][x] = { ch: '-', fg, bg };
      grid[y1][x] = { ch: '-', fg, bg };
    }
    for (let y = y0; y <= y1; y += 1) {
      grid[y][x0] = { ch: '|', fg, bg };
      grid[y][x1] = { ch: '|', fg, bg };
    }
    grid[y0][x0] = { ch: '+', fg, bg };
    grid[y0][x1] = { ch: '+', fg, bg };
    grid[y1][x0] = { ch: '+', fg, bg };
    grid[y1][x1] = { ch: '+', fg, bg };
  }

  function visible(game, x, y) {
    const dx = Math.abs(x - game.player.x);
    const dy = Math.abs(y - game.player.y);
    const dist = Math.max(dx, dy);
    const region = currentRegion(game);
    if (region === 8 && !game.gear.includes('LANTERN') && dist > 4) return 'hidden';
    if (game.returnChanged && dist > 6) return 'dim';
    return 'seen';
  }

  function drawMap(grid, game) {
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        const vis = visible(game, x, y);
        const gx = MAP_X + x;
        const gy = MAP_Y + y;
        if (vis === 'hidden') {
          grid[gy][gx] = { ch: ' ', fg: PALETTE.bg, bg: '#05070a' };
          continue;
        }
        let ch = game.map[y][x];
        let fg = TILE_COLOR[ch] ?? PALETTE.text;
        let bg = TILE_BG[ch] ?? PALETTE.bg;
        const item = game.items.find((it) => it.x === x && it.y === y);
        if (item) {
          ch = item.ch;
          fg = item.kind === 'CLUE' || item.kind === 'DECOY' ? '#c9a86a' : item.kind === 'RELIC' ? '#ffd75e' : (GEAR[item.kind] ? '#4fc3f7' : '#ffd75e');
        }
        const foe = game.enemies.find((e) => e.x === x && e.y === y);
        if (foe) { ch = foe.ch; fg = TILE_COLOR[foe.ch] ?? PALETTE.danger; }
        if (game.player.x === x && game.player.y === y) { ch = '@'; fg = '#ffd75e'; bg = '#3a2f10'; }
        if (vis === 'dim') fg = PALETTE.dim;
        grid[gy][gx] = { ch, fg, bg };
      }
    }
  }

  function drawPanel(grid, game) {
    fillRect(grid, PANEL_X, MAP_Y, PANEL_X + PANEL_W - 1, MAP_Y + MAP_H - 1, PALETTE.panel);
    let y = MAP_Y;
    const px = PANEL_X + 1;
    const w = PANEL_W - 2;
    const line = (text, fg = PALETTE.text, bg = PALETTE.panel) => {
      for (const part of wrap(text, w)) {
        if (y > MAP_Y + MAP_H - 1) return;
        put(grid, px, y, part, fg, bg);
        y += 1;
      }
    };
    put(grid, px, y, `SEED ${game.seed}  ·  TURN ${game.turn}`, PALETTE.title, PALETTE.panel); y += 1;
    const region = currentRegion(game);
    put(grid, px, y, `REGION ${region} / 9 — ${REGION_NAME[region].toUpperCase()}`, PALETTE.accent, PALETTE.panel); y += 1;
    line(`QUEST: ${game.quest.label}`);
    line(game.quest.verb, PALETTE.muted);
    line(`STATUS: ${questStatus(game)}`, game.questDone ? PALETTE.good : PALETTE.text);
    line(`CLUE: ${clueText(game)}`, game.clueFound ? PALETTE.good : PALETTE.muted);
    const gearNames = game.gear.map((g) => GEAR[g].name);
    line(`GEAR: ${gearNames.length ? gearNames.join(' · ') : '— none yet —'}`, PALETTE.accent);
    if (game.herbs > 0) line(`HERBS x${game.herbs}  (use in a fight)`, PALETTE.good);
    put(grid, px, y, `HP ${game.player.hp}/${game.player.maxHp}    STAM ${game.player.stam}/${game.player.maxStam}`, game.player.hp <= 4 ? PALETTE.danger : PALETTE.text, PALETTE.panel); y += 1;
    put(grid, px, y, '-'.repeat(w), PALETTE.border, PALETTE.panel); y += 1;
    line('LEGEND', PALETTE.muted);
    line('@ you   g goblin  w wolf  B beast', PALETTE.muted);
    line('& relic  ? stone  R rope  T torch', PALETTE.muted);
    line('= chasm  * ice  % bramble  X rockfall', PALETTE.muted);
    put(grid, px, y, '-'.repeat(w), PALETTE.border, PALETTE.panel); y += 1;
    line('LOG', PALETTE.muted);
    for (const entry of game.log.slice(-3)) line(`> ${entry}`, PALETTE.muted);
  }

  function drawBars(grid, game) {
    fillRect(grid, 0, 0, COLS - 1, 0, PALETTE.panel);
    put(grid, 1, 0, 'WHEN THE MOUNTAIN CALLS', PALETTE.title, PALETTE.panel);
    put(grid, 26, 0, '— an ASCII roguelike: nine regions, one @, one quest', PALETTE.muted, PALETTE.panel);
    const seedText = `SEED ${game.seed}`;
    put(grid, COLS - 1 - seedText.length, 0, seedText, PALETTE.title, PALETTE.panel);
    const region = currentRegion(game);
    const hpBar = '#'.repeat(game.player.hp) + '-'.repeat(Math.max(0, game.player.maxHp - game.player.hp));
    put(grid, 1, 1, `HP [${hpBar}] ${game.player.hp}/${game.player.maxHp}`, game.player.hp <= 4 ? PALETTE.danger : PALETTE.text);
    put(grid, 26, 1, `STAM ${game.player.stam}/${game.player.maxStam}`, PALETTE.text);
    put(grid, 40, 1, `TURN ${game.turn}`, PALETTE.text);
    put(grid, 52, 1, `REGION ${region}/9 ${REGION_NAME[region].toUpperCase()}`, PALETTE.accent);
    if (game.returnChanged) {
      fillRect(grid, 0, 2, COLS - 1, 2, '#2a1a10');
      put(grid, 1, 2, '!!! THE PASS HAS CHANGED — rockfall blocks the old way — RETURN TO BASE CAMP (Region 1) !!!', PALETTE.warn, '#2a1a10');
    }
  }

  function drawBottom(grid, game) {
    const msg = game.message || '';
    const msgLines = wrap(msg, COLS - 4);
    put(grid, 2, 27, msgLines[0] ?? '', game.returnChanged ? PALETTE.warn : PALETTE.text);
    if (msgLines[1]) put(grid, 2, 28, msgLines[1], game.returnChanged ? PALETTE.warn : PALETTE.text);
    put(grid, 2, 29, 'Move: arrows / WASD / HJKL — one key, one turn. Bump a foe to fight. Bump ? to read a stone.', PALETTE.muted);
    put(grid, 2, 30, 'Gear: ROPE crosses chasms · TORCH burns bramble · CRAMPONS grip ice · LANTERN lights the dark.', PALETTE.muted);
    put(grid, 2, 32, 'Death ends the run. Finish the quest, then walk home to Base Camp (H).', PALETTE.muted);
    put(grid, 2, 34, 'HOW TO WIN: find gear, follow the TRUE clue, settle the quest, return alive.', PALETTE.good);
    put(grid, 2, 35, 'CREDITS: all ASCII art original — Hendr1010 · no external assets · vanilla JS', PALETTE.muted);
  }

  function drawEncounter(grid, game) {
    const foe = game.encounter.foe;
    const x0 = 6, x1 = 57, y0 = 6, y1 = 20;
    box(grid, x0, y0, x1, y1, PALETTE.danger, '#1c1214');
    const inner = x1 - x0 - 2;
    put(grid, x0 + 2, y0 + 1, `A ${foe.name} BARS THE PASS!`, PALETTE.danger, '#1c1214');
    put(grid, x0 + 2, y0 + 2, `Foe: ${foe.name}   HP ${foe.hp}/${foe.maxHp}`, PALETTE.text, '#1c1214');
    put(grid, x0 + 2, y0 + 3, `You: HP ${game.player.hp}/${game.player.maxHp}   STAM ${game.player.stam}/${game.player.maxStam}`, PALETTE.text, '#1c1214');
    let y = y0 + 5;
    for (const opt of encounterOptions(game)) {
      const head = `[${opt.key}] ${opt.label} — `;
      const lines = wrap(head + opt.desc, inner);
      for (const part of lines) {
        if (y >= y1 - 1) break;
        put(grid, x0 + 2, y, part, opt.ok ? PALETTE.text : PALETTE.dim, '#1c1214');
        y += 1;
      }
    }
    put(grid, x0 + 2, y1 - 1, 'Press 1-4. The choice is yours.', PALETTE.title, '#1c1214');
  }

  function drawOutcome(grid, game) {
    const o = game.outcome;
    const x0 = 8, x1 = 61, y0 = 7, y1 = 24;
    box(grid, x0, y0, x1, y1, o.won ? PALETTE.good : PALETTE.danger, '#141a14');
    const inner = x1 - x0 - 2;
    const title = o.won ? 'QUEST COMPLETE — YOU RETURNED ALIVE' : 'THE MOUNTAIN KEEPS YOU';
    put(grid, x0 + 2, y0 + 2, title, o.won ? PALETTE.good : PALETTE.danger, '#141a14');
    const cause = o.won
      ? `${game.quest.label} — settled, and the walk home survived.`
      : `SLAIN by ${o.cause}. The mountain keeps its secret.`;
    for (const [i, part] of wrap(cause, inner).entries()) put(grid, x0 + 2, y0 + 4 + i, part, PALETTE.text, '#141a14');
    put(grid, x0 + 2, y0 + 7, `OUTCOME: ${o.won ? 'QUEST COMPLETE — returned to Base Camp' : 'DEAD — run over'}`, PALETTE.title, '#141a14');
    put(grid, x0 + 2, y0 + 9, `Seed ${game.seed}  ·  Turns ${o.turns}  ·  Regions visited ${o.regions}/9`, PALETTE.text, '#141a14');
    put(grid, x0 + 2, y0 + 10, `Foes beaten or driven off: ${o.foes}  ·  Gear found: ${o.gear}`, PALETTE.text, '#141a14');
    put(grid, x0 + 2, y0 + 11, `Quest: ${game.quest.label} — ${o.won ? 'SETTLED' : game.questDone ? 'settled, but the walk home failed' : 'UNFINISHED'}`, PALETTE.text, '#141a14');
    put(grid, x0 + 2, y0 + 13, 'Press R for a new mountain (new seed).', PALETTE.muted, '#141a14');
    put(grid, x0 + 2, y0 + 15, 'CREDITS: ASCII art original — Hendr1010', PALETTE.muted, '#141a14');
  }

  function draw(game) {
    const grid = blankGrid();
    drawBars(grid, game);
    drawMap(grid, game);
    drawPanel(grid, game);
    drawBottom(grid, game);
    if (game.state === STATE_ENCOUNTER) drawEncounter(grid, game);
    if (game.state === STATE_OVER) drawOutcome(grid, game);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.bg;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.font = FONT;
    context.textBaseline = 'alphabetic';
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const cell = grid[y][x];
        if (cell.bg !== PALETTE.bg) {
          context.fillStyle = cell.bg;
          context.fillRect(x * CELL_W, y * CELL_H, CELL_W, CELL_H);
        }
        if (cell.ch !== ' ') {
          context.fillStyle = cell.fg;
          context.fillText(cell.ch, x * CELL_W + 1, y * CELL_H + 16);
        }
      }
    }
  }

  return { draw };
}
