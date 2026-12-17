export interface TileStyle {
  color: number;
  emissive: number;
  opacity: number;
  emissiveIntensity: number;
}

const STYLES: Record<number, TileStyle> = {
  // Low values: softer / slightly translucent, but still readable on phone screens
  2: { color: 0xd5dbe6, emissive: 0x3a4254, opacity: 0.78, emissiveIntensity: 0.18 },
  4: { color: 0xc5d0e0, emissive: 0x3a4860, opacity: 0.82, emissiveIntensity: 0.22 },
  8: { color: 0x7dd3c0, emissive: 0x1a5c52, opacity: 0.88, emissiveIntensity: 0.28 },
  16: { color: 0x5eead4, emissive: 0x0f6f62, opacity: 0.95, emissiveIntensity: 0.38 },
  32: { color: 0x38bdf8, emissive: 0x0c4a6e, opacity: 0.97, emissiveIntensity: 0.42 },
  64: { color: 0x818cf8, emissive: 0x343a8a, opacity: 0.98, emissiveIntensity: 0.48 },
  128: { color: 0xc084fc, emissive: 0x5a2a8a, opacity: 1, emissiveIntensity: 0.55 },
  256: { color: 0xf472b6, emissive: 0x7a2a58, opacity: 1, emissiveIntensity: 0.6 },
  512: { color: 0xfb7185, emissive: 0x8a2840, opacity: 1, emissiveIntensity: 0.65 },
  1024: { color: 0xfbbf24, emissive: 0x8a5a10, opacity: 1, emissiveIntensity: 0.72 },
  2048: { color: 0xf59e0b, emissive: 0xaa6800, opacity: 1, emissiveIntensity: 0.85 },
};

export function styleForValue(value: number): TileStyle {
  if (STYLES[value]) return STYLES[value]!;
  // Beyond 2048: cycle through vivid golds/reds
  const hueShift = Math.log2(value) % 6;
  const palette = [
    { color: 0xff6b6b, emissive: 0x5c1010, opacity: 1, emissiveIntensity: 0.65 },
    { color: 0xffa94d, emissive: 0x5c3010, opacity: 1, emissiveIntensity: 0.65 },
    { color: 0xffd43b, emissive: 0x5c4a10, opacity: 1, emissiveIntensity: 0.7 },
    { color: 0x69db7c, emissive: 0x10401a, opacity: 1, emissiveIntensity: 0.6 },
    { color: 0x4dabf7, emissive: 0x103050, opacity: 1, emissiveIntensity: 0.6 },
    { color: 0xda77f2, emissive: 0x401050, opacity: 1, emissiveIntensity: 0.65 },
  ];
  return palette[Math.floor(hueShift) % palette.length]!;
}

export function textColorForValue(value: number): string {
  if (value <= 4) return '#1a1e28';
  return '#ffffff';
}
