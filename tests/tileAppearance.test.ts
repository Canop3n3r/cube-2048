import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../src/render/contrast';
import {
  FACE_PLATE_ALPHA,
  outlineForValue,
  translucentMaterialOptions,
} from '../src/render/tileAppearance';
import { styleForValue, textColorForValue, faceBackgroundForValue } from '../src/render/colors';
import { WIN_TILE } from '../src/engine/win';

describe('translucent tile appearance', () => {
  it('keeps every power-of-two tile see-through (transparent, no depth write, opacity < 1)', () => {
    for (let exp = 1; exp <= 33; exp++) {
      const style = styleForValue(2 ** exp);
      expect(style.opacity, `palette 2^${exp}`).toBeLessThan(0.85);
      expect(style.opacity, `palette 2^${exp}`).toBeGreaterThan(0.4);
      const mat = translucentMaterialOptions(style);
      expect(mat.transparent, `2^${exp}`).toBe(true);
      expect(mat.depthWrite, `2^${exp}`).toBe(false);
      expect(mat.opacity, `2^${exp}`).toBeLessThan(1);
      expect(mat.opacity, `2^${exp}`).toBeLessThanOrEqual(0.72);
      expect(mat.opacity, `2^${exp}`).toBeGreaterThan(0.35);
      expect(mat.color, `2^${exp} leaves the color map untinted`).toBe(0xffffff);
    }
  });

  it('uses a glass face plate alpha well below opaque', () => {
    expect(FACE_PLATE_ALPHA).toBeLessThanOrEqual(0.5);
    expect(FACE_PLATE_ALPHA).toBeGreaterThan(0.15);
  });

  it('keeps numerals ≥4.5:1 against their outline halo', () => {
    for (let exp = 1; exp <= 33; exp++) {
      const v = 2 ** exp;
      const ratio = contrastRatio(textColorForValue(v), outlineForValue(v));
      expect(ratio, `2^${exp}=${v} vs outline`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps numerals ≥4.5:1 against the glass face tint through 2^33', () => {
    for (let exp = 1; exp <= 33; exp++) {
      const v = 2 ** exp;
      const ratio = contrastRatio(textColorForValue(v), faceBackgroundForValue(v));
      expect(ratio, `2^${exp}=${v}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(WIN_TILE).toBe(2 ** 33);
  });
});
