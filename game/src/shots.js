// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the
// real rules forward from a fresh seeded game: a BFS autopilot walks the real
// move() (gear pickups, clue stones, hazard costs, enemy turns included), so
// the frame is what a short real game looks like and the same seed always
// gives the same frame. No scene is drawn by hand.
import { MAP_H, MAP_W } from './config.js';
import {
  STATE_ENCOUNTER, canEnter, chooseEncounter, foeAt, move,
} from './world.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function key(x, y) { return `${x},${y}`; }

/** BFS from (sx, sy) to (tx, ty); with adjacent, stop on any tile next to it.
 *  With throughFoes, foe tiles count as enterable (stepping on one bumps the
 *  foe and opens an encounter, which the walker then resolves). */
function findPath(game, sx, sy, tx, ty, adjacent = false, throughFoes = false) {
  const seen = new Set([key(sx, sy)]);
  const queue = [[sx, sy, []]];
  const isGoal = (x, y) => (adjacent
    ? Math.abs(x - tx) + Math.abs(y - ty) === 1
    : x === tx && y === ty);
  if (isGoal(sx, sy)) return [];
  while (queue.length > 0) {
    const [x, y, path] = queue.shift();
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      if (seen.has(key(nx, ny))) continue;
      if (!canEnter(game, nx, ny)) continue;
      if (!throughFoes && foeAt(game, nx, ny)) continue;
      seen.add(key(nx, ny));
      const next = [...path, [dx, dy]];
      if (isGoal(nx, ny)) return next;
      queue.push([nx, ny, next]);
    }
  }
  return null;
}

/** Resolve an open encounter the autopilot way: slip past ordinary foes, fight the beast. */
function resolvePass(game) {
  let guard = 0;
  while (game.state === STATE_ENCOUNTER && guard < 12) {
    guard += 1;
    const foe = game.encounter.foe;
    if (foe.kind === 'beast') {
      if (game.player.hp <= 4 && game.herbs > 0) chooseEncounter(game, '3');
      else chooseEncounter(game, '1');
    } else if (game.player.stam >= 2) {
      chooseEncounter(game, '2');
    } else {
      chooseEncounter(game, '1');
    }
  }
}

/**
 * Walk to a tile (or next to it) through the real move(). Returns 'arrived',
 * 'encounter' (left open for the shot), 'blocked' or 'dead'.
 * maxSteps caps the walk; onEncounter 'pass' resolves fights, 'stop' leaves
 * the encounter open and returns at once.
 */
function walkTo(game, tx, ty, { adjacent = false, maxSteps = 600, onEncounter = 'pass' } = {}) {
  let steps = 0;
  let greedy = 0;
  while (steps < maxSteps) {
    if (game.state === 'over') return 'dead';
    if (game.state === STATE_ENCOUNTER) {
      if (onEncounter === 'stop') return 'encounter';
      resolvePass(game);
      continue;
    }
    const px = game.player.x;
    const py = game.player.y;
    const arrived = adjacent
      ? Math.abs(px - tx) + Math.abs(py - ty) === 1
      : px === tx && py === ty;
    if (arrived) return 'arrived';
    const path = findPath(game, px, py, tx, ty, adjacent)
      ?? findPath(game, px, py, tx, ty, adjacent, true);
    if (path && path.length > 0) {
      greedy = 0;
      const [dx, dy] = path[0];
      move(game, dx, dy);
      steps += 1;
      continue;
    }
    // No path (a foe camps the only way through): step greedily at the goal.
    greedy += 1;
    if (greedy > 12) return 'blocked';
    const dx = tx === px ? 0 : Math.sign(tx - px);
    const dy = ty === py ? 0 : Math.sign(ty - py);
    const step = Math.abs(tx - px) >= Math.abs(ty - py) ? [dx, 0] : [0, dy];
    move(game, step[0], step[1]);
    steps += 1;
  }
  return 'blocked';
}

function itemPos(game, kind) {
  const item = game.items.find((it) => it.kind === kind);
  return item ? [item.x, item.y] : null;
}

