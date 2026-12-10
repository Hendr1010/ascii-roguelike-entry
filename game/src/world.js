// The mountain: generation, movement, encounters, quests and the changed pass.
// No drawing and no browser in here: pure rules over a tile grid, so the
// screenshot stager and the live game share exactly the same code.
import {
  FOES, GEAR, MAP_H, MAP_W, PASSES, PLAYER, QUESTS,
  REGION_H, REGION_NAME, REGION_POS, REGION_W,
  ROCKFALL_PASS, SHORTCUTS,
} from './config.js';
import { int } from './random.js';

export const STATE_PLAY = 'play';
export const STATE_ENCOUNTER = 'encounter';
export const STATE_OVER = 'over';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function regionAt(x, y) {
  const c = Math.floor(x / REGION_W);
  const r = Math.floor(y / REGION_H);
  for (const [id, pos] of Object.entries(REGION_POS)) {
    if (pos[0] === r && pos[1] === c) return Number(id);
  }
  return 1;
}

function regionRect(id) {
  const [r, c] = REGION_POS[id];
  return { x0: c * REGION_W, y0: r * REGION_H, x1: c * REGION_W + REGION_W - 1, y1: r * REGION_H + REGION_H - 1 };
}

export function createGame(seed) {
  const questType = ['relic', 'curse', 'beast'][((seed % 3) + 3) % 3];
  const quest = QUESTS[questType];
  const game = {
    seed, questType, quest,
    map: [], enemies: [], items: [],
    player: { x: 10, y: 4, hp: PLAYER.maxHp, maxHp: PLAYER.maxHp, stam: PLAYER.maxStam, maxStam: PLAYER.maxStam },
    baseCamp: { x: 10, y: 4 },
    gear: [], herbs: 0,
    clueFound: false, clueDecoy: false,
    questDone: false, returnChanged: false,
    state: STATE_PLAY, encounter: null, bumpDir: [0, 0],
    outcome: null, turn: 0,
    log: [], message: '',
    stats: { foesBeaten: 0, foesDrivenOff: 0, gearFound: 0, regionsVisited: new Set([1]) },
    bestTurns: null,
  };
  return game;
}

// ---- generation -----------------------------------------------------------

function buildMap(game, random) {
  const map = [];
  for (let y = 0; y < MAP_H; y += 1) map.push(new Array(MAP_W).fill('#'));
  for (let id = 1; id <= 9; id += 1) {
    const { x0, y0, x1, y1 } = regionRect(id);
    for (let y = y0 + 1; y < y1; y += 1) {
      for (let x = x0 + 1; x < x1; x += 1) map[y][x] = '.';
    }
  }
  game.map = map;
  game.passTiles = {};
  for (const pass of PASSES) {
    const tiles = gapTiles(pass.a, pass.b, random);
    const ch = pass.hazard === 'bramble' ? '%' : pass.hazard === 'chasm' ? '=' : pass.hazard === 'ice' ? '*' : '.';
    for (const [x, y] of tiles) map[y][x] = ch;
    game.passTiles[`${pass.a}-${pass.b}`] = tiles;
  }
}

// The two tiles that pierce the shared wall between two neighbouring regions:
// the left/top region's wall tile and the right/bottom region's wall tile.
export function gapTiles(a, b, random) {
  const [ra, ca] = REGION_POS[a];
  const [rb, cb] = REGION_POS[b];
  if (ra === rb) {
    const leftC = Math.min(ca, cb);
    const rightC = Math.max(ca, cb);
    const gy = ra * REGION_H + 1 + Math.floor(random() * (REGION_H - 2));
    return [[leftC * REGION_W + REGION_W - 1, gy], [rightC * REGION_W, gy]];
  }
  const topR = Math.min(ra, rb);
  const botR = Math.max(ra, rb);
  const gx = ca * REGION_W + 1 + Math.floor(random() * (REGION_W - 2));
  return [[gx, topR * REGION_H + REGION_H - 1], [gx, botR * REGION_H]];
}

