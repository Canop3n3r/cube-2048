import './styles.css';
import {
  UndoStack,
  applyCompress,
  applyScreenCompress,
  createNewGame,
  keepPlaying,
  setOrientation,
} from './engine/game';
import {
  flickImpulseAxis,
  screenVectorToLocalAxis,
} from './engine/rotation';
import type { GameState, ScreenDir } from './engine/types';
import { GameScene } from './render/scene';
import { VirtualJoystick, combineStickRates } from './input/joysticks';
import { FlickController, bindKeyboard } from './input/flick';
import { loadBest, loadGame, saveGame } from './ui/storage';

const app = document.querySelector<HTMLElement>('#app')!;
const canvasRoot = document.querySelector<HTMLElement>('#canvas-root')!;
const stickLeftHost = document.querySelector<HTMLElement>('#stick-left')!;
const stickRightHost = document.querySelector<HTMLElement>('#stick-right')!;
const scoreEl = document.querySelector<HTMLElement>('#score')!;
const bestEl = document.querySelector<HTMLElement>('#best')!;
const undoBtn = document.querySelector<HTMLButtonElement>('#btn-undo')!;
const newBtn = document.querySelector<HTMLButtonElement>('#btn-new')!;
const winOverlay = document.querySelector<HTMLElement>('#overlay-win')!;
const loseOverlay = document.querySelector<HTMLElement>('#overlay-lose')!;
const keepBtn = document.querySelector<HTMLButtonElement>('#btn-keep')!;
const winNewBtn = document.querySelector<HTMLButtonElement>('#btn-win-new')!;
const loseNewBtn = document.querySelector<HTMLButtonElement>('#btn-lose-new')!;

const scene = new GameScene(canvasRoot);
const leftStick = new VirtualJoystick('left', stickLeftHost);
const rightStick = new VirtualJoystick('right', stickRightHost);
const undo = new UndoStack(1);

let state: GameState = loadGame() ?? createNewGame(loadBest());
/** Soft lock only to avoid overlapping board mutations mid-apply; joysticks never block. */
let compressing = false;

function refreshHud(): void {
  scoreEl.textContent = String(state.score);
  bestEl.textContent = String(state.best);
  undoBtn.disabled = !undo.canUndo;
}

function refreshOverlays(): void {
  if (state.won && !state.keepPlaying) {
    winOverlay.classList.add('visible');
  } else {
    winOverlay.classList.remove('visible');
  }
  if (state.over) {
    loseOverlay.classList.add('visible');
  } else {
    loseOverlay.classList.remove('visible');
  }
}

function persist(): void {
  // Keep free quaternion from the live scene
  state = setOrientation(state, scene.getOrientation());
  saveGame(state);
}

function syncVisual(spawnIndex?: number | null): void {
  scene.setOrientation(state.orientation);
  scene.syncBoard(state.board, spawnIndex);
  refreshHud();
  refreshOverlays();
}

function bumpBlocked(): void {
  app.classList.remove('shake');
  void app.offsetWidth;
  app.classList.add('shake');
  window.setTimeout(() => app.classList.remove('shake'), 240);
}

function runCompress(
  apply: () => ReturnType<typeof applyCompress>,
  impulse?: { axis: [number, number, number]; strength: number },
): void {
  if (state.over) return;
  if (state.won && !state.keepPlaying) return;

  // Sync live orientation into state before projecting / saving
  state = setOrientation(state, scene.getOrientation());

  const prev = state;
  const out = apply();
  if (!out.ok) {
    bumpBlocked();
    return;
  }

  undo.push(prev);
  if (impulse) {
    scene.addFlickImpulse(impulse.axis, impulse.strength);
  }

  const fromBoard = prev.board;
  const mergedBoard = out.move?.board ?? out.state.board;
  const finalBoard = out.state.board;
  const slides = out.move?.slides ?? [];
  const spawnIndex = out.spawn?.index ?? null;

  // Apply logical state immediately so rapid flicks chain correctly
  state = out.state;
  compressing = true;
  refreshHud();

  scene.cancelTileAnim();
  scene.animateCompress(fromBoard, slides, mergedBoard, finalBoard, spawnIndex, () => {
    compressing = false;
    persist();
    refreshHud();
    refreshOverlays();
  });
  void compressing;
}

function onFlick(dx: number, dy: number, speed: number): void {
  state = setOrientation(state, scene.getOrientation());
  // Screen vector with Y flipped to world-up for axis projection
  const axis = screenVectorToLocalAxis(state.orientation, [dx, -dy, 0]);
  const impulse = flickImpulseAxis(dx, dy);
  const strength = Math.min(2.8, 0.55 + speed * 18);

  runCompress(() => applyCompress(state, axis), impulse ? { axis: impulse, strength } : undefined);
}

function onKeyboard(dir: ScreenDir): void {
  runCompress(() => applyScreenCompress(state, dir));
}

function doUndo(): void {
  if (!undo.canUndo) return;
  scene.cancelTileAnim();
  const prev = undo.pop();
  if (!prev) return;
  state = prev;
  compressing = false;
  syncVisual();
  persist();
}

function doNewGame(): void {
  const best = Math.max(state.best, loadBest());
  undo.clear();
  scene.cancelTileAnim();
  state = createNewGame(best);
  compressing = false;
  syncVisual();
  persist();
}

new FlickController(canvasRoot, { onFlick });
bindKeyboard(onKeyboard);

undoBtn.addEventListener('click', doUndo);
newBtn.addEventListener('click', doNewGame);
keepBtn.addEventListener('click', () => {
  state = keepPlaying(state);
  persist();
  refreshOverlays();
});
winNewBtn.addEventListener('click', doNewGame);
loseNewBtn.addEventListener('click', doNewGame);

function onResize(): void {
  scene.resize();
  leftStick.resize();
  rightStick.resize();
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', onResize);

document.addEventListener(
  'touchmove',
  (e) => {
    e.preventDefault();
  },
  { passive: false },
);

syncVisual();
onResize();

let last = performance.now();
let persistClock = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  const rates = combineStickRates(leftStick.rates(), rightStick.rates());
  scene.setStickRates(rates.wx, rates.wy, rates.wz);
  scene.update(dt);
  scene.render();

  // Periodically persist free orientation while spinning
  persistClock += dt;
  if (persistClock > 1.2) {
    persistClock = 0;
    state = setOrientation(state, scene.getOrientation());
    saveGame(state);
  }

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env?.BASE_URL ?? '/cube-2048/'}sw.js`)
      .catch(() => {
        /* optional */
      });
  });
}
