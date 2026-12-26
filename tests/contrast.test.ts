import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../src/render/contrast';
import { faceBackgroundForValue, textColorForValue } from '../src/render/colors';
import { outlineForValue } from '../src/render/tileAppearance';
import { WIN_TILE } from '../src/engine/win';

describe('tile numeral contrast', () => {
  it('keeps 2 and 4 numerals at ≥4.5:1 against glass face + outline', () => {
    for (const v of [2, 4]) {
      expect(contrastRatio(textColorForValue(v), faceBackgroundForValue(v))).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(contrastRatio(textColorForValue(v), outlineForValue(v))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps every power-of-two face from 2^1 through 2^33 at ≥4.5:1', () => {
    for (let exp = 1; exp <= 33; exp++) {
      const v = 2 ** exp;
      const ratio = contrastRatio(textColorForValue(v), faceBackgroundForValue(v));
      expect(ratio, `2^${exp}=${v}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(WIN_TILE).toBe(2 ** 33);
  });
});
