/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import {
  KeyboardSpin,
  DESKTOP_HINT,
  TOUCH_HINT,
  bindArrowKeys,
} from '../src/input/keyboard';
import { MAX_RATE, applyResponse } from '../src/input/joysticks';
import { applyCompress, setOrientation } from '../src/engine/game';
import { emptyBoard, indexOf } from '../src/engine/grid';
import { IDENTITY } from '../src/engine/rotation';
import { integrateQuat, quatClone } from '../src/engine/quat';
import { screenToLocalAxis } from '../src/engine/rotation';
import type { GameState } from '../src/engine/types';

function fixedRng(values: number[]): () => number {
  let i = 0;
  return () => {
    const v = values[i % values.length]!;
    i++;
    return v;
  };
}

describe('KeyboardSpin', () => {
  it('maps W/S to pitch (wx), A/D to yaw (wy), Q/E to roll (wz)', () => {
    const spin = new KeyboardSpin();
    const full = applyResponse(1) * MAX_RATE;

    spin.setHeldForTest(['w']);
    expect(spin.rates()).toEqual({ wx: full, wy: 0, wz: 0 });

    spin.setHeldForTest(['s']);
    expect(spin.rates()).toEqual({ wx: -full, wy: 0, wz: 0 });

    spin.setHeldForTest(['d']);
    expect(spin.rates()).toEqual({ wx: 0, wy: full, wz: 0 });

    spin.setHeldForTest(['a']);
    expect(spin.rates()).toEqual({ wx: 0, wy: -full, wz: 0 });

    spin.setHeldForTest(['q']);
    expect(spin.rates()).toEqual({ wx: 0, wy: 0, wz: full });

    spin.setHeldForTest(['e']);
    expect(spin.rates()).toEqual({ wx: 0, wy: 0, wz: -full });
  });

  it('combines held keys across all 3 axes without face-snapping rates', () => {
    const spin = new KeyboardSpin();
    spin.setHeldForTest(['w', 'a', 'q']);
    const r = spin.rates();
    const full = applyResponse(1) * MAX_RATE;
    expect(r.wx).toBeCloseTo(full);
    expect(r.wy).toBeCloseTo(-full);
    expect(r.wz).toBeCloseTo(full);
  });

  it('cancels opposite keys on the same axis', () => {
    const spin = new KeyboardSpin();
    spin.setHeldForTest(['w', 's', 'a', 'd']);
    expect(spin.rates()).toEqual({ wx: 0, wy: 0, wz: 0 });
  });

  it('does not produce merge side-effects — only angular rates', () => {
    const spin = new KeyboardSpin();
    spin.setHeldForTest(['w', 'a', 's', 'd', 'q', 'e']);
    // W+S and A+D cancel; Q+E cancel → zero rates, never a compress axis.
    expect(spin.rates()).toEqual({ wx: 0, wy: 0, wz: 0 });
    spin.setHeldForTest(['w']);
    expect(Object.keys(spin.rates()).sort()).toEqual(['wx', 'wy', 'wz']);
  });
});

describe('bindArrowKeys', () => {
  it('fires Arrow compress callbacks and ignores WASD', () => {
    const dirs: string[] = [];
    const unbind = bindArrowKeys((d) => dirs.push(d));

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));

    expect(dirs).toEqual(['right', 'up']);
    unbind();
  });

  it('preventDefault on Arrow keys so the page does not scroll', () => {
    const unbind = bindArrowKeys(() => {});
    const ev = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    unbind();
  });
});

describe('arrow merge without orientation snap', () => {
  it('ArrowRight compress merges tiles and preserves free stick orientation', () => {
    const tilted = integrateQuat(IDENTITY, [0.25, -0.4, 0.15], 0.9);
    const state: GameState = {
      board: emptyBoard(),
      score: 0,
      best: 0,
      orientation: quatClone(tilted),
      won: false,
      keepPlaying: false,
      over: false,
    };
    state.board[indexOf(0, 0, 0)] = 2;
    state.board[indexOf(1, 0, 0)] = 2;

    const before = quatClone(state.orientation);
    const axis = screenToLocalAxis(before, 'right');
    const out = applyCompress(state, axis, fixedRng([0, 0]));
    expect(out.ok).toBe(true);
    expect(out.move?.merges).toContain(4);
    expect(out.state.orientation).toEqual(before);

    // Holding spin keys would only change rates — setOrientation keeps free quat.
    const kept = setOrientation(out.state, before);
    expect(kept.orientation).toEqual(before);
  });
});

describe('control hints', () => {
  it('exposes distinct desktop and touch copy', () => {
    expect(DESKTOP_HINT).toContain('WASD');
    expect(DESKTOP_HINT).toContain('Arrows');
    expect(TOUCH_HINT).toContain('Sticks');
    expect(TOUCH_HINT).toContain('Flick');
  });
});
