import type { Board, Coord } from './types';

export const SIZE = 4;
export const CELL_COUNT = SIZE * SIZE * SIZE; // 64

export function indexOf(x: number, y: number, z: number): number {
  return x + y * SIZE + z * SIZE * SIZE;
}

export function coordOf(index: number): Coord {
  const x = index % SIZE;
  const y = Math.floor(index / SIZE) % SIZE;
  const z = Math.floor(index / (SIZE * SIZE));
  return { x, y, z };
}

export function emptyBoard(): Board {
  return new Array(CELL_COUNT).fill(0);
}

export function cloneBoard(board: Board): Board {
  return board.slice();
}

export function emptyCells(board: Board): number[] {
  const out: number[] = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === 0) out.push(i);
  }
  return out;
}

export function maxTile(board: Board): number {
  let m = 0;
  for (const v of board) if (v > m) m = v;
  return m;
}

/** Collect the 4 cell indices along a line parallel to `axis`, fixing the other two coords. */
export function lineIndices(
  axis: 0 | 1 | 2,
  a: number,
  b: number,
): number[] {
  const idx: number[] = [];
  for (let t = 0; t < SIZE; t++) {
    if (axis === 0) idx.push(indexOf(t, a, b));
    else if (axis === 1) idx.push(indexOf(a, t, b));
    else idx.push(indexOf(a, b, t));
  }
  return idx;
}

/** All (a,b) pairs for the plane perpendicular to `axis`. */
export function perpendicularPairs(axis: 0 | 1 | 2): Array<[number, number]> {
  const pairs: Array<[number, number]> = [];
  for (let a = 0; a < SIZE; a++) {
    for (let b = 0; b < SIZE; b++) {
      pairs.push([a, b]);
    }
  }
  void axis;
  return pairs;
}
