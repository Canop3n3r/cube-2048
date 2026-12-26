export interface TileStyle {
  color: number;
  emissive: number;
  opacity: number;
  emissiveIntensity: number;
  /** Optional face-plate fill drawn under the numeral (CSS rgba or hex). */
  facePlate?: string;
}

const STYLES: Record<number, TileStyle> = {
  // Low values: dark slate faces + bright numerals (≥4.5:1)
  2: {
    color: 0x1e293b,
    emissive: 0x334155,
    opacity: 0.96,
    emissiveIntensity: 0.28,
    facePlate: 'rgba(15, 23, 42, 0.92)',
  },
  4: {
    color: 0x243044,
    emissive: 0x3b4d66,
    opacity: 0.97,
    emissiveIntensity: 0.3,
    facePlate: 'rgba(15, 23, 42, 0.9)',
  },
  8: { color: 0x115e59, emissive: 0x134e4a, opacity: 0.98, emissiveIntensity: 0.38 },
  16: { color: 0x0f766e, emissive: 0x115e59, opacity: 0.98, emissiveIntensity: 0.42 },
  32: { color: 0x0369a1, emissive: 0x0c4a6e, opacity: 0.99, emissiveIntensity: 0.48 },
  64: { color: 0x4338ca, emissive: 0x312e81, opacity: 0.99, emissiveIntensity: 0.52 },
  128: { color: 0x6d28d9, emissive: 0x4c1d95, opacity: 1, emissiveIntensity: 0.58 },
  256: { color: 0xbe185d, emissive: 0x9d174d, opacity: 1, emissiveIntensity: 0.62 },
  512: { color: 0xbe123c, emissive: 0x9f1239, opacity: 1, emissiveIntensity: 0.68 },
  1024: { color: 0x92400e, emissive: 0x78350f, opacity: 1, emissiveIntensity: 0.75 },
  2048: { color: 0x78350f, emissive: 0x451a03, opacity: 1, emissiveIntensity: 0.9 },
  4096: { color: 0xb91c1c, emissive: 0x7f1d1d, opacity: 1, emissiveIntensity: 0.72 },
  8192: { color: 0xc2410c, emissive: 0x9a3412, opacity: 1, emissiveIntensity: 0.74 },
  16384: { color: 0xa16207, emissive: 0x713f12, opacity: 1, emissiveIntensity: 0.76 },
  32768: { color: 0x15803d, emissive: 0x14532d, opacity: 1, emissiveIntensity: 0.7 },
  65536: { color: 0x0e7490, emissive: 0x155e75, opacity: 1, emissiveIntensity: 0.72 },
  131072: { color: 0x1d4ed8, emissive: 0x1e3a8a, opacity: 1, emissiveIntensity: 0.74 },
  262144: { color: 0x6d28d9, emissive: 0x4c1d95, opacity: 1, emissiveIntensity: 0.76 },
  524288: { color: 0xa21caf, emissive: 0x701a75, opacity: 1, emissiveIntensity: 0.78 },
  1048576: { color: 0xbe123c, emissive: 0x9f1239, opacity: 1, emissiveIntensity: 0.8 },
  2097152: { color: 0x9f1239, emissive: 0x881337, opacity: 1, emissiveIntensity: 0.82 },
  4194304: { color: 0x9a3412, emissive: 0x7c2d12, opacity: 1, emissiveIntensity: 0.84 },
  8388608: { color: 0x854d0e, emissive: 0x713f12, opacity: 1, emissiveIntensity: 0.86 },
  16777216: { color: 0x3f6212, emissive: 0x365314, opacity: 1, emissiveIntensity: 0.86 },
  33554432: { color: 0x115e59, emissive: 0x134e4a, opacity: 1, emissiveIntensity: 0.88 },
  67108864: { color: 0x155e75, emissive: 0x164e63, opacity: 1, emissiveIntensity: 0.88 },
  134217728: { color: 0x1e40af, emissive: 0x1e3a8a, opacity: 1, emissiveIntensity: 0.9 },
  268435456: { color: 0x5b21b6, emissive: 0x4c1d95, opacity: 1, emissiveIntensity: 0.9 },
  536870912: { color: 0x86198f, emissive: 0x701a75, opacity: 1, emissiveIntensity: 0.92 },
  1073741824: { color: 0x9d174d, emissive: 0x831843, opacity: 1, emissiveIntensity: 0.94 },
  2147483648: { color: 0x9f1239, emissive: 0x881337, opacity: 1, emissiveIntensity: 0.95 },
  // 2048³ win tile
  8589934592: { color: 0x92400e, emissive: 0x78350f, opacity: 1, emissiveIntensity: 1.0 },
};

const FALLBACK_PALETTE: TileStyle[] = [
  { color: 0xb91c1c, emissive: 0x7f1d1d, opacity: 1, emissiveIntensity: 0.7 },
  { color: 0xc2410c, emissive: 0x9a3412, opacity: 1, emissiveIntensity: 0.7 },
  { color: 0xa16207, emissive: 0x713f12, opacity: 1, emissiveIntensity: 0.72 },
  { color: 0x15803d, emissive: 0x14532d, opacity: 1, emissiveIntensity: 0.68 },
  { color: 0x1d4ed8, emissive: 0x1e3a8a, opacity: 1, emissiveIntensity: 0.68 },
  { color: 0x7e22ce, emissive: 0x581c87, opacity: 1, emissiveIntensity: 0.7 },
];

export function styleForValue(value: number): TileStyle {
  if (STYLES[value]) return STYLES[value]!;
  const log = Math.log2(value);
  if (!Number.isFinite(log) || value <= 0) {
    return FALLBACK_PALETTE[0]!;
  }
  const idx = Math.floor(Math.abs(log)) % FALLBACK_PALETTE.length;
  const base = FALLBACK_PALETTE[idx]!;
  const boost = Math.min(0.25, Math.max(0, (log - 12) * 0.015));
  return {
    ...base,
    emissiveIntensity: Math.min(1, base.emissiveIntensity + boost),
  };
}

/** Numeral color — always high-contrast against the tile face. */
export function textColorForValue(value: number): string {
  // Dark slate 2/4 and all saturated mid/high tiers use bright numerals.
  if (value <= 4) return '#f8fafc';
  return '#ffffff';
}

/**
 * Approximate face background used for WCAG checks (tile body, or face plate when set).
 * Face plates that are rgba dark slate map to a solid slate hex for contrast tests.
 */
export function faceBackgroundForValue(value: number): number {
  const style = styleForValue(value);
  if (value <= 4) return 0x0f172a;
  return style.color;
}
