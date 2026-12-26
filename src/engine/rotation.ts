import type { Orientation, ScreenDir, SignedAxis } from './types';
import {
  IDENTITY_QUAT,
  type Mat3,
  matTranspose,
  matVec,
  quatFromMatrix,
  quatToMatrix,
} from './quat';

/** Identity orientation (no rotation). */
export const IDENTITY: Orientation = IDENTITY_QUAT;

/** Discrete cube-group matrices (still used by unit tests / diagnostics). */
export type DiscreteOrientation = readonly [
  number, number, number,
  number, number, number,
  number, number, number,
];

const IDENTITY_MAT: DiscreteOrientation = [
  1, 0, 0,
  0, 1, 0,
  0, 0, 1,
];

function matMul(a: DiscreteOrientation, b: DiscreteOrientation): DiscreteOrientation {
  const out = new Array(9).fill(0);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] =
        a[r * 3 + 0]! * b[0 * 3 + c]! +
        a[r * 3 + 1]! * b[1 * 3 + c]! +
        a[r * 3 + 2]! * b[2 * 3 + c]!;
    }
  }
  return out as unknown as DiscreteOrientation;
}

function det3(m: DiscreteOrientation): number {
  return (
    m[0]! * (m[4]! * m[8]! - m[5]! * m[7]!) -
    m[1]! * (m[3]! * m[8]! - m[5]! * m[6]!) +
    m[2]! * (m[3]! * m[7]! - m[4]! * m[6]!)
  );
}

const ROT_X_POS: DiscreteOrientation = [1, 0, 0, 0, 0, -1, 0, 1, 0];
const ROT_X_NEG: DiscreteOrientation = [1, 0, 0, 0, 0, 1, 0, -1, 0];
const ROT_Y_POS: DiscreteOrientation = [0, 0, 1, 0, 1, 0, -1, 0, 0];
const ROT_Y_NEG: DiscreteOrientation = [0, 0, -1, 0, 1, 0, 1, 0, 0];
const ROT_Z_POS: DiscreteOrientation = [0, -1, 0, 1, 0, 0, 0, 0, 1];
const ROT_Z_NEG: DiscreteOrientation = [0, 1, 0, -1, 0, 0, 0, 0, 1];

const GENERATORS = [ROT_X_POS, ROT_X_NEG, ROT_Y_POS, ROT_Y_NEG, ROT_Z_POS, ROT_Z_NEG];

function matKey(m: DiscreteOrientation): string {
  return m.map((x) => (Object.is(x, -0) ? 0 : x)).join(',');
}

/** All 24 orientations of the cube rotation group (discrete). */
export function allOrientations(): DiscreteOrientation[] {
  const seen = new Map<string, DiscreteOrientation>();
  const queue: DiscreteOrientation[] = [IDENTITY_MAT];
  seen.set(matKey(IDENTITY_MAT), IDENTITY_MAT);

  while (queue.length > 0) {
    const cur = queue.pop()!;
    for (const g of GENERATORS) {
      const next = matMul(g, cur);
      const snapped = next.map((x) => Math.round(x)) as unknown as DiscreteOrientation;
      if (Math.abs(det3(snapped) - 1) > 0.5) continue;
      const key = matKey(snapped);
      if (!seen.has(key)) {
        seen.set(key, snapped);
        queue.push(snapped);
      }
    }
  }

  if (seen.size !== 24) {
    throw new Error(`Expected 24 orientations, got ${seen.size}`);
  }
  return [...seen.values()];
}

const CACHED_ORIENTATIONS = allOrientations();

export function getAllOrientations(): readonly DiscreteOrientation[] {
  return CACHED_ORIENTATIONS;
}

/** World-space unit vector for a cardinal screen direction. */
export function screenDirToWorld(dir: ScreenDir): [number, number, number] {
  switch (dir) {
    case 'right':
      return [1, 0, 0];
    case 'left':
      return [-1, 0, 0];
    case 'up':
      return [0, 1, 0];
    case 'down':
      return [0, -1, 0];
  }
}

/**
 * Project an arbitrary screen-space vector through the inverse of the free
 * orientation to the closest of the 6 local cube axes (±X, ±Y, ±Z).
 *
 * `orientation` is a unit quaternion from cube-local to view space.
 * `screen` is typically (dx, -dy, 0) in pixels (Y flipped to view-up).
 */
