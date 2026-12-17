/** Cell coordinates on the 4×4×4 grid. */
export type Coord = { x: number; y: number; z: number };

/** Axis index: 0=X, 1=Y, 2=Z. */
export type Axis = 0 | 1 | 2;

/** Signed axis for slide direction in local cube space. */
export type SignedAxis = { axis: Axis; sign: 1 | -1 };

/** Screen swipe direction (camera space). */
export type ScreenDir = 'left' | 'right' | 'up' | 'down';

/**
 * Orientation as a 3×3 proper rotation matrix (row-major) with entries in
 * {-1, 0, 1}. Maps local coordinates → world coordinates.
 * Columns are images of local +X, +Y, +Z basis vectors.
 */
export type Orientation = readonly [
  number, number, number,
  number, number, number,
  number, number, number,
];

/** Flat 64-length board; index = x + y*4 + z*16. */
export type Board = number[];

export interface GameState {
  board: Board;
  score: number;
  best: number;
  orientation: Orientation;
  /** True once 2048 has been reached (even if player keeps going). */
  won: boolean;
  /** Player chose Keep Playing after win. */
  keepPlaying: boolean;
  /** True when no moves remain on any axis. */
  over: boolean;
}

export interface MoveResult {
  moved: boolean;
  board: Board;
  score: number;
  merges: number[];
  /** Per-tile animation hints: fromIndex → toIndex (and optional merge). */
  slides: TileSlide[];
}

export interface TileSlide {
  from: number;
  to: number;
  value: number;
  /** If this tile merged into `to`, the resulting value. */
  mergedValue?: number;
}

export interface SerializedGame {
  version: 1;
  board: Board;
  score: number;
  best: number;
  orientation: Orientation;
  won: boolean;
  keepPlaying: boolean;
}
