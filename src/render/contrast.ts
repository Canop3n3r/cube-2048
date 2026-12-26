/** sRGB 0–1 channel → linear. */
function toLinear(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** Relative luminance for a 0xRRGGBB color. */
export function relativeLuminance(hex: number): number {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** Parse #rrggbb or #rgb into 0xRRGGBB. */
export function parseCssHex(css: string): number {
  const raw = css.trim().replace('#', '');
  if (raw.length === 3) {
    const r = raw[0]!;
    const g = raw[1]!;
    const b = raw[2]!;
    return parseInt(r + r + g + g + b + b, 16);
  }
  return parseInt(raw.slice(0, 6), 16);
}

/** WCAG contrast ratio between two colors (hex or #rrggbb). */
export function contrastRatio(a: number | string, b: number | string): number {
  const ha = typeof a === 'string' ? parseCssHex(a) : a;
  const hb = typeof b === 'string' ? parseCssHex(b) : b;
  const la = relativeLuminance(ha);
  const lb = relativeLuminance(hb);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}
