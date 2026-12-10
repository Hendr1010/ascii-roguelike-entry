// Boot and the one loop. The game is turn-based: a keypress acts, the world
// answers, the renderer paints. There is no animation loop — the frame only
// changes when the player does something.
//
// ?seed=N fixes the mountain. ?shot=start|play|return|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import {
  STATE_ENCOUNTER, STATE_OVER, chooseEncounter, createGame, generate, move,
} from './world.js';
import { ACTION_CHOICE, ACTION_MOVE, ACTION_NEW, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function bootGame(nextSeed) {
  const game = createGame(nextSeed);
  generate(game, createRandom(nextSeed));
  game.bestTurns = readBest();
  return game;
}

let game = bootGame(seed);

function announce(message) {
  status.textContent = message;
}

function afterAction() {
  if (game.state === STATE_OVER && game.outcome?.won) {
    const best = readBest();
    if (best === 0 || game.outcome.turns < best) saveBest(game.outcome.turns);
  }
  renderer.draw(game);
  announce(game.message);
}

function runShot(name) {
  stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  createInput(canvas, (action) => {
    if (action.type === ACTION_NEW) {
      game = bootGame(Math.floor(Math.random() * 4294967296));
      announce(`A new mountain. Seed ${game.seed}.`);
      afterAction();
      return;
    }
    if (action.type === ACTION_MOVE) {
      if (game.state === STATE_OVER) return;
      if (game.state === STATE_ENCOUNTER) return;
      move(game, action.dx, action.dy);
    } else if (action.type === ACTION_CHOICE) {
      if (game.state === STATE_ENCOUNTER) chooseEncounter(game, action.key);
    }
    afterAction();
  });
  announce(`When the Mountain Calls. Seed ${game.seed}. Move with arrows or WASD.`);
  renderer.draw(game);
}

if (shot) runShot(shot);
else runGame();
