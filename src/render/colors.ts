export interface TileStyle {
  color: number;
  emissive: number;
  opacity: number;
  emissiveIntensity: number;
}

const STYLES: Record<number, TileStyle> = {
  2: { color: 0xb8c0cc, emissive: 0x1a1e28, opacity: 0.55, emissiveIntensity: 0.05 },
  4: { color: 0x9aa8bc, emissive: 0x1a2230, opacity: 0.6, emissiveIntensity: 0.06 },
  8: { color: 0x7dd3c0, emissive: 0x0d3d36, opacity: 0.72, emissiveIntensity: 0.12 },
  16: { color: 0x5eead4, emissive: 0x0f4f46, opacity: 0.88, emissiveIntensity: 0.2 },
  32: { color: 0x38bdf8, emissive: 0x0c3a5c, opacity: 0.92, emissiveIntensity: 0.28 },
  64: { color: 0x818cf8, emissive: 0x2a2f6e, opacity: 0.95, emissiveIntensity: 0.32 },
  128: { color: 0xc084fc, emissive: 0x4a1d6e, opacity: 0.97, emissiveIntensity: 0.4 },
  256: { color: 0xf472b6, emissive: 0x6b1d4a, opacity: 0.98, emissiveIntensity: 0.45 },
  512: { color: 0xfb7185, emissive: 0x7a1f2e, opacity: 1, emissiveIntensity: 0.5 },
  1024: { color: 0xfbbf24, emissive: 0x7a4e08, opacity: 1, emissiveIntensity: 0.55 },
  2048: { color: 0xf59e0b, emissive: 0x9a5b00, opacity: 1, emissiveIntensity: 0.7 },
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
