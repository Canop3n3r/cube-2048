/** Visual intensity tier for a single merged value. */
export type MergeTier = 1 | 2 | 3 | 4 | 5;

export type MergeFxPlan = {
  /** Highest merge value produced this swipe. */
  maxMerged: number;
  /** Count of merges in this swipe (combo size). */
  combo: number;
  /** Tier driven by the biggest merge. */
  tier: MergeTier;
  /** Optional floating callout, e.g. "×2 COMBO!". */
  callout: string | null;
  /** Per-merge destinations for local VFX (cell index → value). */
  events: Array<{ index: number; value: number; tier: MergeTier }>;
};

/** Map a merged tile value to a celebration tier. */
export function mergeTierForValue(value: number): MergeTier {
  if (value <= 4) return 1;
  if (value <= 16) return 2;
  if (value <= 64) return 3;
  if (value <= 512) return 4;
  return 5;
}

/**
 * Build a non-blocking merge FX plan from the merge values of one swipe.
 * `mergeTargets` pairs each merged value with the board cell it landed on.
 */
export function planMergeFx(
  merges: number[],
  mergeTargets: Array<{ index: number; value: number }> = [],
): MergeFxPlan {
  if (merges.length === 0) {
    return { maxMerged: 0, combo: 0, tier: 1, callout: null, events: [] };
  }

  const maxMerged = Math.max(...merges);
  const combo = merges.length;
  const tier = mergeTierForValue(maxMerged);

  let callout: string | null = null;
  if (combo >= 2) {
    callout = `×${combo} COMBO!`;
  } else if (maxMerged >= 2048 ** 3) {
    callout = '2048³!';
  } else if (maxMerged >= 2048) {
    callout = '2048!';
  } else if (maxMerged >= 1024) {
    callout = '1024!';
  }

  const events =
    mergeTargets.length > 0
      ? mergeTargets.map((t) => ({
          index: t.index,
          value: t.value,
          tier: mergeTierForValue(t.value),
        }))
      : merges.map((value, i) => ({
          index: i,
          value,
          tier: mergeTierForValue(value),
        }));

  return { maxMerged, combo, tier, callout, events };
}

/** Collect unique merge landings from slide hints. */
export function mergeTargetsFromSlides(
  slides: Array<{ to: number; mergedValue?: number }>,
): Array<{ index: number; value: number }> {
  const map = new Map<number, number>();
  for (const s of slides) {
    if (s.mergedValue !== undefined) {
      map.set(s.to, s.mergedValue);
    }
  }
  return [...map.entries()].map(([index, value]) => ({ index, value }));
}
