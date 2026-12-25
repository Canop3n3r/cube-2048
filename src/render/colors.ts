export interface TileStyle {
  color: number;
  emissive: number;
  opacity: number;
  emissiveIntensity: number;
}

const STYLES: Record<number, TileStyle> = {
  // Low values: softer / slightly translucent, but still readable on phone screens
  2: { color: 0xe8edf5, emissive: 0x6a7388, opacity: 0.82, emissiveIntensity: 0.22 },
  4: { color: 0xd6e0ef, emissive: 0x5a6a82, opacity: 0.86, emissiveIntensity: 0.26 },
  8: { color: 0x8ee4d3, emissive: 0x1a6c60, opacity: 0.9, emissiveIntensity: 0.32 },
  16: { color: 0x5eead4, emissive: 0x0f6f62, opacity: 0.96, emissiveIntensity: 0.4 },
  32: { color: 0x38bdf8, emissive: 0x0c4a6e, opacity: 0.98, emissiveIntensity: 0.45 },
  64: { color: 0x818cf8, emissive: 0x343a8a, opacity: 0.99, emissiveIntensity: 0.5 },
  128: { color: 0xc084fc, emissive: 0x5a2a8a, opacity: 1, emissiveIntensity: 0.58 },
  256: { color: 0xf472b6, emissive: 0x7a2a58, opacity: 1, emissiveIntensity: 0.62 },
  512: { color: 0xfb7185, emissive: 0x8a2840, opacity: 1, emissiveIntensity: 0.68 },
  1024: { color: 0xfbbf24, emissive: 0x8a5a10, opacity: 1, emissiveIntensity: 0.75 },
  2048: { color: 0xf59e0b, emissive: 0xaa6800, opacity: 1, emissiveIntensity: 0.9 },
  4096: { color: 0xff6b6b, emissive: 0x8a2020, opacity: 1, emissiveIntensity: 0.72 },
  8192: { color: 0xff8c42, emissive: 0x8a4010, opacity: 1, emissiveIntensity: 0.74 },
  16384: { color: 0xffd43b, emissive: 0x8a6a10, opacity: 1, emissiveIntensity: 0.76 },
  32768: { color: 0x69db7c, emissive: 0x186028, opacity: 1, emissiveIntensity: 0.7 },
  65536: { color: 0x22d3ee, emissive: 0x0e4a5c, opacity: 1, emissiveIntensity: 0.72 },
  131072: { color: 0x60a5fa, emissive: 0x1e3a8a, opacity: 1, emissiveIntensity: 0.74 },
  262144: { color: 0xa78bfa, emissive: 0x4c1d95, opacity: 1, emissiveIntensity: 0.76 },
  524288: { color: 0xe879f9, emissive: 0x701a75, opacity: 1, emissiveIntensity: 0.78 },
  1048576: { color: 0xfb7185, emissive: 0x9f1239, opacity: 1, emissiveIntensity: 0.8 },
  2097152: { color: 0xf43f5e, emissive: 0x881337, opacity: 1, emissiveIntensity: 0.82 },
  4194304: { color: 0xf97316, emissive: 0x9a3412, opacity: 1, emissiveIntensity: 0.84 },
  8388608: { color: 0xeab308, emissive: 0x854d0e, opacity: 1, emissiveIntensity: 0.86 },
  16777216: { color: 0x84cc16, emissive: 0x3f6212, opacity: 1, emissiveIntensity: 0.86 },
  33554432: { color: 0x14b8a6, emissive: 0x115e59, opacity: 1, emissiveIntensity: 0.88 },
  67108864: { color: 0x06b6d4, emissive: 0x155e75, opacity: 1, emissiveIntensity: 0.88 },
  134217728: { color: 0x3b82f6, emissive: 0x1e3a8a, opacity: 1, emissiveIntensity: 0.9 },
  268435456: { color: 0x8b5cf6, emissive: 0x5b21b6, opacity: 1, emissiveIntensity: 0.9 },
  536870912: { color: 0xd946ef, emissive: 0x86198f, opacity: 1, emissiveIntensity: 0.92 },
  1073741824: { color: 0xec4899, emissive: 0x9d174d, opacity: 1, emissiveIntensity: 0.94 },
  2147483648: { color: 0xf43f5e, emissive: 0x9f1239, opacity: 1, emissiveIntensity: 0.95 },
  // 2048³ win tile
  8589934592: { color: 0xfbbf24, emissive: 0xb45309, opacity: 1, emissiveIntensity: 1.0 },
};

const FALLBACK_PALETTE: TileStyle[] = [
  { color: 0xff6b6b, emissive: 0x5c1010, opacity: 1, emissiveIntensity: 0.7 },
  { color: 0xffa94d, emissive: 0x5c3010, opacity: 1, emissiveIntensity: 0.7 },
  { color: 0xffd43b, emissive: 0x5c4a10, opacity: 1, emissiveIntensity: 0.72 },
  { color: 0x69db7c, emissive: 0x10401a, opacity: 1, emissiveIntensity: 0.68 },
  { color: 0x4dabf7, emissive: 0x103050, opacity: 1, emissiveIntensity: 0.68 },
  { color: 0xda77f2, emissive: 0x401050, opacity: 1, emissiveIntensity: 0.7 },
];

export function styleForValue(value: number): TileStyle {
  if (STYLES[value]) return STYLES[value]!;
  const log = Math.log2(value);
  if (!Number.isFinite(log) || value <= 0) {
    return FALLBACK_PALETTE[0]!;
  }
  const idx = Math.floor(Math.abs(log)) % FALLBACK_PALETTE.length;
  const base = FALLBACK_PALETTE[idx]!;
  // Slight intensity ramp as values climb past the explicit table.
  const boost = Math.min(0.25, Math.max(0, (log - 12) * 0.015));
  return {
    ...base,
    emissiveIntensity: Math.min(1, base.emissiveIntensity + boost),
  };
}

export function textColorForValue(value: number): string {
  if (value <= 4) return '#0c1220';
  if (value <= 8) return '#0a1f1c';
  return '#ffffff';
}
