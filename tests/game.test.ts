import { describe, expect, it } from 'vitest';
import {
  UndoStack,
  applyCompress,
  applyScreenCompress,
  createNewGame,
  deserialize,
  keepPlaying,
  serialize,
  setOrientation,
  spawnTile,
} from '../src/engine/game';
import { emptyBoard, indexOf, maxTile } from '../src/engine/grid';
import { IDENTITY } from '../src/engine/rotation';
import { hasAnyMove } from '../src/engine/merge';
import { integrateQuat } from '../src/engine/quat';
import type { GameState } from '../src/engine/types';

function fixedRng(values: number[]): () => number {
  let i = 0;
  return () => {
    const v = values[i % values.length]!;
    i++;
    return v;
  };
}

describe('game', () => {
  it('creates a new game with two tiles and identity quat', () => {
    const g = createNewGame(0, fixedRng([0, 0.5, 0.1, 0.5]));
    const filled = g.board.filter((v) => v !== 0);
    expect(filled).toHaveLength(2);
    expect(g.orientation).toEqual(IDENTITY);
  });

  it('spawns 4 about 10% of the time', () => {
    const b = emptyBoard();
    const r = spawnTile(b, () => 0.95);
    expect(r?.value).toBe(4);
  });

  it('compresses without changing orientation', () => {
    const state: GameState = {
      board: emptyBoard(),
      score: 0,
      best: 0,
      orientation: IDENTITY,
      won: false,
      keepPlaying: false,
      over: false,
    };
    state.board[indexOf(0, 0, 0)] = 2;
    state.board[indexOf(1, 0, 0)] = 2;

    const tilted = integrateQuat(IDENTITY, [0.2, 0.5, 0.1], 0.8);
    state.orientation = tilted;

    const out = applyCompress(state, { axis: 0, sign: 1 }, fixedRng([0, 0]));
    expect(out.ok).toBe(true);
    expect(out.state.board[indexOf(3, 0, 0)]).toBe(4);
    expect(out.state.score).toBe(4);
    expect(out.state.orientation).toEqual(tilted);
    expect(out.spawn).toBeTruthy();
  });

  it('blocked compress does not spawn', () => {
    const state: GameState = {
      board: emptyBoard(),
      score: 10,
      best: 10,
      orientation: IDENTITY,
      won: false,
      keepPlaying: false,
      over: false,
    };
    state.board[indexOf(3, 0, 0)] = 2;
    const out = applyCompress(state, { axis: 0, sign: 1 }, fixedRng([0]));
    expect(out.ok).toBe(false);
    expect(out.state.score).toBe(10);
    expect(out.state.board.filter((v) => v !== 0)).toHaveLength(1);
  });

  it('screen compress uses free orientation mapping', () => {
    const state: GameState = {
      board: emptyBoard(),
      score: 0,
      best: 0,
      orientation: IDENTITY,
      won: false,
      keepPlaying: false,
      over: false,
    };
    state.board[indexOf(0, 0, 0)] = 2;
    state.board[indexOf(1, 0, 0)] = 2;
    const out = applyScreenCompress(state, 'right', fixedRng([0, 0]));
    expect(out.ok).toBe(true);
    expect(out.state.board[indexOf(3, 0, 0)]).toBe(4);
  });

  it('does not win at 2048 — win target is 2048³', () => {
    const state: GameState = {
      board: emptyBoard(),
      score: 0,
      best: 0,
      orientation: IDENTITY,
      won: false,
      keepPlaying: false,
      over: false,
    };
    state.board[indexOf(0, 0, 0)] = 1024;
    state.board[indexOf(1, 0, 0)] = 1024;
    const out = applyCompress(state, { axis: 0, sign: 1 }, fixedRng([0, 0]));
    expect(out.ok).toBe(true);
    expect(maxTile(out.state.board)).toBe(2048);
    expect(out.state.won).toBe(false);
  });

  it('sets won when reaching 2048³ (8,589,934,592)', () => {
    const state: GameState = {
      board: emptyBoard(),
      score: 0,
      best: 0,
      orientation: IDENTITY,
      won: false,
      keepPlaying: false,
      over: false,
    };
    state.board[indexOf(0, 0, 0)] = 2048 ** 3 / 2;
    state.board[indexOf(1, 0, 0)] = 2048 ** 3 / 2;
    const out = applyCompress(state, { axis: 0, sign: 1 }, fixedRng([0, 0]));
    expect(out.ok).toBe(true);
    expect(maxTile(out.state.board)).toBe(2048 ** 3);
    expect(out.state.won).toBe(true);
  });

  it('keepPlaying flag', () => {
    const g = createNewGame();
    g.won = true;
    const k = keepPlaying(g);
    expect(k.keepPlaying).toBe(true);
  });

  it('serialize / deserialize v2 quaternion round-trip', () => {
    const g = createNewGame(42, fixedRng([0.1, 0.2, 0.3, 0.4]));
    g.score = 100;
    g.won = true;
    g.orientation = integrateQuat(IDENTITY, [0.1, 0.2, 0.3], 0.5);
    const raw = serialize(g);
    expect(raw.version).toBe(2);
    const back = deserialize(raw);
    expect(back).not.toBeNull();
    expect(back!.board).toEqual(g.board);
    expect(back!.score).toBe(100);
    expect(back!.best).toBe(42);
    expect(back!.won).toBe(true);
    expect(back!.orientation).toEqual(g.orientation);
  });

  it('migrates legacy v1 discrete matrix saves', () => {
    const legacy = {
      version: 1 as const,
      board: emptyBoard(),
      score: 12,
      best: 20,
      orientation: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      won: false,
      keepPlaying: false,
    };
    legacy.board[0] = 2;
    const back = deserialize(legacy);
    expect(back).not.toBeNull();
    expect(back!.orientation).toEqual(IDENTITY);
    expect(back!.score).toBe(12);
  });

  it('deserialize rejects bad data', () => {
    expect(deserialize(null)).toBeNull();
    expect(deserialize({ version: 3 })).toBeNull();
    expect(deserialize({ version: 2, board: [1] })).toBeNull();
  });

  it('undo stack restores prior state including free orientation', () => {
    const stack = new UndoStack(1);
    const a = createNewGame(0, fixedRng([0, 0, 0, 0]));
    a.orientation = integrateQuat(IDENTITY, [0, 1, 0], 0.4);
    stack.push(a);
    expect(stack.canUndo).toBe(true);
    const restored = stack.pop()!;
    expect(restored.board).toEqual(a.board);
    expect(restored.orientation).toEqual(a.orientation);
  });

  it('setOrientation does not alter board', () => {
    const g = createNewGame(0, fixedRng([0, 0, 0, 0]));
    const o = integrateQuat(IDENTITY, [1, 0, 0], 0.3);
    const n = setOrientation(g, o);
    expect(n.board).toEqual(g.board);
    expect(n.orientation).toEqual(o);
  });

  it('game over blocks compress', () => {
    const state: GameState = {
      board: emptyBoard(),
      score: 0,
      best: 0,
      orientation: IDENTITY,
      won: false,
      keepPlaying: false,
      over: true,
    };
    for (let z = 0; z < 4; z++) {
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          state.board[indexOf(x, y, z)] = (x + y + z) % 2 === 0 ? 2 : 4;
        }
      }
    }
    expect(hasAnyMove(state.board)).toBe(false);
    const out = applyScreenCompress(state, 'right');
    expect(out.ok).toBe(false);
  });
});
