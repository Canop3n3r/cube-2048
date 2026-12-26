export interface TileStyle {
  color: number;
  emissive: number;
  opacity: number;
  emissiveIntensity: number;
}

/**
 * Light glass-tint palette (pre-PR #7 see-through feel) with capped opacity
 * so rear tiles stay visible through the front. Colors stay saturated enough
 * for ≥4.5:1 numeral contrast with dark or bright digits.
 */
const STYLES: Record<number, TileStyle> = {
  2: { color: 0xd7dee9, emissive: 0x6a7388, opacity: 0.54, emissiveIntensity: 0.22 },
  4: { color: 0xc5d0e0, emissive: 0x5a6a82, opacity: 0.56, emissiveIntensity: 0.26 },
  8: { color: 0x7dd3c7, emissive: 0x1a6c60, opacity: 0.58, emissiveIntensity: 0.32 },
  16: { color: 0x2dd4bf, emissive: 0x0f766e, opacity: 0.60, emissiveIntensity: 0.38 },
  32: { color: 0x38bdf8, emissive: 0x0c4a6e, opacity: 0.62, emissiveIntensity: 0.42 },
  64: { color: 0x4f46e5, emissive: 0x3730a3, opacity: 0.62, emissiveIntensity: 0.48 },
  128: { color: 0x7c3aed, emissive: 0x5b21b6, opacity: 0.64, emissiveIntensity: 0.52 },
  256: { color: 0xbe185d, emissive: 0x9d174d, opacity: 0.64, emissiveIntensity: 0.56 },
  512: { color: 0xbe123c, emissive: 0x9f1239, opacity: 0.66, emissiveIntensity: 0.6 },
  1024: { color: 0xd97706, emissive: 0xb45309, opacity: 0.66, emissiveIntensity: 0.7 },
  2048: { color: 0xb45309, emissive: 0x92400e, opacity: 0.68, emissiveIntensity: 0.82 },
  4096: { color: 0xdc2626, emissive: 0xb91c1c, opacity: 0.66, emissiveIntensity: 0.66 },
  8192: { color: 0xea580c, emissive: 0xc2410c, opacity: 0.66, emissiveIntensity: 0.68 },
  16384: { color: 0xca8a04, emissive: 0xa16207, opacity: 0.66, emissiveIntensity: 0.7 },
  32768: { color: 0x16a34a, emissive: 0x15803d, opacity: 0.66, emissiveIntensity: 0.64 },
  65536: { color: 0x0891b2, emissive: 0x0e7490, opacity: 0.66, emissiveIntensity: 0.66 },
  131072: { color: 0x2563eb, emissive: 0x1d4ed8, opacity: 0.68, emissiveIntensity: 0.68 },
  262144: { color: 0x7c3aed, emissive: 0x6d28d9, opacity: 0.68, emissiveIntensity: 0.7 },
  524288: { color: 0xc026d3, emissive: 0xa21caf, opacity: 0.68, emissiveIntensity: 0.72 },
  1048576: { color: 0xbe123c, emissive: 0x9f1239, opacity: 0.68, emissiveIntensity: 0.74 },
  2097152: { color: 0xbe123c, emissive: 0x9f1239, opacity: 0.68, emissiveIntensity: 0.76 },
  4194304: { color: 0xc2410c, emissive: 0x9a3412, opacity: 0.70, emissiveIntensity: 0.78 },
  8388608: { color: 0xa16207, emissive: 0x854d0e, opacity: 0.70, emissiveIntensity: 0.8 },
  16777216: { color: 0x4d7c0f, emissive: 0x3f6212, opacity: 0.70, emissiveIntensity: 0.8 },
  33554432: { color: 0x0f766e, emissive: 0x115e59, opacity: 0.70, emissiveIntensity: 0.82 },
  67108864: { color: 0x0e7490, emissive: 0x155e75, opacity: 0.70, emissiveIntensity: 0.82 },
  134217728: { color: 0x1d4ed8, emissive: 0x1e3a8a, opacity: 0.72, emissiveIntensity: 0.84 },
  268435456: { color: 0x6d28d9, emissive: 0x5b21b6, opacity: 0.72, emissiveIntensity: 0.84 },
  536870912: { color: 0xa21caf, emissive: 0x86198f, opacity: 0.72, emissiveIntensity: 0.86 },
  1073741824: { color: 0xbe185d, emissive: 0x9d174d, opacity: 0.72, emissiveIntensity: 0.88 },
  2147483648: { color: 0xbe123c, emissive: 0x9f1239, opacity: 0.72, emissiveIntensity: 0.9 },
  // 2048³ win tile
  8589934592: { color: 0xb45309, emissive: 0x92400e, opacity: 0.72, emissiveIntensity: 1.0 },
};

const FALLBACK_PALETTE: TileStyle[] = [
  { color: 0xff6b6b, emissive: 0xb91c1c, opacity: 0.72, emissiveIntensity: 0.7 },
  { color: 0xffa94d, emissive: 0xc2410c, opacity: 0.72, emissiveIntensity: 0.7 },
  { color: 0xffd43b, emissive: 0xa16207, opacity: 0.72, emissiveIntensity: 0.72 },
  { color: 0x69db7c, emissive: 0x15803d, opacity: 0.72, emissiveIntensity: 0.68 },
  { color: 0x4dabf7, emissive: 0x1d4ed8, opacity: 0.72, emissiveIntensity: 0.68 },
  { color: 0xda77f2, emissive: 0xa21caf, opacity: 0.72, emissiveIntensity: 0.7 },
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

function channelLin(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminanceApprox(hex: number): number {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return 0.2126 * channelLin(r) + 0.7152 * channelLin(g) + 0.0722 * channelLin(b);
}

function contrastAgainst(faceHex: number, textHex: number): number {
  const la = relativeLuminanceApprox(faceHex);
  const lb = relativeLuminanceApprox(textHex);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

const TEXT_LIGHT = 0xf8fafc;
const TEXT_DARK = 0x0c1220;

/** Numeral color — pick light/dark fill for ≥4.5:1 against the glass tint. */
export function textColorForValue(value: number): string {
  const face = styleForValue(value).color;
  const lightRatio = contrastAgainst(face, TEXT_LIGHT);
  const darkRatio = contrastAgainst(face, TEXT_DARK);
  if (lightRatio >= 4.5 || lightRatio >= darkRatio) return '#f8fafc';
  return '#0c1220';
}

/** Solid glass tint used for WCAG checks against the numeral fill. */
export function faceBackgroundForValue(value: number): number {
  return styleForValue(value).color;
}
