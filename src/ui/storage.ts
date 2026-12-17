import type { GameState } from '../engine/types';
import { deserialize, serialize } from '../engine/game';

const KEY = 'cube2048:v1';
const BEST_KEY = 'cube2048:best';

export function loadBest(): number {
  try {
    const v = localStorage.getItem(BEST_KEY);
    return v ? Number(v) || 0 : 0;
  } catch {
    return 0;
  }
}

export function saveBest(best: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    /* ignore */
  }
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return deserialize(JSON.parse(raw), loadBest());
  } catch {
    return null;
  }
}

export function saveGame(state: GameState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(serialize(state)));
    saveBest(state.best);
  } catch {
    /* ignore */
  }
}

export function clearGame(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