function freeTile(game, random, regionId, avoid) {
  const { x0, y0, x1, y1 } = regionRect(regionId);
  for (let tries = 0; tries < 200; tries += 1) {
    const x = int(random, x0 + 1, x1 - 1);
    const y = int(random, y0 + 1, y1 - 1);
    if (game.map[y][x] !== '.') continue;
    if (avoid && avoid.some(([ax, ay]) => ax === x && ay === y)) continue;
    if (game.items.some((it) => it.x === x && it.y === y)) continue;
    if (game.enemies.some((e) => e.x === x && e.y === y)) continue;
    if (game.player.x === x && game.player.y === y) continue;
    return [x, y];
  }
  return null;
}

function scatter(game, random, regionId, ch, count) {
  for (let i = 0; i < count; i += 1) {
    const t = freeTile(game, random, regionId);
    if (t) game.map[t[1]][t[0]] = ch;
  }
}

function placeItem(game, random, regionId, kind) {
  const t = freeTile(game, random, regionId);
  if (!t) return;
  const ch = kind === 'CLUE' || kind === 'DECOY' ? '?' : GEAR[kind].ch;
  game.items.push({ x: t[0], y: t[1], kind, ch });
}

function placeFoe(game, random, regionId, kind) {
  const t = freeTile(game, random, regionId);
  if (!t) return;
  const def = FOES[kind];
  game.enemies.push({ x: t[0], y: t[1], kind, ch: def.ch, name: def.name, hp: def.hp, maxHp: def.hp, dmg: def.dmg, dazed: 0 });
}

export function generate(game, random) {
  game.rng = random;
  buildMap(game, random);
  const { x, y } = game.baseCamp;
  game.map[y][x] = 'H';
  game.map[y - 1][x] = 'f'; // campfire above base camp
  // Region dressing, in trail order.
  scatter(game, random, 2, 't', 8); // pines
  scatter(game, random, 3, '^', 8); // scree
  scatter(game, random, 4, '*', 10); // ice field
  scatter(game, random, 5, '%', 8); // bramble
  // Chasm Cut: a river across the middle; only Rope lets you cross it.
  const rr = regionRect(6);
  for (let x = rr.x0 + 1; x < rr.x1; x += 1) game.map[rr.y0 + 4][x] = '=';
  scatter(game, random, 8, 'x', 6); // bones in the den
  // Gear, each in a region before the danger it opens.
  placeItem(game, random, 2, 'ROPE');
  placeItem(game, random, 3, 'TORCH');
  placeItem(game, random, 4, 'CRAMPONS');
  placeItem(game, random, 5, 'LANTERN');
  placeItem(game, random, 5, 'HERBS');
  placeItem(game, random, 6, 'RATIONS');
  placeItem(game, random, 7, 'RATIONS');
  placeItem(game, random, 8, 'HERBS');
  // The true clue stone, and two weathered decoys that lie.
  placeItem(game, random, 2, 'CLUE');
  placeItem(game, random, 4, 'DECOY');
  placeItem(game, random, 6, 'DECOY');
  // Quest target.
  if (game.questType === 'relic') {
    const t = freeTile(game, random, 9);
    if (t) game.items.push({ x: t[0], y: t[1], kind: 'RELIC', ch: '&' });
    const c = freeTile(game, random, 9);
    if (c) game.map[c[1]][c[0]] = 'A'; // summit cairn
  } else if (game.questType === 'curse') {
    const t = freeTile(game, random, 7);
    if (t) game.map[t[1]][t[0]] = 'M'; // the cursed monolith
  }
  // Foes.
  placeFoe(game, random, 2, 'goblin');
  placeFoe(game, random, 3, 'goblin');
  placeFoe(game, random, 4, 'wolf');
  placeFoe(game, random, 5, 'wolf');
  placeFoe(game, random, 5, 'goblin');
  placeFoe(game, random, 6, 'wolf');
  placeFoe(game, random, 7, 'goblin');
  if (game.questType === 'beast') {
    const t = freeTile(game, random, 8);
    if (t) {
      const def = FOES.beast;
      game.enemies.push({ x: t[0], y: t[1], kind: 'beast', ch: def.ch, name: def.name, hp: def.hp, maxHp: def.hp, dmg: def.dmg, dazed: 0 });
    }
  } else {
    placeFoe(game, random, 8, 'wolf');
  }
  if (game.questType === 'relic') placeFoe(game, random, 9, 'wolf');
  game.message = `NEW RUN — Seed ${game.seed} · Quest: ${game.quest.label}. Find the carved stone in Region 2.`;
  game.log.push(`The mountain calls. Seed ${game.seed}.`);
  game.log.push(`Quest: ${game.quest.label}.`);
}

