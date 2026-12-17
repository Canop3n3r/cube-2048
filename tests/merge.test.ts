import { describe, expect, it } from 'vitest';
import { emptyBoard, indexOf } from '../src/engine/grid';
import { canSlide, hasAnyMove, slideBoard } from '../src/engine/merge';

describe('slideBoard', () => {
  it('slides tiles along +X', () => {
    const b = emptyBoard();
    b[indexOf(0, 0, 0)] = 2;
    b[indexOf(1, 0, 0)] = 2;
    const r = slideBoard(b, { axis: 0, sign: 1 });
    expect(r.moved).toBe(true);
    expect(r.board[indexOf(3, 0, 0)]).toBe(4);
    expect(r.score).toBe(4);
    expect(r.board[indexOf(0, 0, 0)]).toBe(0);
    expect(r.board[indexOf(1, 0, 0)]).toBe(0);
  });

  it('slides tiles along −X', () => {
    const b = emptyBoard();
    b[indexOf(3, 0, 0)] = 2;
    b[indexOf(2, 0, 0)] = 2;
    const r = slideBoard(b, { axis: 0, sign: -1 });
    expect(r.moved).toBe(true);
    expect(r.board[indexOf(0, 0, 0)]).toBe(4);
  });

  it('slides along Y and Z', () => {
    const by = emptyBoard();
    by[indexOf(0, 0, 0)] = 2;
    by[indexOf(0, 1, 0)] = 2;
    expect(slideBoard(by, { axis: 1, sign: 1 }).board[indexOf(0, 3, 0)]).toBe(4);

    const bz = emptyBoard();
    bz[indexOf(0, 0, 0)] = 2;
    bz[indexOf(0, 0, 1)] = 2;
    expect(slideBoard(bz, { axis: 2, sign: 1 }).board[indexOf(0, 0, 3)]).toBe(4);
  });

  it('merges each tile at most once', () => {
    const b = emptyBoard();
    // 2 2 2 2 → 4 4 0 0 (toward −X), not 8
    b[indexOf(0, 0, 0)] = 2;
    b[indexOf(1, 0, 0)] = 2;
    b[indexOf(2, 0, 0)] = 2;
    b[indexOf(3, 0, 0)] = 2;
    const r = slideBoard(b, { axis: 0, sign: -1 });
    expect(r.board[indexOf(0, 0, 0)]).toBe(4);
    expect(r.board[indexOf(1, 0, 0)]).toBe(4);
    expect(r.board[indexOf(2, 0, 0)]).toBe(0);
    expect(r.score).toBe(8);
  });

  it('does not merge different values', () => {
    const b = emptyBoard();
    b[indexOf(0, 0, 0)] = 2;
    b[indexOf(1, 0, 0)] = 4;
    const r = slideBoard(b, { axis: 0, sign: 1 });
    expect(r.board[indexOf(2, 0, 0)]).toBe(2);
    expect(r.board[indexOf(3, 0, 0)]).toBe(4);
    expect(r.score).toBe(0);
  });

  it('returns moved=false when blocked', () => {
    const b = emptyBoard();
    b[indexOf(3, 0, 0)] = 2;
    b[indexOf(3, 1, 0)] = 4;
    const r = slideBoard(b, { axis: 0, sign: 1 });
    expect(r.moved).toBe(false);
    expect(canSlide(b, { axis: 0, sign: 1 })).toBe(false);
  });

  it('detects game over only when no axis has a move', () => {
    const full = emptyBoard();
    // Checkerboard of 2/4 so nothing merges, completely full
    let v = 0;
    for (let i = 0; i < 64; i++) {
      full[i] = v % 2 === 0 ? 2 : 4;
      v++;
      // Make sure adjacent along each axis differ — use position-based pattern
    }
    for (let z = 0; z < 4; z++) {
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          full[indexOf(x, y, z)] = (x + y + z) % 2 === 0 ? 2 : 4;
        }
      }
    }
    expect(hasAnyMove(full)).toBe(false);

    full[indexOf(0, 0, 0)] = 0;
    expect(hasAnyMove(full)).toBe(true);
  });

  it('allows merge as a legal move when full', () => {
    const b = emptyBoard();
    for (let i = 0; i < 64; i++) b[i] = 2;
    expect(hasAnyMove(b)).toBe(true);
  });
});
