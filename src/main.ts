import './styles.css';
import {
  UndoStack,
  applySwipe,
  createNewGame,
  keepPlaying,
  setOrientation,
} from './engine/game';
import { snapToNearestOrientation } from './engine/rotation';
import type { GameState, ScreenDir } from './engine/types';
import { GameScene } from './render/scene';
import { GestureController, bindKeyboard } from './input/gestures';
import { loadBest, loadGame, saveGame } from './ui/storage';

const app = document.querySelector<HTMLElement>('#app')!;
const canvasRoot = document.querySelector<HTMLElement>('#canvas-root')!;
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
const undo = new UndoStack(1);

let state: GameState = loadGame() ?? createNewGame(loadBest());
let busy = false;
let shownWin = false;

function refreshHud(): void {
  scoreEl.textContent = String(state.score);
  bestEl.textContent = String(state.best);
  undoBtn.disabled = !undo.canUndo || busy;
}

function refreshOverlays(): void {
  const showWin = state.won && !state.keepPlaying && !shownWin;
  // Show win once when first reached
  if (state.won && !state.keepPlaying) {
    winOverlay.classList.add('visible');
  } else {
    winOverlay.classList.remove('visible');
  }
  void showWin;

  if (state.over) {
    loseOverlay.classList.add('visible');
  } else {
    loseOverlay.classList.remove('visible');
  }
}

function persist(): void {
  saveGame(state);
}

function syncVisual(spawnIndex?: number | null): void {
  scene.setOrientationImmediate(state.orientation);
  scene.syncBoard(state.board, spawnIndex);
  refreshHud();
  refreshOverlays();
}

function bumpBlocked(): void {
  app.classList.remove('shake');
  void app.offsetWidth;
  app.classList.add('shake');
  window.setTimeout(() => app.classList.remove('shake'), 300);
}

function doSwipe(dir: ScreenDir): void {
  if (busy) return;
  if (state.over) return;
  if (state.won && !state.keepPlaying) return;

  const prev = state;
  const out = applySwipe(state, dir);
  if (!out.ok) {
    bumpBlocked();
    return;
  }

  undo.push(prev);
  busy = true;
  refreshHud();

  const fromBoard = prev.board;
  const mergedBoard = out.move?.board ?? out.state.board;
  const finalBoard = out.state.board;
  const slides = out.move?.slides ?? [];
  const spawnIndex = out.spawn?.index ?? null;

  scene.animateMove(
    fromBoard,
    slides,
    mergedBoard,
    finalBoard,
    spawnIndex,
    prev.orientation,
    out.state.orientation,
    () => {
      state = out.state;
      busy = false;
      persist();
      refreshHud();
      refreshOverlays();
    },
  );

  // Optimistically update logical state after starting animation
  state = out.state;
}

function doUndo(): void {
  if (busy || !undo.canUndo) return;
  const prev = undo.pop();
  if (!prev) return;
  state = prev;
  shownWin = state.won && state.keepPlaying;
  syncVisual();
  persist();
}

function doNewGame(): void {
  const best = Math.max(state.best, loadBest());
  undo.clear();
  state = createNewGame(best);
  shownWin = false;
  busy = false;
  syncVisual();
  persist();
}

function onOrbitEnd(): void {
  const m = scene.getVisualOrientationMatrix();
  const snapped = snapToNearestOrientation(m);
  state = setOrientation(state, snapped);
  scene.snapOrbit(snapped);
  persist();
}

new GestureController(canvasRoot, {
  onSwipe: doSwipe,
  onOrbitStart: () => {
    /* visual only */
  },
  onOrbitMove: (dx, dy) => {
    if (busy) return;
    scene.orbitDrag(dx, dy);
  },
  onOrbitEnd,
});

bindKeyboard(doSwipe);

undoBtn.addEventListener('click', doUndo);
newBtn.addEventListener('click', doNewGame);
keepBtn.addEventListener('click', () => {
  state = keepPlaying(state);
  shownWin = true;
  persist();
  refreshOverlays();
});
winNewBtn.addEventListener('click', doNewGame);
loseNewBtn.addEventListener('click', doNewGame);

window.addEventListener('resize', () => scene.resize());
window.addEventListener('orientationchange', () => scene.resize());

// Prevent iOS rubber-band / pinch
document.addEventListener(
  'touchmove',
  (e) => {
    e.preventDefault();
  },
  { passive: false },
);

syncVisual();

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  scene.update(dt);
  scene.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Register service worker when available (PWA)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env?.BASE_URL ?? '/cube-2048/'}sw.js`).catch(() => {
      /* optional */
    });
  });
}