// ---- queries --------------------------------------------------------------

export function tileAt(game, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return '#';
  return game.map[y][x];
}

export function hasGear(game, kind) {
  return game.gear.includes(kind);
}

export function foeAt(game, x, y) {
  return game.enemies.find((e) => e.x === x && e.y === y) ?? null;
}

export function itemAt(game, x, y) {
  return game.items.find((it) => it.x === x && it.y === y) ?? null;
}

function hazardNeed(game, ch) {
  if (ch === '=') return hasGear(game, 'ROPE') ? null : 'ROPE';
  if (ch === '%') return hasGear(game, 'TORCH') ? null : 'TORCH';
  return null;
}

// Can the player step on this tile with the given gear set (used by the
// autopilot's pathfinder; the live move() applies the same rules plus costs)?
export function canEnter(game, x, y, gear = game.gear) {
  const ch = tileAt(game, x, y);
  if (ch === '#' || ch === 'X' || ch === '^' || ch === 't' || ch === 'A') return false;
  if (ch === 'M') return false;
  if (ch === '=') return gear.includes('ROPE');
  if (ch === '%') return gear.includes('TORCH');
  return true;
}

export function enemyCanEnter(game, x, y) {
  const ch = tileAt(game, x, y);
  if (ch !== '.' && ch !== '*' && ch !== 'H' && ch !== 'f') return false;
  if (foeAt(game, x, y)) return false;
  if (itemAt(game, x, y)) return false;
  return true;
}

export function currentRegion(game) {
  return regionAt(game.player.x, game.player.y);
}

export function clueText(game) {
  if (!game.clueFound) return 'none yet — seek the carved stone (Region 2)';
  if (game.questType === 'relic') return `TRUE — the relic waits in Region 9, past the chasm`;
  if (game.questType === 'curse') return `TRUE — the curse stone stands in Region 7, needs TORCH flame`;
  return `TRUE — the beast dens in Region 8, past the dark`;
}

export function questStatus(game) {
  if (game.questDone) return game.returnChanged ? 'DONE — RETURN TO BASE CAMP (Region 1)' : 'DONE';
  return 'OPEN';
}

// ---- movement -------------------------------------------------------------

function log(game, text) {
  game.log.push(text);
  if (game.log.length > 40) game.log.shift();
  game.message = text;
}

function pickup(game) {
  const { x, y } = game.player;
  const item = itemAt(game, x, y);
  if (!item) return;
  game.items = game.items.filter((it) => it !== item);
  if (item.kind === 'CLUE') {
    game.clueFound = true;
    log(game, `TRUE CLUE: ${clueText(game)}.`);
    return;
  }
  if (item.kind === 'DECOY') {
    game.clueDecoy = true;
    log(game, 'A weathered stone claims Region 3. It feels wrong — a decoy.');
    return;
  }
  if (item.kind === 'RELIC') {
    game.questDone = true;
    log(game, 'You lift the SUN RELIC — it burns warm. The mountain groans...');
    triggerReturnChange(game);
    return;
  }
  if (item.kind === 'HERBS') {
    game.herbs += 1;
    game.stats.gearFound += 1;
    log(game, 'Picked up HERBS (+4 HP in a fight).');
    return;
  }
  if (item.kind === 'RATIONS') {
    game.player.stam = Math.min(game.player.maxStam, game.player.stam + 5);
    game.stats.gearFound += 1;
    log(game, 'Picked up RATIONS (+5 stamina).');
    return;
  }
  game.gear.push(item.kind);
  game.stats.gearFound += 1;
  const g = GEAR[item.kind];
  log(game, `Picked up ${g.name} — ${g.use}.`);
}

