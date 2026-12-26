/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CAMERA_PITCH_DEG,
  DEFAULT_CAMERA_YAW_DEG,
  defaultCameraPosition,
  needsNewGameConfirm,
} from '../src/engine/ux';
import { createNewGame } from '../src/engine/game';
import { emptyBoard, indexOf } from '../src/engine/grid';
import type { GameState } from '../src/engine/types';
import { IDENTITY } from '../src/engine/rotation';
import html from '../index.html?raw';

describe('needsNewGameConfirm', () => {
  it('skips confirm on a fresh unused run', () => {
    const g = createNewGame(0, () => 0.1);
    expect(g.score).toBe(0);
    expect(needsNewGameConfirm(g, false)).toBe(false);
  });

  it('requires confirm when score > 0', () => {
    const g = createNewGame(0, () => 0.1);
    g.score = 16;
    expect(needsNewGameConfirm(g, false)).toBe(true);
  });

  it('requires confirm when undo history exists even at score 0', () => {
    const g = createNewGame(0, () => 0.1);
    expect(needsNewGameConfirm(g, true)).toBe(true);
  });
});

describe('default ¾ camera', () => {
  it('uses a slight yaw/pitch off the front axis', () => {
    expect(DEFAULT_CAMERA_YAW_DEG).toBeGreaterThanOrEqual(18);
    expect(DEFAULT_CAMERA_YAW_DEG).toBeLessThanOrEqual(22);
    expect(DEFAULT_CAMERA_PITCH_DEG).toBeGreaterThanOrEqual(14);
    expect(DEFAULT_CAMERA_PITCH_DEG).toBeLessThanOrEqual(18);

    const [x, y, z] = defaultCameraPosition();
    expect(Math.abs(x)).toBeGreaterThan(1);
    expect(y).toBeGreaterThan(1);
    expect(z).toBeGreaterThan(5);
    // Not a pure front camera (0, *, +z only).
    expect(Math.hypot(x, y)).toBeGreaterThan(2);
  });
});

describe('Game Over undo affordance', () => {
  it('ships an Undo Last Move control in the lose overlay', () => {
    expect(html).toContain('id="btn-lose-undo"');
    expect(html).toMatch(/Undo Last Move/);
  });

  it('ships a New Game confirmation dialog', () => {
    expect(html).toContain('id="overlay-new"');
    expect(html).toContain('id="btn-new-confirm"');
    expect(html).toContain('id="btn-new-cancel"');
    expect(html).toMatch(/Your current run will be lost/);
  });
});

describe('viewport zoom meta', () => {
  it('allows pinch zoom (no maximum-scale / user-scalable=no)', () => {
    expect(html).toContain('name="viewport"');
    expect(html).toContain('viewport-fit=cover');
    expect(html).not.toMatch(/maximum-scale\s*=\s*1/);
    expect(html).not.toMatch(/user-scalable\s*=\s*no/);
  });
});

describe('lose-state undo eligibility', () => {
  it('marks over boards as game-over while preserving undo opportunity', () => {
    const state: GameState = {
      board: emptyBoard(),
      score: 40,
      best: 40,
      orientation: IDENTITY,
      won: false,
      keepPlaying: false,
      over: true,
    };
    state.board[indexOf(0, 0, 0)] = 2;
    expect(state.over).toBe(true);
    expect(needsNewGameConfirm(state, true)).toBe(true);
  });
});
