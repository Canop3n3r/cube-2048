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
import { bindWinTooltip } from './ui/winTooltip';
import { SfxEngine } from './audio/sfx';
import { WIN_TARGET_TOOLTIP } from './engine/win';
import { needsNewGameConfirm } from './engine/ux';

const app = document.querySelector<HTMLElement>('#app')!;
const canvasRoot = document.querySelector<HTMLElement>('#canvas-root')!;
const stickLeftHost = document.querySelector<HTMLElement>('#stick-left')!;
const stickRightHost = document.querySelector<HTMLElement>('#stick-right')!;
const scoreEl = document.querySelector<HTMLElement>('#score')!;
const bestEl = document.querySelector<HTMLElement>('#best')!;
const hintEl = document.querySelector<HTMLElement>('#control-hint')!;
const brandBtn = document.querySelector<HTMLButtonElement>('#hud-brand')!;
const winTooltipEl = document.querySelector<HTMLElement>('#win-tooltip')!;
const undoBtn = document.querySelector<HTMLButtonElement>('#btn-undo')!;
const newBtn = document.querySelector<HTMLButtonElement>('#btn-new')!;
const soundBtn = document.querySelector<HTMLButtonElement>('#btn-sound')!;
const winOverlay = document.querySelector<HTMLElement>('#overlay-win')!;
const loseOverlay = document.querySelector<HTMLElement>('#overlay-lose')!;
const newOverlay = document.querySelector<HTMLElement>('#overlay-new')!;
const keepBtn = document.querySelector<HTMLButtonElement>('#btn-keep')!;
const winNewBtn = document.querySelector<HTMLButtonElement>('#btn-win-new')!;
const loseNewBtn = document.querySelector<HTMLButtonElement>('#btn-lose-new')!;
const loseUndoBtn = document.querySelector<HTMLButtonElement>('#btn-lose-undo')!;
const newConfirmBtn = document.querySelector<HTMLButtonElement>('#btn-new-confirm')!;
const newCancelBtn = document.querySelector<HTMLButtonElement>('#btn-new-cancel')!;
const bootLoader = document.querySelector<HTMLElement>('#boot-loader');

const scene = new GameScene(canvasRoot);
const leftStick = new VirtualJoystick('left', stickLeftHost);
const rightStick = new VirtualJoystick('right', stickRightHost);
const keySpin = new KeyboardSpin();
const flicks = new FlickTracker();
const sfx = new SfxEngine();
const undo = new UndoStack(1);

let state: GameState = loadGame() ?? createNewGame(loadBest());
let moving = false;

function refreshHud(): void {
  scoreEl.textContent = String(state.score);
  bestEl.textContent = String(state.best);
  undoBtn.disabled = !undo.canUndo;
}

function refreshSoundBtn(): void {
  const muted = sfx.isMuted;
  soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  soundBtn.title = muted ? 'Unmute sound' : 'Mute sound';
  soundBtn.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
  // Compact labels so the row stays single-line on phones.
  soundBtn.textContent = muted ? 'Muted' : 'Sound';
  soundBtn.classList.toggle('muted', muted);
}

function refreshOverlays(): void {
  if (state.won && !state.keepPlaying) {
    winOverlay.classList.add('visible');
  } else {
    winOverlay.classList.remove('visible');
  }
  if (state.over) {
    loseOverlay.classList.add('visible');
    if (undo.canUndo) {
      loseUndoBtn.hidden = false;
    } else {
      loseUndoBtn.hidden = true;
    }
  } else {
    loseOverlay.classList.remove('visible');
    loseUndoBtn.hidden = true;
  }
}

function isNewGameConfirmVisible(): boolean {
  return newOverlay.classList.contains('visible');
}

function hideNewGameConfirm(): void {
  newOverlay.classList.remove('visible');
  keySpin.bind();
}

function showNewGameConfirm(): void {
  newOverlay.classList.add('visible');
  keySpin.unbind();
  scene.setOrientation(scene.getOrientation()); // Clear spin inertia without moving the cube.
}

function persist(): void {
  // Always read the *live* scene quat — never write a stale capture back.
  state = setOrientation(state, scene.getOrientation());
  saveGame(state);
}

function syncVisual(spawnIndex?: number | null): void {
  scene.setOrientation(state.orientation);
  scene.syncBoard(state.board, spawnIndex);
  refreshHud();
  refreshOverlays();
}

function unlockAudio(): void {
  sfx.unlock();
}

function bumpBlocked(axis: SignedAxis): void {
  sfx.playBlocked();
  scene.shakeBlocked(axis);
  app.classList.remove('shake');
  void app.offsetWidth;
  app.classList.add('shake');
  window.setTimeout(() => app.classList.remove('shake'), 280);
}

function runCompress(axis: SignedAxis): void {
  if (isNewGameConfirmVisible()) return;
  if (state.over) return;
  if (state.won && !state.keepPlaying) return;

  // Snapshot orientation only for axis mapping / engine state — never push it
  // back onto the live spinning scene (that caused the merge-while-spin lurch).
  state = setOrientation(state, scene.getOrientation());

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
  // Keep logical orientation current, but leave scene quat/omega alone.
  state = setOrientation(state, scene.getOrientation());
  moving = true;
  refreshHud();

  const plan = planMergeFx(merges, mergeTargetsFromSlides(slides));
  sfx.playSlide();
  if (plan.combo > 0) {
    // Lead with the biggest merge; combo shimmer rides along.
    sfx.playMerge(plan.maxMerged, plan.combo);
  }

  scene.animateCompress(
    fromBoard,
    slides,
    mergedBoard,
    finalBoard,
    spawnIndex,
    () => {
      moving = false;
      persist();
      refreshHud();
      refreshOverlays();
    },
    plan.combo > 0 ? plan : null,
  );
}

