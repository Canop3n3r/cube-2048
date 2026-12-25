import { describe, expect, it } from 'vitest';
import {
  mergeTargetsFromSlides,
  mergeTierForValue,
  planMergeFx,
} from '../src/engine/mergeFx';
import { applyCompress, createNewGame, setOrientation } from '../src/engine/game';
import { emptyBoard, indexOf } from '../src/engine/grid';
import { IDENTITY } from '../src/engine/rotation';
import { integrateQuat, quatClone } from '../src/engine/quat';
import type { GameState } from '../src/engine/types';

function fixedRng(values: number[]): () => number {
  let i = 0;
  return () => {
    const v = values[i % values.length]!;
    i++;
    return v;
  };
}

describe('mergeTierForValue', () => {
  it('maps values to escalating tiers', () => {
    expect(mergeTierForValue(4)).toBe(1);
    expect(mergeTierForValue(8)).toBe(2);
    expect(mergeTierForValue(16)).toBe(2);
    expect(mergeTierForValue(32)).toBe(3);
    expect(mergeTierForValue(64)).toBe(3);
    expect(mergeTierForValue(128)).toBe(4);
    expect(mergeTierForValue(256)).toBe(4);
    expect(mergeTierForValue(512)).toBe(4);
    expect(mergeTierForValue(1024)).toBe(5);
    expect(mergeTierForValue(2048)).toBe(5);
    expect(mergeTierForValue(4096)).toBe(5);
  });
});

describe('planMergeFx', () => {
  it('returns empty plan when no merges', () => {
    const plan = planMergeFx([]);
    expect(plan.combo).toBe(0);
    expect(plan.callout).toBeNull();
    expect(plan.events).toEqual([]);
  });

  it('tiers a single 4 merge as a gentle yay', () => {
    const plan = planMergeFx([4], [{ index: 3, value: 4 }]);
    expect(plan.combo).toBe(1);
    expect(plan.maxMerged).toBe(4);
    expect(plan.tier).toBe(1);
    expect(plan.callout).toBeNull();
    expect(plan.events[0]).toEqual({ index: 3, value: 4, tier: 1 });
  });

  it('builds a combo callout for multi-merge swipes', () => {
    const plan = planMergeFx([32, 64, 8], [
      { index: 1, value: 32 },
      { index: 2, value: 64 },
      { index: 3, value: 8 },
    ]);
    expect(plan.combo).toBe(3);
    expect(plan.maxMerged).toBe(64);
    expect(plan.tier).toBe(3);
    expect(plan.callout).toBe('×3 COMBO!');
    expect(plan.events).toHaveLength(3);
  });

  it('celebrates high single merges with value callouts', () => {
    expect(planMergeFx([1024]).callout).toBe('1024!');
    expect(planMergeFx([2048]).callout).toBe('2048!');
    expect(planMergeFx([2048 ** 3]).callout).toBe('2048³!');
    expect(planMergeFx([256]).callout).toBeNull();
  });

  it('prefers combo callout over value callout when both apply', () => {
    const plan = planMergeFx([1024, 4]);
    expect(plan.callout).toBe('×2 COMBO!');
    expect(plan.tier).toBe(5);
  });
});

describe('mergeTargetsFromSlides', () => {
  it('dedupes paired merge slides onto one landing cell', () => {
    const targets = mergeTargetsFromSlides([
      { to: 7, mergedValue: 64 },
      { to: 7, mergedValue: 64 },
      { to: 3, value: 2 },
      { to: 11, mergedValue: 128 },
      { to: 11, mergedValue: 128 },
    ] as Array<{ to: number; mergedValue?: number }>);
    expect(targets).toEqual([
      { index: 7, value: 64 },
      { index: 11, value: 128 },
    ]);
  });
});

describe('swipe orientation stability', () => {
  it('applyCompress never mutates a free stick orientation', () => {
    const tilted = integrateQuat(IDENTITY, [0.35, -0.55, 0.22], 1.1);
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
    state.board[indexOf(0, 1, 0)] = 16;
    state.board[indexOf(1, 1, 0)] = 16;

    const before = quatClone(state.orientation);
    const out = applyCompress(state, { axis: 0, sign: 1 }, fixedRng([0, 0]));
    expect(out.ok).toBe(true);
    expect(out.move?.merges.sort((a, b) => a - b)).toEqual([4, 32]);
    expect(out.state.orientation).toEqual(before);

    // Round-trip through setOrientation still preserves the free quat (no snap).
    const kept = setOrientation(out.state, before);
    expect(kept.orientation).toEqual(before);
  });

  it('planning FX from a real multi-merge compress yields combo tier', () => {
    const g = createNewGame(0, fixedRng([0, 0.5, 0.1, 0.5]));
    const board = emptyBoard();
    board[indexOf(0, 0, 0)] = 32;
    board[indexOf(1, 0, 0)] = 32;
    board[indexOf(0, 0, 1)] = 32;
    board[indexOf(1, 0, 1)] = 32;
    const state: GameState = { ...g, board, orientation: IDENTITY };
    const out = applyCompress(state, { axis: 0, sign: 1 }, fixedRng([0, 0]));
    expect(out.ok).toBe(true);
    const merges = out.move?.merges ?? [];
    expect(merges.length).toBeGreaterThanOrEqual(2);
    const plan = planMergeFx(merges, mergeTargetsFromSlides(out.move?.slides ?? []));
    expect(plan.combo).toBe(merges.length);
    expect(plan.callout).toBe(`×${merges.length} COMBO!`);
    expect(plan.tier).toBe(mergeTierForValue(plan.maxMerged));
    expect(plan.events.every((e) => e.tier === mergeTierForValue(e.value))).toBe(true);
  });
});
