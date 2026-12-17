import type { ScreenDir } from '../engine/types';

export type GestureHandlers = {
  onSwipe: (dir: ScreenDir) => void;
  onOrbitStart: () => void;
  onOrbitMove: (dx: number, dy: number) => void;
  onOrbitEnd: () => void;
};

/**
 * Distinguish quick swipes (move+roll) from hold-and-drag (free orbit).
 *
 * Heuristic:
 * - If pointer moves past swipe threshold quickly → swipe
 * - If held longer than holdMs before significant move, or moves slowly while held → orbit
 */
export class GestureController {
  private readonly el: HTMLElement;
  private readonly handlers: GestureHandlers;

  private active = false;
  private pointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private lastY = 0;
  private startTime = 0;
  private mode: 'undecided' | 'swipe' | 'orbit' = 'undecided';
  private holdTimer: number | null = null;

  private readonly swipeDist = 36;
  private readonly holdMs = 140;
  private readonly orbitGain = 0.0055;

  constructor(el: HTMLElement, handlers: GestureHandlers) {
    this.el = el;
    this.handlers = handlers;
    this.onDown = this.onDown.bind(this);
    this.onMove = this.onMove.bind(this);
    this.onUp = this.onUp.bind(this);
    this.el.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  dispose(): void {
    this.el.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    this.clearHold();
  }

  private clearHold(): void {
    if (this.holdTimer != null) {
      window.clearTimeout(this.holdTimer);
      this.holdTimer = null;
    }
  }

  private onDown(e: PointerEvent): void {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.active) return;
    this.active = true;
    this.pointerId = e.pointerId;
    this.startX = this.lastX = e.clientX;
    this.startY = this.lastY = e.clientY;
    this.startTime = performance.now();
    this.mode = 'undecided';
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }

    this.clearHold();
    this.holdTimer = window.setTimeout(() => {
      if (this.active && this.mode === 'undecided') {
        this.mode = 'orbit';
        this.handlers.onOrbitStart();
      }
    }, this.holdMs);
  }

  private onMove(e: PointerEvent): void {
    if (!this.active || e.pointerId !== this.pointerId) return;
    const x = e.clientX;
    const y = e.clientY;
    const totalDx = x - this.startX;
    const totalDy = y - this.startY;
    const dist = Math.hypot(totalDx, totalDy);
    const dt = performance.now() - this.startTime;

    if (this.mode === 'undecided') {
      if (dist > this.swipeDist) {
        const speed = dist / Math.max(dt, 1);
        // Fast flick → swipe; slow drag → orbit
        if (speed > 0.35 || dt < this.holdMs + 40) {
          this.mode = 'swipe';
          this.clearHold();
        } else {
          this.mode = 'orbit';
          this.clearHold();
          this.handlers.onOrbitStart();
        }
      }
    }

    if (this.mode === 'orbit') {
      const dx = x - this.lastX;
      const dy = y - this.lastY;
      this.handlers.onOrbitMove(dx * this.orbitGain, dy * this.orbitGain);
    }

    this.lastX = x;
    this.lastY = y;
  }

  private onUp(e: PointerEvent): void {
    if (!this.active || e.pointerId !== this.pointerId) return;
    this.clearHold();

    const totalDx = e.clientX - this.startX;
    const totalDy = e.clientY - this.startY;
    const dist = Math.hypot(totalDx, totalDy);
    const mode = this.mode;

    this.active = false;
    this.pointerId = null;

    if (mode === 'orbit') {
      this.handlers.onOrbitEnd();
      return;
    }

    if (mode === 'swipe' || (mode === 'undecided' && dist >= this.swipeDist)) {
      const dir = dominantDir(totalDx, totalDy);
      if (dir) this.handlers.onSwipe(dir);
    }
  }
}

function dominantDir(dx: number, dy: number): ScreenDir | null {
  if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return null;
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx > 0 ? 'right' : 'left';
  }
  return dy > 0 ? 'down' : 'up';
}

export function bindKeyboard(onSwipe: (dir: ScreenDir) => void): () => void {
  const map: Record<string, ScreenDir> = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
    a: 'left',
    d: 'right',
    w: 'up',
    s: 'down',
    A: 'left',
    D: 'right',
    W: 'up',
    S: 'down',
  };
  const handler = (e: KeyboardEvent) => {
    const dir = map[e.key];
    if (!dir) return;
    e.preventDefault();
    onSwipe(dir);
  };
  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}
