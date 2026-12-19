import { describe, expect, it } from 'vitest';
import {
  IDENTITY,
  allOrientations,
  getAllOrientations,
  orientationsEqual,
  quatFromDiscreteMatrix,
  screenToLocalAxis,
  screenVectorToLocalAxis,
  snapQuatToNearest,
  snapToNearestOrientation,
} from '../src/engine/rotation';
import { IDENTITY_QUAT, integrateQuat, quatToMatrix } from '../src/engine/quat';

describe('rotation / free orientation', () => {
  it('has exactly 24 discrete cube-group orientations', () => {
    expect(allOrientations()).toHaveLength(24);
    expect(getAllOrientations()).toHaveLength(24);
  });

  it('identity maps cardinal swipes to world axes', () => {
    expect(screenToLocalAxis(IDENTITY, 'right')).toEqual({ axis: 0, sign: 1 });
    expect(screenToLocalAxis(IDENTITY, 'left')).toEqual({ axis: 0, sign: -1 });
    expect(screenToLocalAxis(IDENTITY, 'up')).toEqual({ axis: 1, sign: 1 });
    expect(screenToLocalAxis(IDENTITY, 'down')).toEqual({ axis: 1, sign: -1 });
  });

  it('projects arbitrary screen vectors through free quaternion', () => {
    // Identity: flick right → +X
    expect(screenVectorToLocalAxis(IDENTITY_QUAT, [40, 0, 0])).toEqual({
      axis: 0,
      sign: 1,
    });
    // Flick up in screen space (negative screen Y → world +Y)
    expect(screenVectorToLocalAxis(IDENTITY_QUAT, [0, 40, 0])).toEqual({
      axis: 1,
      sign: 1,
    });
  });

  it('maps screen flick through a tilted quaternion (no snap)', () => {
    // Rotate 90° about Y: local Z becomes reachable via screen X
    let q = IDENTITY_QUAT;
    q = integrateQuat(q, [0, Math.PI / 2, 0], 1);
    const local = screenVectorToLocalAxis(q, [50, 0, 0]);
    expect(local.axis).toBe(2);
  });

  it('integration does not snap to discrete 90° faces', () => {
    let q = IDENTITY_QUAT;
    q = integrateQuat(q, [0.4, 0.7, -0.2], 0.35);
    const m = quatToMatrix(q);
    // Not a discrete cube-group matrix (entries not all near 0/±1 with exactly one ±1 per row)
    const snapped = snapToNearestOrientation(m);
    // Frobenius distance to nearest discrete should be > 0 (we're between faces)
    let dist = 0;
    for (let i = 0; i < 9; i++) dist += (m[i]! - snapped[i]!) ** 2;
    expect(dist).toBeGreaterThan(0.05);
  });

  it('snaps a free quaternion to a discrete cube orientation', () => {
    let q = IDENTITY_QUAT;
    q = integrateQuat(q, [0.4, 0.7, -0.2], 0.2);
    const snapped = snapQuatToNearest(q);
    const m = quatToMatrix(snapped);
    // Discrete matrices have a single ±1 per row/column
    for (let r = 0; r < 3; r++) {
      const row = [m[r * 3]!, m[r * 3 + 1]!, m[r * 3 + 2]!].map((v) => Math.abs(Math.round(v)));
      expect(row.reduce((a, b) => a + b, 0)).toBe(1);
    }
  });

  it('legacy discrete matrix converts to quaternion', () => {
    const q = quatFromDiscreteMatrix([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    expect(orientationsEqual(q, IDENTITY)).toBe(true);
  });

  it('snap helper still finds nearest of 24 (unused by gameplay)', () => {
    const noisy = [0.9, 0, 0, 0, 0.95, 0, 0, 0, 1];
    const snapped = snapToNearestOrientation(noisy);
    expect(snapped.join(',')).toBe('1,0,0,0,1,0,0,0,1');
  });

  it('all discrete orientations are unique', () => {
    const all = getAllOrientations();
    const keys = new Set(all.map((m) => m.join(',')));
    expect(keys.size).toBe(24);
  });
});