function endTurn(game) {
  game.turn += 1;
  if (game.turn % 5 === 0) game.player.stam = Math.min(game.player.maxStam, game.player.stam + 1);
  game.stats.regionsVisited.add(currentRegion(game));
  enemyTurn(game);
  if (game.returnChanged && game.player.x === game.baseCamp.x && game.player.y === game.baseCamp.y) {
    finishRun(game, true, null);
  }
}

function enemyTurn(game) {
  for (const foe of game.enemies) {
    if (foe.dazed > 0) { foe.dazed -= 1; continue; }
    const dx = game.player.x - foe.x;
    const dy = game.player.y - foe.y;
    const dist = Math.max(Math.abs(dx), Math.abs(dy));
    let step = null;
    if (dist <= 6 && dist > 1) {
      const options = [];
      if (dx !== 0) options.push([Math.sign(dx), 0]);
      if (dy !== 0) options.push([0, Math.sign(dy)]);
      if (dx !== 0 && dy !== 0) options.push([Math.sign(dx), Math.sign(dy)]);
      for (const [sx, sy] of options) {
        if (enemyCanEnter(game, foe.x + sx, foe.y + sy)) { step = [sx, sy]; break; }
      }
    } else if (dist > 6) {
      const [sx, sy] = DIRS[Math.floor(game.rng() * DIRS.length)];
      if (enemyCanEnter(game, foe.x + sx, foe.y + sy)) step = [sx, sy];
    }
    if (step) { foe.x += step[0]; foe.y += step[1]; }
  }
}

export function move(game, dx, dy) {
  if (game.state !== STATE_PLAY) return;
  const nx = game.player.x + dx;
  const ny = game.player.y + dy;
  const foe = foeAt(game, nx, ny);
  if (foe) {
    game.state = STATE_ENCOUNTER;
    game.encounter = { foe };
    game.bumpDir = [dx, dy];
    log(game, `A ${foe.name} bars the pass! Choose: strike, feint, gear, or retreat.`);
    return;
  }
  const ch = tileAt(game, nx, ny);
  if (ch === 'M') {
    if (hasGear(game, 'TORCH') && game.questType === 'curse' && !game.questDone) {
      game.questDone = true;
      log(game, 'TORCH flame breaks the STONE CURSE — the monolith cracks open!');
      triggerReturnChange(game);
    } else if (game.questType === 'curse') {
      log(game, 'The cursed monolith hums. It needs flame — bring a TORCH.');
    } else {
      log(game, 'An old monolith. The curse here broke long ago.');
    }
    endTurn(game);
    return;
  }
  if (!canEnter(game, nx, ny)) {
    const need = hazardNeed(game, ch);
    if (need) log(game, `Blocked: the way needs ${GEAR[need].name}.`);
    else if (ch === 'X') log(game, 'Blocked: rockfall. The old way is gone.');
    else log(game, 'Blocked: solid rock.');
    return;
  }
  // Hazard costs.
  if (ch === '*' && !hasGear(game, 'CRAMPONS')) {
    game.player.hp -= 1;
    game.player.stam = Math.max(0, game.player.stam - 2);
    log(game, 'You slip on the ice! -1 HP, -2 stamina.');
    if (game.player.hp <= 0) { finishRun(game, false, 'a slip on the ice'); return; }
  }
  if (ch === '%' && hasGear(game, 'TORCH')) {
    game.map[ny][nx] = '.';
    log(game, 'TORCH burns the bramble aside.');
  }
  game.player.x = nx;
  game.player.y = ny;
  pickup(game);
  if (game.state === STATE_OVER) return;
  endTurn(game);
}