export function screenVectorToLocalAxis(
  orientation: Orientation,
  screen: readonly [number, number, number],
): SignedAxis {
  const R = quatToMatrix(orientation);
  const len = Math.hypot(screen[0], screen[1], screen[2]) || 1;
  const view: [number, number, number] = [
    screen[0] / len,
    screen[1] / len,
    screen[2] / len,
  ];
  const local = matVec(matTranspose(R), view);
  const abs = [Math.abs(local[0]), Math.abs(local[1]), Math.abs(local[2])];
  let axis: 0 | 1 | 2 = 0;
  if (abs[1]! >= abs[0]! && abs[1]! >= abs[2]!) axis = 1;
  else if (abs[2]! >= abs[0]! && abs[2]! >= abs[1]!) axis = 2;
  const sign = (local[axis]! >= 0 ? 1 : -1) as 1 | -1;
  return { axis, sign };
}

/** Cardinal screen direction → local axis via free quaternion. */
export function screenToLocalAxis(
  orientation: Orientation,
  dir: ScreenDir,
): SignedAxis {
  return screenVectorToLocalAxis(orientation, screenDirToWorld(dir));
}

/**
 * World-space angular impulse axis for a screen flick (camera looks down −Z).
 * Flick right → tumble around +Y, etc. Returns a unit axis (or null if tiny).
 */
export function flickImpulseAxis(
  screenDx: number,
  screenDy: number,
): [number, number, number] | null {
  // Angular velocity ω ≈ view × flick so the near face follows the finger.
  // view ≈ (0,0,-1); flick ≈ (dx, -dy, 0) → ω ≈ (-dy_screen? wait)
  // view × flick = |i j k; 0 0 -1; fx fy 0| = (fy, -fx, 0)
  // with fy = -screenDy (world up): view × (fx, -screenDy, 0) = (-screenDy, -fx, 0)
  // Simpler UX mapping matching joysticks: right→yaw Y, up→pitch X
  const fx = screenDx;
  const fy = -screenDy;
  const wx = -fy; // pitch
  const wy = fx; // yaw follows swipe
  const len = Math.hypot(wx, wy);
  if (len < 1e-6) return null;
  return [wx / len, wy / len, 0];
}

/** Snap a free quaternion to the nearest of the 24 cube-group orientations. */
export function snapQuatToNearest(q: Orientation): Orientation {
  const m = quatToMatrix(q);
  return quatFromDiscreteMatrix(snapToNearestOrientation(m));
}

/** Discrete snap helper for matrices. */
export function snapToNearestOrientation(m: Mat3 | number[]): DiscreteOrientation {
  let best = CACHED_ORIENTATIONS[0]!;
  let bestDot = -Infinity;
  for (const cand of CACHED_ORIENTATIONS) {
    let dot = 0;
    for (let i = 0; i < 9; i++) dot += m[i]! * cand[i]!;
    if (dot > bestDot) {
      bestDot = dot;
      best = cand;
    }
  }
  return best;
}

export function orientationFromBasis(
  x: readonly [number, number, number],
  y: readonly [number, number, number],
  z: readonly [number, number, number],
): Orientation {
  return quatFromMatrix([
    x[0], y[0], z[0],
    x[1], y[1], z[1],
    x[2], y[2], z[2],
  ]);
}

export function basisFromOrientation(o: Orientation): {
  x: [number, number, number];
  y: [number, number, number];
  z: [number, number, number];
} {
  const m = quatToMatrix(o);
  return {
    x: [m[0], m[3], m[6]],
    y: [m[1], m[4], m[7]],
    z: [m[2], m[5], m[8]],
  };
}

export function orientationsEqual(a: Orientation, b: Orientation, eps = 1e-5): boolean {
  const d1 = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3]);
  const d2 = Math.hypot(a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]);
  return Math.min(d1, d2) < eps;
}

/** Convert legacy discrete matrix to free quaternion. */
export function quatFromDiscreteMatrix(m: readonly number[]): Orientation {
  return quatFromMatrix(m as Mat3);
}

export { quatToMatrix, matMul, matVec, matTranspose };
