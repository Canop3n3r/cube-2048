import { describe, expect, it } from 'vitest';
import {
  IDENTITY,
  allOrientations,
  getAllOrientations,
  orientationsEqual,
  screenToLocalAxis,
  snapToNearestOrientation,
  tumbleOrientation,
} from '../src/engine/rotation';

describe('rotation group', () => {
  it('has exactly 24 orientations', () => {
    expect(allOrientations()).toHaveLength(24);
    expect(getAllOrientations()).toHaveLength(24);
  });

  it('identity maps swipe right to +X', () => {
    expect(screenToLocalAxis(IDENTITY, 'right')).toEqual({ axis: 0, sign: 1 });
    expect(screenToLocalAxis(IDENTITY, 'left')).toEqual({ axis: 0, sign: -1 });
    expect(screenToLocalAxis(IDENTITY, 'up')).toEqual({ axis: 1, sign: 1 });
    expect(screenToLocalAxis(IDENTITY, 'down')).toEqual({ axis: 1, sign: -1 });
  });

  it('tumble right then left returns to identity', () => {
    const a = tumbleOrientation(IDENTITY, 'right');
    const b = tumbleOrientation(a, 'left');
    expect(orientationsEqual(b, IDENTITY)).toBe(true);
  });

  it('tumble up then down returns to identity', () => {
    const a = tumbleOrientation(IDENTITY, 'up');
    const b = tumbleOrientation(a, 'down');
    expect(orientationsEqual(b, IDENTITY)).toBe(true);
  });

  it('four tumbles about same axis return to identity', () => {
    let o = IDENTITY;
    for (let i = 0; i < 4; i++) o = tumbleOrientation(o, 'right');
    expect(orientationsEqual(o, IDENTITY)).toBe(true);
  });

  it('after tumble right, screen right maps to former −Z (depth)', () => {
    // After right tumble (−90° Y): former −Z local becomes +X world... 
    // local axis for screen-right should be a Z axis (depth becomes horizontal)
    const o = tumbleOrientation(IDENTITY, 'right');
    const local = screenToLocalAxis(o, 'right');
    expect(local.axis).toBe(2);
  });

  it('snap picks nearest of 24', () => {
    const noisy = IDENTITY.map((v, i) => (i === 0 ? 0.9 : v * 0.95));
    const snapped = snapToNearestOrientation(noisy);
    expect(orientationsEqual(snapped, IDENTITY)).toBe(true);
  });

  it('all orientations are unique and proper', () => {
    const all = getAllOrientations();
    const keys = new Set(all.map((m) => m.join(',')));
    expect(keys.size).toBe(24);
  });
});
