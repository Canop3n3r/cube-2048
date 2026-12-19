import { describe, expect, it } from 'vitest';
import {
  IDENTITY_QUAT,
  integrateQuat,
  quatAlmostEqual,
  quatFromAxisAngle,
  quatMultiply,
  quatNormalize,
  quatToMatrix,
} from '../src/engine/quat';

describe('quat', () => {
  it('normalizes', () => {
    const q = quatNormalize([0, 0, 0, 2]);
    expect(q[3]).toBeCloseTo(1);
  });

  it('axis-angle 90° about Y maps +Z toward +X', () => {
    const q = quatFromAxisAngle([0, 1, 0], Math.PI / 2);
    const m = quatToMatrix(q);
    // Column 2 (local Z image) ≈ (1, 0, 0)
    expect(m[2]).toBeCloseTo(1, 5);
    expect(m[5]).toBeCloseTo(0, 5);
    expect(m[8]).toBeCloseTo(0, 5);
  });

  it('integrate over full turn returns near identity', () => {
    let q = IDENTITY_QUAT;
    const steps = 40;
    for (let i = 0; i < steps; i++) {
      q = integrateQuat(q, [0, (Math.PI * 2) / steps, 0], 1);
    }
    expect(quatAlmostEqual(q, IDENTITY_QUAT, 1e-3)).toBe(true);
  });

  it('multiply identity is noop', () => {
    const q = quatFromAxisAngle([1, 0, 0], 0.3);
    const r = quatMultiply(IDENTITY_QUAT, q);
    expect(quatAlmostEqual(r, q)).toBe(true);
  });
});