// ---- encounters -----------------------------------------------------------

export function encounterOptions(game) {
  const foe = game.encounter.foe;
  const opts = [];
  opts.push({ key: '1', label: 'STRIKE', desc: `deal ${PLAYER.strike} dmg, foe strikes back (${foe.dmg} dmg if alive)`, ok: true });
  opts.push({ key: '2', label: 'FEINT', desc: 'cost 2 stamina — slip past, foe dazed 1 turn', ok: game.player.stam >= 2 });
  let gearOpt;
  if ((foe.kind === 'wolf' || foe.kind === 'beast') && hasGear(game, 'TORCH')) {
    gearOpt = { key: '3', label: 'TORCH', desc: 'drive it off with flame — foe flees, no fight', ok: true };
  } else if (foe.kind === 'goblin' && hasGear(game, 'ROPE')) {
    gearOpt = { key: '3', label: 'ROPE', desc: 'snare it — foe bound and left behind', ok: true };
  } else if (game.herbs > 0 && game.player.hp < game.player.maxHp) {
    gearOpt = { key: '3', label: 'HERBS', desc: `eat herbs now, +4 HP (${game.herbs} left)`, ok: true };
  } else {
    gearOpt = { key: '3', label: 'USE GEAR', desc: 'nothing you carry fits this foe', ok: false };
  }
  opts.push(gearOpt);
  opts.push({ key: '4', label: 'RETREAT', desc: 'step back — foe lands a free hit (1 dmg)', ok: true });
  return opts;
}

export function chooseEncounter(game, key) {
  if (game.state !== STATE_ENCOUNTER) return;
  const foe = game.encounter.foe;
  const opts = encounterOptions(game);
  const opt = opts.find((o) => o.key === key);
  if (!opt || !opt.ok) { log(game, 'That choice is not open to you.'); return; }
  if (key === '1') {
    foe.hp -= PLAYER.strike;
    if (foe.hp <= 0) {
      game.enemies = game.enemies.filter((e) => e !== foe);
      game.stats.foesBeaten += 1;
      log(game, `You strike down the ${foe.name}!`);
      if (foe.kind === 'beast' && game.questType === 'beast' && !game.questDone) {
        game.questDone = true;
        log(game, 'The GREY BEAST is driven out — the den is quiet. The mountain groans...');
        triggerReturnChange(game);
      }
      game.state = STATE_PLAY;
      game.encounter = null;
      endTurn(game);
      return;
    }
    game.player.hp -= foe.dmg;
    log(game, `You strike (${PLAYER.strike} dmg) — the ${foe.name} hits back (${foe.dmg} dmg). HP ${Math.max(0, game.player.hp)}/${game.player.maxHp}.`);
    if (game.player.hp <= 0) { finishRun(game, false, `the ${foe.name}`); return; }
    endTurn(game);
    return;
  }
  if (key === '2') {
    game.player.stam -= 2;
    foe.dazed = 1;
    const [bx, by] = game.bumpDir;
    const beyondX = foe.x + bx;
    const beyondY = foe.y + by;
    if (canEnter(game, beyondX, beyondY) && !foeAt(game, beyondX, beyondY)) {
      game.player.x = beyondX;
      game.player.y = beyondY;
      log(game, `Feint! You slip past the ${foe.name}. It stands dazed.`);
    } else {
      log(game, `Feint! The ${foe.name} is dazed — no way through, you hold your ground.`);
    }
    game.state = STATE_PLAY;
    game.encounter = null;
    pickup(game);
    endTurn(game);
    return;
  }
  if (key === '3') {
    if (opt.label === 'TORCH') {
      game.enemies = game.enemies.filter((e) => e !== foe);
      game.stats.foesDrivenOff += 1;
      log(game, `TORCH flame — the ${foe.name} flees into the dark!`);
      if (foe.kind === 'beast' && game.questType === 'beast' && !game.questDone) {
        game.questDone = true;
        log(game, 'The GREY BEAST is driven out — the den is quiet. The mountain groans...');
        triggerReturnChange(game);
      }
      game.state = STATE_PLAY;
      game.encounter = null;
      endTurn(game);
      return;
    }
    if (opt.label === 'ROPE') {
      game.enemies = game.enemies.filter((e) => e !== foe);
      log(game, 'ROPE snare — the goblin is bound and left behind.');
      game.state = STATE_PLAY;
      game.encounter = null;
      endTurn(game);
      return;
    }
    if (opt.label === 'HERBS') {
      game.herbs -= 1;
      game.player.hp = Math.min(game.player.maxHp, game.player.hp + 4);
      log(game, `Herbs eaten. HP ${game.player.hp}/${game.player.maxHp}. The ${foe.name} still bars the way.`);
      endTurn(game);
      return;
    }
  }
  if (key === '4') {
    const [bx, by] = game.bumpDir;
    const backX = game.player.x - bx;
    const backY = game.player.y - by;
    if (canEnter(game, backX, backY) && !foeAt(game, backX, backY)) {
      game.player.x = backX;
      game.player.y = backY;
    }
    game.player.hp -= 1;
    log(game, `You retreat — the ${foe.name} lands a free hit (1 dmg). HP ${Math.max(0, game.player.hp)}/${game.player.maxHp}.`);
    game.state = STATE_PLAY;
    game.encounter = null;
    if (game.player.hp <= 0) { finishRun(game, false, `the ${foe.name}`); return; }
    endTurn(game);
  }
}

