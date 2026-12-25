/** Win tile = 2048³ = 2^33 = 8,589,934,592 */
export const WIN_TILE = 2048 ** 3;

export const WIN_TILE_FORMATTED = formatWithCommas(WIN_TILE);

export const WIN_TARGET_TOOLTIP = `Win target: ${WIN_TILE_FORMATTED}`;

/** Format a positive integer with US-style thousands separators. */
export function formatWithCommas(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const sign = n < 0 ? '-' : '';
  const abs = Math.floor(Math.abs(n));
  return sign + String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Compact face label for cube tiles — stays readable up through 2^33.
 * Powers of two through 2048 stay plain; larger values use a short decimal + suffix.
 */
export function formatTileLabel(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value < 10_000) return String(value);
  if (value < 1_000_000) {
    // 5–6 digits: keep full number (font will shrink)
    return String(value);
  }
  if (value < 1_000_000_000) {
    return trimDecimal(value / 1_000_000) + 'M';
  }
  // Billions — covers 2048³ (8.59B)
  return trimDecimal(value / 1_000_000_000) + 'B';
}

function trimDecimal(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/\.?0+$/, '');
}

/** Adaptive canvas font size for a tile face label. */
export function tileLabelFontSize(label: string): number {
  const len = label.length;
  if (len <= 2) return 118;
  if (len === 3) return 96;
  if (len === 4) return 72;
  if (len <= 6) return 54;
  if (len <= 8) return 42;
  return 34;
}
