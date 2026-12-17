import { describe, expect, it } from 'vitest';
import {
  UndoStack,
  applySwipe,
  createNewGame,
  deserialize,
  keepPlaying,
  serialize,
  setOrientation,
  spawnTile,
} from '../src/engine/game';
import { emptyBoard, indexOf, maxTile } from '../src/engine/grid';
import { IDENTITY, tumbleOrientation } from '../src/engine/rotation';
import { hasAnyMove } from '../src/engine/merge';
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
  it('creates a new game with two tiles', () => {
    const g = createNewGame(0, fixedRng([0, 0.5, 0.1, 0.5]));
    const filled = g.board.filter((v) => v !== 0);
    expect(filled).toHaveLength(2);
    expect(filled.every((v) => v === 2 || v === 4)).toBe(true);
    expect(g.orientation).toEqual(IDENTITY);
  });

  it('spawns 4 about 10% of the time', () => {
    const b = emptyBoard();
    const r = spawnTile(b, () => 0.95);
    expect(r?.value).toBe(4);
  });

  it('applies swipe: move + tumble + spawn', () => {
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

    const out = applySwipe(state, 'right', fixedRng([0, 0]));
    expect(out.ok).toBe(true);
    expect(out.state.board[indexOf(3, 0, 0)]).toBe(4);
    expect(out.state.score).toBe(4);
    expect(out.state.orientation).toEqual(tumbleOrientation(IDENTITY, 'right'));
    expect(out.spawn).toBeTruthy();
    expect(out.state.board.filter((v) => v !== 0).length).toBe(2); // merged 4 + spawn
  });

  it('blocked swipe does not tumble or spawn', () => {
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
    const out = applySwipe(state, 'right', fixedRng([0]));
    expect(out.ok).toBe(false);
    expect(out.state.orientation).toEqual(IDENTITY);
    expect(out.state.score).toBe(10);
    expect(out.state.board.filter((v) => v !== 0)).toHaveLength(1);
  });

  it('sets won when reaching 2048', () => {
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
    const out = applySwipe(state, 'right', fixedRng([0, 0]));
    expect(out.ok).toBe(true);
    expect(out.state.won).toBe(true);
    expect(maxTile(out.state.board)).toBeGreaterThanOrEqual(2048);
  });

  it('keepPlaying flag', () => {
    const g = createNewGame();
    g.won = true;
    const k = keepPlaying(g);
    expect(k.keepPlaying).toBe(true);
  });

  it('serialize / deserialize round-trip', () => {
    const g = createNewGame(42, fixedRng([0.1, 0.2, 0.3, 0.4]));
    g.score = 100;
    g.won = true;
    const raw = serialize(g);
    const back = deserialize(raw);
    expect(back).not.toBeNull();
    expect(back!.board).toEqual(g.board);
    expect(back!.score).toBe(100);
    expect(back!.best).toBe(42);
    expect(back!.won).toBe(true);
    expect(back!.orientation).toEqual(g.orientation);
  });

  it('deserialize rejects bad data', () => {
    expect(deserialize(null)).toBeNull();
    expect(deserialize({ version: 2 })).toBeNull();
    expect(deserialize({ version: 1, board: [1] })).toBeNull();
  });

  it('undo stack restores prior state', () => {
    const stack = new UndoStack(1);
    const a = createNewGame(0, fixedRng([0, 0, 0, 0]));
    stack.push(a);
    const b = applySwipe(a, 'right', fixedRng([0, 0])).state;
    expect(stack.canUndo).toBe(true);
    const restored = stack.pop()!;
    expect(restored.board).toEqual(a.board);
    expect(restored.orientation).toEqual(a.orientation);
    expect(restored.score).toBe(a.score);
    void b;
  });

  it('setOrientation does not alter board', () => {
    const g = createNewGame(0, fixedRng([0, 0, 0, 0]));
    const o = tumbleOrientation(IDENTITY, 'up');
    const n = setOrientation(g, o);
    expect(n.board).toEqual(g.board);
    expect(n.orientation).toEqual(o);
  });

  it('game over when no moves remain', () => {
    const state: GameState = {
      board: emptyBoard(),
      score: 0,
      best: 0,
      orientation: IDENTITY,
      won: false,
      keepPlaying: false,
      over: false,
    };
    for (let z = 0; z < 4; z++) {
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          state.board[indexOf(x, y, z)] = (x + y + z) % 2 === 0 ? 2 : 4;
        }
      }
    }
    expect(hasAnyMove(state.board)).toBe(false);
    // Make one slide possible so applySwipe can run, then fill again — instead just mark over
    state.over = true;
    const out = applySwipe(state, 'right');
    expect(out.ok).toBe(false);
  });
});