function nearestFoe(game, kind) {
  let best = null;
  let bestDist = Infinity;
  for (const foe of game.enemies) {
    if (kind && foe.kind !== kind) continue;
    const d = Math.abs(foe.x - game.player.x) + Math.abs(foe.y - game.player.y);
    if (d < bestDist) { bestDist = d; best = foe; }
  }
  return best;
}

/** Collect the clue and the early gear, in trail order. */
function gearUp(game) {
  for (const kind of ['CLUE', 'ROPE', 'TORCH', 'CRAMPONS', 'LANTERN']) {
    const pos = itemPos(game, kind);
    if (!pos) continue;
    walkTo(game, pos[0], pos[1]);
    if (game.state === 'over') return;
  }
}

function settleQuest(game) {
  if (game.questType === 'relic') {
    const pos = itemPos(game, 'RELIC');
    if (pos) walkTo(game, pos[0], pos[1]);
  } else if (game.questType === 'curse') {
    // Find the monolith tile and bump into it with the torch.
    let mx = -1;
    let my = -1;
    for (let y = 0; y < MAP_H && mx < 0; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        if (game.map[y][x] === 'M') { mx = x; my = y; break; }
      }
    }
    if (mx >= 0) {
      const res = walkTo(game, mx, my, { adjacent: true });
      if (res === 'arrived' && game.state !== 'over') {
        // Bump the monolith to break the curse (torch required).
        const dx = Math.sign(mx - game.player.x);
        const dy = Math.sign(my - game.player.y);
        move(game, Math.abs(mx - game.player.x) >= Math.abs(my - game.player.y) ? dx : 0,
          Math.abs(mx - game.player.x) >= Math.abs(my - game.player.y) ? 0 : dy);
      }
    }
  } else {
    const beast = nearestFoe(game, 'beast');
    if (beast) {
      // Bump the beast, then fight it until the quest settles. It moves every
      // turn, so re-fetch its position and only bump when exactly adjacent.
      let guard = 0;
      while (!game.questDone && game.state !== 'over' && guard < 30) {
        guard += 1;
        if (game.state === STATE_ENCOUNTER) { resolvePass(game); continue; }
        const b = nearestFoe(game, 'beast');
        if (!b) break;
        const dist = Math.abs(b.x - game.player.x) + Math.abs(b.y - game.player.y);
        if (dist === 1) {
          move(game, Math.sign(b.x - game.player.x), Math.sign(b.y - game.player.y));
        } else {
          const res = walkTo(game, b.x, b.y, { adjacent: true, maxSteps: 40 });
          if (res === 'blocked' || res === 'dead') break;
        }
      }
    }
  }
}

/** Set `game` (already generated) to the named scene and return nothing. */
export { walkTo, findPath };
export function stageShot(name, game) {
  if (name !== 'play' && name !== 'return' && name !== 'end') return;
  gearUp(game);
  if (game.state === 'over') return;
  if (name === 'play') {
    // Walk to the nearest wolf and bump it: the encounter menu stays open.
    // The wolf moves every turn, so re-fetch its position and only bump when
    // it is exactly one tile away.
    let guard = 0;
    while (guard < 6 && game.state !== 'over' && game.state !== STATE_ENCOUNTER) {
      guard += 1;
      const wolf = nearestFoe(game, 'wolf');
      if (!wolf) return;
      const dist = Math.abs(wolf.x - game.player.x) + Math.abs(wolf.y - game.player.y);
      if (dist === 1) {
        move(game, Math.sign(wolf.x - game.player.x), Math.sign(wolf.y - game.player.y));
        break;
      }
      const res = walkTo(game, wolf.x, wolf.y, { adjacent: true, onEncounter: 'stop', maxSteps: 40 });
      if (res === 'blocked' || res === 'dead') break;
    }
    return;
  }
  // return / end: settle the quest (the pass changes), then walk home.
  settleQuest(game);
  if (game.state === 'over') return;
  if (!game.returnChanged) return;
  if (name === 'return') {
    // Walk part of the way home: the changed pass is visible mid-journey.
    walkTo(game, game.baseCamp.x, game.baseCamp.y, { maxSteps: 9 });
    return;
  }
  // end: walk all the way home for the outcome screen.
  walkTo(game, game.baseCamp.x, game.baseCamp.y, { maxSteps: 900 });
}
