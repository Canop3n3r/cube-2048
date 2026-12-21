import { integrateQuat, quatClone, type Quat } from './quat';

/**
 * Minimal free-spin step used to prove move/merge lifecycle never rolls
 * orientation backward. Matches GameScene's integrate path (no damping).
 */
export function advanceOrientation(
  quat: Quat,
  omega: readonly [number, number, number],
  dt: number,
): Quat {
  return integrateQuat(quat, omega, dt);
}

/**
 * Contract for compress/merge completion:
 * never restore a captured quaternion — keep whatever the live spin reached.
 * (The old bug wrote `captured` back and caused a visible lurch.)
 */
export function orientationAfterMove(
  live: Quat,
  _capturedAtMoveStart: Quat,
): Quat {
  return quatClone(live);
}

/** Dot product of two quats (absolute — q and -q are the same rotation). */
export function quatAbsDot(a: Quat, b: Quat): number {
  return Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
}
