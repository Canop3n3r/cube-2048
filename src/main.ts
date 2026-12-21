import './styles.css';
import {
  UndoStack,
  applyCompress,
  createNewGame,
  keepPlaying,
  setOrientation,
} from './engine/game';
import { screenToLocalAxis, screenVectorToLocalAxis } from './engine/rotation';
import { mergeTargetsFromSlides, planMergeFx } from './engine/mergeFx';
import type { GameState, ScreenDir, SignedAxis } from './engine/types';
import { GameScene } from './render/scene';
import { VirtualJoystick, combineRates } from './input/joysticks';
import { FlickTracker } from './input/flick';
import {
  KeyboardSpin,
  bindArrowKeys,
  prefersDesktopControls,
  DESKTOP_HINT,
  TOUCH_HINT,
} from './input/keyboard';
import { hitRect, MultiTouchRouter, type InputTarget } from './input/touch';
import { loadBest, loadGame, saveGame } from './ui/storage';

const app = document.querySelector<HTMLElement>('#app')!;
const canvasRoot = document.querySelector<HTMLElement>('#canvas-root')!;
const stickLeftHost = document.querySelector<HTMLElement>('#stick-left')!;
const stickRightHost = document.querySelector<HTMLElement>('#stick-right')!;
const scoreEl = document.querySelector<HTMLElement>('#score')!;
const bestEl = document.querySelector<HTMLElement>('#best')!;
const hintEl = document.querySelector<HTMLElement>('#control-hint')!;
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
const keySpin = new KeyboardSpin();
const flicks = new FlickTracker();
const undo = new UndoStack(1);

let state: GameState = loadGame() ?? createNewGame(loadBest());
let moving = false;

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
  state = setOrientation(state, scene.getOrientation());
  saveGame(state);
}

function syncVisual(spawnIndex?: number | null): void {
  scene.setOrientation(state.orientation);
  scene.syncBoard(state.board, spawnIndex);
  refreshHud();
  refreshOverlays();
}

function bumpBlocked(axis: SignedAxis): void {
  scene.shakeBlocked(axis);
  app.classList.remove('shake');
  void app.offsetWidth;
  app.classList.add('shake');
  window.setTimeout(() => app.classList.remove('shake'), 280);
}

function runCompress(axis: SignedAxis): void {
  if (state.over) return;
  if (state.won && !state.keepPlaying) return;

  // Capture free orientation from sticks — swipe must never mutate it.
  const stickOrientation = scene.getOrientation();
  state = setOrientation(state, stickOrientation);

  const prev = state;
  const out = applyCompress(state, axis);
  if (!out.ok) {
    bumpBlocked(axis);
    return;
  }

  undo.push(prev);

  const fromBoard = prev.board;
  const mergedBoard = out.move?.board ?? out.state.board;
  const finalBoard = out.state.board;
  const slides = out.move?.slides ?? [];
  const spawnIndex = out.spawn?.index ?? null;
  const merges = out.move?.merges ?? [];

  // Interrupt prior tile slide so rapid swipes stay silky; merge VFX keeps playing.
  if (moving) scene.cancelTileAnim();

  state = out.state;
  // Keep the exact free quat the sticks left — no post-swipe snap.
  state = setOrientation(state, stickOrientation);
  scene.setOrientation(stickOrientation);
  moving = true;
  refreshHud();

  const plan = planMergeFx(merges, mergeTargetsFromSlides(slides));

  scene.animateCompress(
    fromBoard,
    slides,
    mergedBoard,
    finalBoard,
    spawnIndex,
    () => {
      // Re-assert orientation unchanged after the tile animation finishes.
      state = setOrientation(state, stickOrientation);
      scene.setOrientation(stickOrientation);
      moving = false;
      persist();
      refreshHud();
      refreshOverlays();
    },
    plan.combo > 0 ? plan : null,
  );
}

function onFlick(dx: number, dy: number): void {
  state = setOrientation(state, scene.getOrientation());
  const axis = screenVectorToLocalAxis(state.orientation, [dx, -dy, 0]);
  runCompress(axis);
}

function onArrowCompress(dir: ScreenDir): void {
  // Allow holding WASD/QE spin while tapping arrows (same interrupt path as flicks).
  state = setOrientation(state, scene.getOrientation());
  const axis = screenToLocalAxis(state.orientation, dir);
  runCompress(axis);
}

function refreshControlHint(forceDesktop = false): void {
  const desktop = forceDesktop || prefersDesktopControls();
  hintEl.textContent = desktop ? DESKTOP_HINT : TOUCH_HINT;
}

function doUndo(): void {
  if (!undo.canUndo) return;
  scene.cancelTileAnim();
  const prev = undo.pop();
  if (!prev) return;
  state = prev;
  moving = false;
  syncVisual();
  persist();
}

function doNewGame(): void {
  const best = Math.max(state.best, loadBest());
  undo.clear();
  scene.cancelTileAnim();
  state = createNewGame(best);
  moving = false;
  syncVisual();
  persist();
}

function hitTest(x: number, y: number): InputTarget {
  if (hitRect(x, y, stickLeftHost, 10)) return 'left';
  if (hitRect(x, y, stickRightHost, 10)) return 'right';
  if (hitRect(x, y, canvasRoot, 0)) return 'cube';
  return 'other';
}

new MultiTouchRouter({
  hitTest,
  onDown: (id, x, y, target) => {
    if (target === 'left') leftStick.begin(id, x, y);
    else if (target === 'right') rightStick.begin(id, x, y);
    else if (target === 'cube') flicks.down(id, x, y);
  },
  onMove: (id, x, y, target) => {
    if (target === 'left') leftStick.move(id, x, y);
    else if (target === 'right') rightStick.move(id, x, y);
    else if (target === 'cube') flicks.move(id, x, y);
  },
  onUp: (id, x, y, target) => {
    if (target === 'left') leftStick.end(id);
    else if (target === 'right') rightStick.end(id);
    else if (target === 'cube') {
      const flick = flicks.up(id, x, y);
      if (flick) onFlick(flick.dx, flick.dy);
    }
  },
});

keySpin.bind();
bindArrowKeys(onArrowCompress);
refreshControlHint();
// First keyboard use on a touch laptop → switch to the desktop hint.
window.addEventListener(
  'keydown',
  (e) => {
    if (e.key.startsWith('Arrow') || 'wasdqeWASDQE'.includes(e.key)) {
      refreshControlHint(true);
    }
  },
  { passive: true },
);
window.matchMedia('(pointer: coarse)').addEventListener('change', () => refreshControlHint());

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

syncVisual();
onResize();

let last = performance.now();
let persistClock = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  const rates = combineRates(leftStick.rates(), rightStick.rates(), keySpin.rates());
  scene.setStickRates(rates.wx, rates.wy, rates.wz);
  scene.update(dt);
  scene.render();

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
