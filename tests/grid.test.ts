import { describe, expect, it } from 'vitest';
import {
  CELL_COUNT,
  SIZE,
  coordOf,
  emptyBoard,
  emptyCells,
  indexOf,
  lineIndices,
  maxTile,
} from '../src/engine/grid';

describe('grid', () => {
  it('has 64 cells', () => {
    expect(CELL_COUNT).toBe(64);
    expect(emptyBoard()).toHaveLength(64);
  });

  it('round-trips index ↔ coord', () => {
    for (let z = 0; z < SIZE; z++) {
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const i = indexOf(x, y, z);
          expect(coordOf(i)).toEqual({ x, y, z });
        }
      }
    }
  });

  it('lineIndices varies only along axis', () => {
    const lx = lineIndices(0, 1, 2);
    expect(lx.map(coordOf)).toEqual([
      { x: 0, y: 1, z: 2 },
      { x: 1, y: 1, z: 2 },
      { x: 2, y: 1, z: 2 },
      { x: 3, y: 1, z: 2 },
    ]);
    const ly = lineIndices(1, 0, 3);
    expect(ly.map(coordOf)).toEqual([
      { x: 0, y: 0, z: 3 },
      { x: 0, y: 1, z: 3 },
      { x: 0, y: 2, z: 3 },
      { x: 0, y: 3, z: 3 },
    ]);
  });

  it('emptyCells and maxTile', () => {
    const b = emptyBoard();
    b[indexOf(1, 1, 1)] = 8;
    b[indexOf(0, 0, 0)] = 2;
    expect(emptyCells(b)).toHaveLength(62);
    expect(maxTile(b)).toBe(8);
  });
});
