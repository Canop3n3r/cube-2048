import type {
  Board,
  GameState,
  MoveResult,
  Orientation,
  ScreenDir,
  SerializedGame,
  SerializedGameV1,
  SignedAxis,
} from './types';
import { CELL_COUNT, cloneBoard, emptyBoard, emptyCells, maxTile } from './grid';
import { hasAnyMove, slideBoard } from './merge';
import { IDENTITY, quatFromDiscreteMatrix, screenToLocalAxis } from './rotation';
import { quatClone } from './quat';
import { WIN_TILE } from './win';

export { WIN_TILE } from './win';

export type Rng = () => number;

const defaultRng: Rng = Math.random;

export interface SpawnResult {
  index: number;
  value: number;
}

export function spawnTile(board: Board, rng: Rng = defaultRng): SpawnResult | null {
  const empties = emptyCells(board);
  if (empties.length === 0) return null;
  const index = empties[Math.floor(rng() * empties.length)]!;
  const value = rng() < 0.9 ? 2 : 4;
  board[index] = value;
  return { index, value };
}

export function createNewGame(best = 0, rng: Rng = defaultRng): GameState {
  const board = emptyBoard();
  spawnTile(board, rng);
  spawnTile(board, rng);
  return {
    board,
    score: 0,
    best,
    orientation: quatClone(IDENTITY),
    won: false,
    keepPlaying: false,
    over: false,
  };
}

export function cloneState(state: GameState): GameState {
  return {
    board: cloneBoard(state.board),
    score: state.score,
    best: state.best,
    orientation: quatClone(state.orientation),
    won: state.won,
    keepPlaying: state.keepPlaying,
    over: state.over,
  };
}

export interface CompressOutcome {
  /** False if blocked (no tile moved). */
  ok: boolean;
  state: GameState;
  move?: MoveResult;
  spawn?: SpawnResult | null;
  axis: SignedAxis;
}

/**
 * Compress/merge along a local signed axis. Does NOT change orientation —
 * free quaternion spin is owned by the renderer / input layer.
 */
export function applyCompress(
  state: GameState,
  axis: SignedAxis,
  rng: Rng = defaultRng,
): CompressOutcome {
  if (state.over) {
    return { ok: false, state, axis };
  }

  const move = slideBoard(state.board, axis);
  if (!move.moved) {
    return { ok: false, state, move, axis };
  }

  const next = cloneState(state);
  next.board = move.board;
  next.score += move.score;
  if (next.score > next.best) next.best = next.score;

  if (maxTile(next.board) >= WIN_TILE) {
    next.won = true;
  }

  const spawn = spawnTile(next.board, rng);
  next.over = !hasAnyMove(next.board);

  return { ok: true, state: next, move, spawn, axis };
}

/** Keyboard / cardinal compress through current free orientation. */
export function applyScreenCompress(
  state: GameState,
  dir: ScreenDir,
  rng: Rng = defaultRng,
): CompressOutcome {
  const axis = screenToLocalAxis(state.orientation, dir);
  return applyCompress(state, axis, rng);
}

/** @deprecated alias kept for older call sites during migration */
export const applySwipe = applyScreenCompress;

export function setOrientation(state: GameState, orientation: Orientation): GameState {
  const next = cloneState(state);
  next.orientation = quatClone(orientation);
  return next;
}

export function keepPlaying(state: GameState): GameState {
  const next = cloneState(state);
  next.keepPlaying = true;
  return next;
}

export function serialize(state: GameState): SerializedGame {
  return {
    version: 2,
    board: cloneBoard(state.board),
    score: state.score,
    best: state.best,
    orientation: quatClone(state.orientation),
    won: state.won,
    keepPlaying: state.keepPlaying,
  };
}

export function deserialize(data: unknown, fallbackBest = 0): GameState | null {
  if (!data || typeof data !== 'object') return null;
  const raw = data as Record<string, unknown>;
  const version = raw.version;

  if (version === 2) {
    const d = raw as unknown as SerializedGame;
    if (!Array.isArray(d.board) || d.board.length !== CELL_COUNT) return null;
    if (typeof d.score !== 'number' || typeof d.best !== 'number') return null;
    if (!Array.isArray(d.orientation) || d.orientation.length !== 4) return null;
    const board = d.board.map((v: number) => (typeof v === 'number' ? v : 0));
    const orientation = d.orientation.map((v: number) => Number(v) || 0) as Orientation;
    return {
      board,
      score: d.score,
      best: Math.max(d.best, fallbackBest),
      orientation,
      won: Boolean(d.won),
      keepPlaying: Boolean(d.keepPlaying),
      over: !hasAnyMove(board),
    };
  }

  // Migrate legacy discrete-matrix saves
  if (version === 1) {
    const d = raw as unknown as SerializedGameV1;
    if (!Array.isArray(d.board) || d.board.length !== CELL_COUNT) return null;
    if (typeof d.score !== 'number' || typeof d.best !== 'number') return null;
    if (!Array.isArray(d.orientation) || d.orientation.length !== 9) return null;
    const board = d.board.map((v: number) => (typeof v === 'number' ? v : 0));
    const orientation = quatFromDiscreteMatrix(d.orientation);
    return {
      board,
      score: d.score,
      best: Math.max(d.best, fallbackBest),
      orientation,
      won: Boolean(d.won),
      keepPlaying: Boolean(d.keepPlaying),
      over: !hasAnyMove(board),
    };
  }

  return null;
}

/** Undo stack helper — stores full snapshots. */
export class UndoStack {
  private stack: GameState[] = [];
  private readonly limit: number;

  constructor(limit = 1) {
    this.limit = limit;
  }

  push(state: GameState): void {
    this.stack.push(cloneState(state));
    while (this.stack.length > this.limit) this.stack.shift();
  }

  pop(): GameState | null {
    return this.stack.pop() ?? null;
  }

  clear(): void {
    this.stack = [];
  }

  get canUndo(): boolean {
    return this.stack.length > 0;
  }
}
