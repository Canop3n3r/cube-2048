import type { Board, MoveResult, SignedAxis, TileSlide } from './types';
import { cloneBoard, lineIndices, perpendicularPairs } from './grid';

/**
 * Slide & merge all tiles along a signed local axis (classic 2048 rules).
 * Each tile merges at most once per move. Score increases by each new merged value.
 */
export function slideBoard(board: Board, dir: SignedAxis): MoveResult {
  const next = cloneBoard(board);
  const slides: TileSlide[] = [];
  let scoreGain = 0;
  const merges: number[] = [];
  let moved = false;

  const pairs = perpendicularPairs(dir.axis);

  for (const [a, b] of pairs) {
    const indices = lineIndices(dir.axis, a, b);
    // Positive sign → slide toward high index; negative → toward low index.
    const order = dir.sign > 0 ? indices.slice().reverse() : indices.slice();
    // `order[0]` is the destination end (tiles pack toward here).

    // Gather non-empty tiles from pack end toward far end (destination-first).
    type Item = { from: number; value: number };
    const items: Item[] = [];
    for (let i = 0; i < order.length; i++) {
      const idx = order[i]!;
      const v = next[idx]!;
      if (v !== 0) items.push({ from: idx, value: v });
    }

    // Clear the line
    for (const idx of indices) next[idx] = 0;

    // Pack & merge toward order[0]
    const result: Array<{ value: number; from: number; mergedFrom?: number }> = [];
    let i = 0;
    while (i < items.length) {
      const cur = items[i]!;
      if (i + 1 < items.length && items[i + 1]!.value === cur.value) {
        const merged = cur.value * 2;
        result.push({
          value: merged,
          from: cur.from,
          mergedFrom: items[i + 1]!.from,
        });
        scoreGain += merged;
        merges.push(merged);
        i += 2;
      } else {
        result.push({ value: cur.value, from: cur.from });
        i += 1;
      }
    }

    for (let slot = 0; slot < result.length; slot++) {
      const dest = order[slot]!;
      const r = result[slot]!;
      next[dest] = r.value;

      if (r.mergedFrom !== undefined) {
        if (r.from !== dest) moved = true;
        if (r.mergedFrom !== dest) moved = true;
        slides.push({
          from: r.from,
          to: dest,
          value: r.value / 2,
          mergedValue: r.value,
        });
        slides.push({
          from: r.mergedFrom,
          to: dest,
          value: r.value / 2,
          mergedValue: r.value,
        });
      } else {
        if (r.from !== dest) moved = true;
        slides.push({ from: r.from, to: dest, value: r.value });
      }
    }
  }

  // Detect any change even if only merges in place (from === to for both but values changed)
  if (!moved) {
    for (let i = 0; i < board.length; i++) {
      if (board[i] !== next[i]) {
        moved = true;
        break;
      }
    }
  }

  return {
    moved,
    board: next,
    score: scoreGain,
    merges,
    slides,
  };
}

/** Whether any slide along `dir` would change the board. */
export function canSlide(board: Board, dir: SignedAxis): boolean {
  return slideBoard(board, dir).moved;
}

/** True if any of the 6 signed axes has a legal move. */
export function hasAnyMove(board: Board): boolean {
  const dirs: SignedAxis[] = [
    { axis: 0, sign: 1 },
    { axis: 0, sign: -1 },
    { axis: 1, sign: 1 },
    { axis: 1, sign: -1 },
    { axis: 2, sign: 1 },
    { axis: 2, sign: -1 },
  ];
  return dirs.some((d) => canSlide(board, d));
}
