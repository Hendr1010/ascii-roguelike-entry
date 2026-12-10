// Keyboard input: arrows/WASD/HJKL move (one key, one turn), 1-4 choose in an
// encounter, R starts a new mountain. Held keys do nothing extra — this is a
// turn-based game, so a press between two frames is never lost or doubled.
export const ACTION_MOVE = 'move';
export const ACTION_CHOICE = 'choice';
export const ACTION_NEW = 'new';

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
};
const CHOICES = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4']);

export function createInput(target, onAction) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (MOVES[event.code]) {
      event.preventDefault();
      onAction({ type: ACTION_MOVE, dx: MOVES[event.code][0], dy: MOVES[event.code][1] });
    } else if (CHOICES.has(event.code)) {
      event.preventDefault();
      onAction({ type: ACTION_CHOICE, key: event.code.replace('Digit', '').replace('Numpad', '') });
    } else if (event.code === 'KeyR') {
      event.preventDefault();
      onAction({ type: ACTION_NEW });
    }
  });
  target.addEventListener('pointerdown', () => {
    onAction({ type: ACTION_NEW });
  });
}