// ---- the changed pass -----------------------------------------------------

export function triggerReturnChange(game) {
  if (game.returnChanged) return;
  game.returnChanged = true;
  // Rockfall blocks one pass behind you.
  const [ra, rb] = ROCKFALL_PASS[game.questType];
  const blocked = game.passTiles[`${ra}-${rb}`] ?? game.passTiles[`${rb}-${ra}`];
  if (blocked) for (const [x, y] of blocked) game.map[y][x] = 'X';
  // A new crack opens: a shortcut home.
  const [sa, sb] = SHORTCUTS[game.questType];
  const tiles = gapTiles(sa, sb, game.rng);
  for (const [x, y] of tiles) game.map[y][x] = '.';
  game.passTiles.shortcut = tiles;
  // Two wolves close in, and fog rolls over the pass.
  for (let i = 0; i < 2; i += 1) {
    const region = currentRegion(game);
    const t = freeTile(game, game.rng, region);
    if (t) {
      const def = FOES.wolf;
      game.enemies.push({ x: t[0], y: t[1], kind: 'wolf', ch: def.ch, name: def.name, hp: def.hp, maxHp: def.hp, dmg: def.dmg, dazed: 0 });
    }
  }
  log(game, '!!! THE PASS HAS CHANGED — rockfall blocks the old way, a new crack opens. RETURN TO BASE CAMP (Region 1) !!!');
}

// ---- run end --------------------------------------------------------------

export function finishRun(game, won, cause) {
  game.state = STATE_OVER;
  game.encounter = null;
  const stats = {
    turns: game.turn,
    regions: game.stats.regionsVisited.size,
    foes: game.stats.foesBeaten + game.stats.foesDrivenOff,
    gear: game.stats.gearFound,
  };
  game.outcome = { won, cause, ...stats };
  if (won) log(game, `QUEST COMPLETE — you returned alive in ${game.turn} turns.`);
  else log(game, `SLAIN by ${cause}. The mountain keeps its secret.`);
}
