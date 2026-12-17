import type {
  Board,
  GameState,
  MoveResult,
  Orientation,
  ScreenDir,
  SerializedGame,
} from './types';
import { CELL_COUNT, cloneBoard, emptyBoard, emptyCells, maxTile } from './grid';
import { hasAnyMove, slideBoard } from './merge';
import {
  IDENTITY,
  screenToLocalAxis,
  tumbleOrientation,
} from './rotation';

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
    orientation: IDENTITY,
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
    orientation: state.orientation.slice() as unknown as Orientation,
    won: state.won,
    keepPlaying: state.keepPlaying,
    over: state.over,
  };
}

export interface SwipeOutcome {
  /** False if the swipe was blocked (no move). */
  ok: boolean;
  state: GameState;
  move?: MoveResult;
  spawn?: SpawnResult | null;
  screenDir: ScreenDir;
}

/**
 * Apply a screen-space swipe: map to local axis, slide/merge, tumble orientation, spawn.
 * If nothing moved: return ok=false without changing orientation or spawning.
 */
export function applySwipe(
  state: GameState,
  dir: ScreenDir,
  rng: Rng = defaultRng,
): SwipeOutcome {
  if (state.over) {
    return { ok: false, state, screenDir: dir };
  }

  const local = screenToLocalAxis(state.orientation, dir);
  const move = slideBoard(state.board, local);

  if (!move.moved) {
    return { ok: false, state, move, screenDir: dir };
  }

  const next = cloneState(state);
  next.board = move.board;
  next.score += move.score;
  if (next.score > next.best) next.best = next.score;
  next.orientation = tumbleOrientation(state.orientation, dir);

  if (maxTile(next.board) >= 2048) {
    next.won = true;
  }

  const spawn = spawnTile(next.board, rng);
  next.over = !hasAnyMove(next.board);

  return { ok: true, state: next, move, spawn, screenDir: dir };
}

export function setOrientation(state: GameState, orientation: Orientation): GameState {
  const next = cloneState(state);
  next.orientation = orientation;
  return next;
}

export function keepPlaying(state: GameState): GameState {
  const next = cloneState(state);
  next.keepPlaying = true;
  return next;
}

export function serialize(state: GameState): SerializedGame {
  return {
    version: 1,
    board: cloneBoard(state.board),
    score: state.score,
    best: state.best,
    orientation: state.orientation.slice() as unknown as Orientation,
    won: state.won,
    keepPlaying: state.keepPlaying,
  };
}

export function deserialize(data: unknown, fallbackBest = 0): GameState | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Partial<SerializedGame>;
  if (d.version !== 1) return null;
  if (!Array.isArray(d.board) || d.board.length !== CELL_COUNT) return null;
  if (typeof d.score !== 'number' || typeof d.best !== 'number') return null;
  if (!Array.isArray(d.orientation) || d.orientation.length !== 9) return null;

  const board = d.board.map((v) => (typeof v === 'number' ? v : 0));
  const orientation = d.orientation.map((v) => Math.round(Number(v) || 0)) as unknown as Orientation;

  const state: GameState = {
    board,
    score: d.score,
    best: Math.max(d.best, fallbackBest),
    orientation,
    won: Boolean(d.won),
    keepPlaying: Boolean(d.keepPlaying),
    over: !hasAnyMove(board),
  };
  return state;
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
