import { describe, expect, it } from 'vitest';
import {
  advanceOrientation,
  orientationAfterMove,
  quatAbsDot,
} from '../src/engine/orientationLive';
import { IDENTITY_QUAT, quatClone } from '../src/engine/quat';

describe('orientation live during moves', () => {
  it('never rolls quaternion backward when a move completes mid-spin', () => {
    let live = quatClone(IDENTITY_QUAT);
    const omega: [number, number, number] = [0.6, -0.35, 0.25];
    const capturedAtMoveStart = quatClone(live);

    // Spin continues while the tile slide animates (~280ms).
    for (let i = 0; i < 18; i++) {
      live = advanceOrientation(live, omega, 1 / 60);
    }

    const after = orientationAfterMove(live, capturedAtMoveStart);
    expect(quatAbsDot(after, live)).toBeGreaterThan(0.9999);
    // The old capture-restore bug would have lost this rotational progress.
    expect(quatAbsDot(after, capturedAtMoveStart)).toBeLessThan(0.999);
  });

  it('keeps accumulating rotation across rapid interrupted moves', () => {
    let live = quatClone(IDENTITY_QUAT);
    const omega: [number, number, number] = [0, 0.9, 0];
    const checkpoints: ReturnType<typeof quatClone>[] = [];

    for (let move = 0; move < 3; move++) {
      const captured = quatClone(live);
      for (let i = 0; i < 10; i++) {
        live = advanceOrientation(live, omega, 1 / 60);
      }
      // Interrupt / complete must keep live quat (no restore).
      live = orientationAfterMove(live, captured);
      checkpoints.push(quatClone(live));
    }

    expect(quatAbsDot(checkpoints[0]!, IDENTITY_QUAT)).toBeLessThan(0.999);
    expect(quatAbsDot(checkpoints[2]!, checkpoints[0]!)).toBeLessThan(0.999);
    expect(quatAbsDot(checkpoints[2]!, checkpoints[1]!)).toBeLessThan(0.999);
  });

  it('documents the old bug: restoring the capture loses spin progress', () => {
    let live = quatClone(IDENTITY_QUAT);
    const omega: [number, number, number] = [0.5, 0.2, -0.1];
    const captured = quatClone(live);
    for (let i = 0; i < 15; i++) live = advanceOrientation(live, omega, 1 / 60);
    const buggyRestore = quatClone(captured);
    expect(quatAbsDot(buggyRestore, live)).toBeLessThan(0.999);
    expect(quatAbsDot(orientationAfterMove(live, captured), live)).toBeGreaterThan(0.9999);
  });
});