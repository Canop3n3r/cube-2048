import { applyResponse, MAX_RATE, type JoystickRates } from './joysticks';
import type { ScreenDir } from '../engine/types';

const SPIN_KEYS = new Set(['w', 'a', 's', 'd', 'q', 'e']);

const ARROW_MAP: Record<string, ScreenDir> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

/**
 * Desktop keyboard spin: WASD pitch/yaw + Q/E roll.
 * Emits the same world angular rates as the virtual joysticks so inertia matches.
 *
 * W/S → pitch (screen X) · A/D → yaw (screen Y) · Q/E → roll (screen Z)
 */
export class KeyboardSpin {
  private readonly held = new Set<string>();
  private bound = false;

  private readonly onDown = (e: KeyboardEvent): void => {
    const key = normalizeSpinKey(e.key);
    if (!key || !SPIN_KEYS.has(key)) return;
    if (e.repeat) return;
    e.preventDefault();
    this.held.add(key);
  };

  private readonly onUp = (e: KeyboardEvent): void => {
    const key = normalizeSpinKey(e.key);
    if (!key || !SPIN_KEYS.has(key)) return;
    e.preventDefault();
    this.held.delete(key);
  };

  private readonly onBlur = (): void => {
    this.held.clear();
  };

  bind(): void {
    if (this.bound) return;
    this.bound = true;
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
    window.addEventListener('blur', this.onBlur);
  }

  unbind(): void {
    if (!this.bound) return;
    this.bound = false;
    window.removeEventListener('keydown', this.onDown);
    window.removeEventListener('keyup', this.onUp);
    window.removeEventListener('blur', this.onBlur);
    this.held.clear();
  }

  /** Test helper: mark keys held without DOM events. */
  setHeldForTest(keys: string[]): void {
    this.held.clear();
    for (const k of keys) {
      const n = normalizeSpinKey(k);
      if (n && SPIN_KEYS.has(n)) this.held.add(n);
    }
  }

  isHeld(key: string): boolean {
    const n = normalizeSpinKey(key);
    return n ? this.held.has(n) : false;
  }

  /** World angular velocity from currently held spin keys (rad/s). */
  rates(): JoystickRates {
    const pitch = (this.held.has('w') ? 1 : 0) + (this.held.has('s') ? -1 : 0);
    const yaw = (this.held.has('d') ? 1 : 0) + (this.held.has('a') ? -1 : 0);
    // Q = roll left (positive Z), E = roll right (negative Z) — matches right-stick feel.
    const roll = (this.held.has('q') ? 1 : 0) + (this.held.has('e') ? -1 : 0);
    return {
      wx: applyResponse(clampUnit(pitch)) * MAX_RATE,
      wy: applyResponse(clampUnit(yaw)) * MAX_RATE,
      wz: applyResponse(clampUnit(roll)) * MAX_RATE,
    };
  }
}

/**
 * Arrow keys only compress/merge. WASD is intentionally excluded.
 * Always preventDefault on arrows so the page never scrolls.
 */
export function bindArrowKeys(onDir: (dir: ScreenDir) => void): () => void {
  const handler = (e: KeyboardEvent) => {
    const dir = ARROW_MAP[e.key];
    if (!dir) return;
    e.preventDefault();
    if (e.repeat) return;
    onDir(dir);
  };
  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}

/** True when the device is better suited to desktop keyboard hints. */
export function prefersDesktopControls(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  // Coarse pointer (typical phone) → stick/flick hint; otherwise keyboard hint.
  return !window.matchMedia('(pointer: coarse)').matches;
}

export const DESKTOP_HINT = 'WASD / Q E spin · Arrows merge';
export const TOUCH_HINT = 'Sticks spin · Flick cube to merge';

function normalizeSpinKey(key: string): string | null {
  if (key.length === 1) return key.toLowerCase();
  return null;
}

function clampUnit(v: number): number {
  return Math.max(-1, Math.min(1, v));
}
