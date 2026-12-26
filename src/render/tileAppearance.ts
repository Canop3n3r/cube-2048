import type { TileStyle } from './colors';
import { styleForValue, textColorForValue } from './colors';
import { formatTileLabel, tileLabelFontSize } from '../engine/win';

/** Dark halo for bright numerals. */
export const NUMERAL_OUTLINE_DARK = '#0b1220';
/** Light halo for dark numerals on pale glass. */
export const NUMERAL_OUTLINE_LIGHT = '#f8fafc';
/** @deprecated alias — prefer outlineForValue */
export const NUMERAL_OUTLINE = NUMERAL_OUTLINE_DARK;

/**
 * Coverage of the glass plate, separate from the numeral's coverage.
 * Low values get a stronger frost so dark digits stay readable.
 */
export function facePlateAlphaForValue(value: number): number {
  if (value <= 4) return 0.5;
  if (value <= 16) return 0.28;
  return 0.18;
}

/** @deprecated kept for tests — typical mid-tier plate alpha */
export const FACE_PLATE_ALPHA = 0.28;

export function outlineForValue(value: number): string {
  const fill = textColorForValue(value).toLowerCase();
  return fill === '#ffffff' || fill === '#f8fafc' ? NUMERAL_OUTLINE_DARK : NUMERAL_OUTLINE_LIGHT;
}

/** Material options that keep tiles see-through in the 4×4×4 volume. */
export function translucentMaterialOptions(style: TileStyle): {
  color: number;
  emissive: number;
  emissiveIntensity: number;
  transparent: true;
  opacity: number;
  depthWrite: false;
  roughness: number;
  metalness: number;
} {
  return {
    // The color map already contains the glass tint and the numeral colors.
    color: 0xffffff,
    emissive: style.emissive,
    emissiveIntensity: style.emissiveIntensity,
    transparent: true,
    opacity: Math.min(style.opacity, 0.72),
    depthWrite: false,
    roughness: 0.4,
    metalness: 0.08,
  };
}

export type TileFaceLayer = 'color' | 'alpha' | 'emissive';

/** Draw a face layer using the same glyph placement for color and both masks. */
export function drawTileFaceLayer(
  ctx: CanvasRenderingContext2D,
  value: number,
  layer: TileFaceLayer,
  size = 256,
): void {
  // Extend the tint through the clear corners so mipmaps never blend in black.
  const tint = styleForValue(value).color.toString(16).padStart(6, '0');
  ctx.fillStyle = layer === 'color' ? `#${tint}` : layer === 'alpha' ? '#000000' : '#ffffff';
  ctx.fillRect(0, 0, size, size);
  if (layer === 'alpha') {
    const pad = 32;
    ctx.fillStyle = `rgba(255,255,255,${facePlateAlphaForValue(value)})`;
    roundRect(ctx, pad, pad, size - pad * 2, size - pad * 2, 36);
    ctx.fill();
  }

  const label = formatTileLabel(value);
  const fontSize = tileLabelFontSize(label);
  ctx.font = `700 ${fontSize}px "Space Grotesk", "Avenir Next", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const x = size / 2;
  const y = size / 2 + 4;

  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = Math.max(7, fontSize * 0.14);
  const glyphMask = layer === 'alpha' ? '#ffffff' : '#000000';
  ctx.strokeStyle = layer === 'color' ? outlineForValue(value) : glyphMask;
  ctx.strokeText(label, x, y);

  ctx.fillStyle = layer === 'color' ? textColorForValue(value) : glyphMask;
  ctx.fillText(label, x, y);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