function onFlick(dx: number, dy: number): void {
  unlockAudio();
  const axis = screenVectorToLocalAxis(scene.getViewOrientation(), [dx, -dy, 0]);
  runCompress(axis);
}

function onArrowCompress(dir: ScreenDir): void {
  unlockAudio();
  // Allow holding WASD/QE spin while tapping arrows (same interrupt path as flicks).
  const axis = screenToLocalAxis(scene.getViewOrientation(), dir);
  runCompress(axis);
}

function refreshControlHint(forceDesktop = false): void {
  const desktop = forceDesktop || prefersDesktopControls();
  hintEl.textContent = desktop ? DESKTOP_HINT : TOUCH_HINT;
}

function doUndo(): void {
  unlockAudio();
  if (isNewGameConfirmVisible() || !undo.canUndo) return;
  scene.cancelTileAnim();
  const prev = undo.pop();
  if (!prev) return;
  state = prev;
  moving = false;
  syncVisual();
  persist();
}

function resetToNewGame(): void {
  unlockAudio();
  hideNewGameConfirm();
  const best = Math.max(state.best, loadBest());
  undo.clear();
  scene.cancelTileAnim();
  state = createNewGame(best);
  moving = false;
  syncVisual();
  persist();
}

function requestNewGame(): void {
  unlockAudio();
  if (needsNewGameConfirm(state, undo.canUndo)) {
    showNewGameConfirm();
    return;
  }
  resetToNewGame();
}

function hitTest(x: number, y: number): InputTarget {
  // Let the browser handle taps on the modal instead of capturing gameplay gestures.
  if (
    isNewGameConfirmVisible() ||
    winOverlay.classList.contains('visible') ||
    loseOverlay.classList.contains('visible')
  ) {
    return 'other';
  }
  if (hitRect(x, y, undoBtn) || hitRect(x, y, newBtn)) return 'other';
  if (hitRect(x, y, stickLeftHost, 10)) return 'left';
  if (hitRect(x, y, stickRightHost, 10)) return 'right';
  // HUD overlays the canvas — keep brand / sound / tooltip out of cube hit-testing
  // so mobile taps still synthesize clicks for the win-target tooltip.
  if (hitRect(x, y, brandBtn, 4)) return 'other';
  if (hitRect(x, y, soundBtn, 4)) return 'other';
  if (hitRect(x, y, winTooltipEl, 0)) return 'other';
  if (hitRect(x, y, canvasRoot, 0)) return 'cube';
  return 'other';
}

new MultiTouchRouter({
  hitTest,
  onDown: (id, x, y, target) => {
    unlockAudio();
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
refreshSoundBtn();
winTooltipEl.textContent = WIN_TARGET_TOOLTIP;
bindWinTooltip(brandBtn, winTooltipEl);

window.addEventListener(
  'keydown',
  (e) => {
    unlockAudio();
    if (e.key.startsWith('Arrow') || 'wasdqeWASDQE'.includes(e.key)) {
      refreshControlHint(true);
    }
  },
  { passive: true },
);
window.matchMedia('(pointer: coarse)').addEventListener('change', () => refreshControlHint());

soundBtn.addEventListener('click', () => {
  unlockAudio();
  sfx.toggleMuted();
  refreshSoundBtn();
});

undoBtn.addEventListener('click', doUndo);
newBtn.addEventListener('click', requestNewGame);
newConfirmBtn.addEventListener('click', resetToNewGame);
newCancelBtn.addEventListener('click', () => {
  unlockAudio();
  hideNewGameConfirm();
});
keepBtn.addEventListener('click', () => {
  unlockAudio();
  state = keepPlaying(state);
  persist();
  refreshOverlays();
});
winNewBtn.addEventListener('click', requestNewGame);
loseNewBtn.addEventListener('click', requestNewGame);
loseUndoBtn.addEventListener('click', () => {
  unlockAudio();
  doUndo();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isNewGameConfirmVisible()) {
    e.preventDefault();
    hideNewGameConfirm();
  }
});

function onResize(): void {
  scene.resize();
  leftStick.resize();
  rightStick.resize();
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', onResize);

syncVisual();
onResize();

// Mark boot complete so the static loader / timeout fallback hide.
(window as unknown as { __CUBE2048_BOOTED__?: boolean }).__CUBE2048_BOOTED__ = true;
document.body.classList.add('booted');
bootLoader?.classList.add('hidden');

let last = performance.now();
let persistClock = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (isNewGameConfirmVisible()) {
    scene.setStickRates(0, 0, 0);
  } else {
    const rates = combineRates(leftStick.rates(), rightStick.rates(), keySpin.rates());
    scene.setStickRates(rates.wx, rates.wy, rates.wz);
  }
  scene.update(dt);
  scene.render();

  persistClock += dt;
  if (persistClock > 1.2) {
    persistClock = 0;
    persist();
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
