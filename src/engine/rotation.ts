import type { Orientation, ScreenDir, SignedAxis } from './types';

/** Identity orientation: local axes aligned with world. */
export const IDENTITY: Orientation = [
  1, 0, 0,
  0, 1, 0,
  0, 0, 1,
];

function matMul(a: Orientation, b: Orientation): Orientation {
  const out = new Array(9).fill(0);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] =
        a[r * 3 + 0]! * b[0 * 3 + c]! +
        a[r * 3 + 1]! * b[1 * 3 + c]! +
        a[r * 3 + 2]! * b[2 * 3 + c]!;
    }
  }
  return out as unknown as Orientation;
}

function matVec(m: Orientation, v: readonly [number, number, number]): [number, number, number] {
  return [
    m[0]! * v[0] + m[1]! * v[1] + m[2]! * v[2],
    m[3]! * v[0] + m[4]! * v[1] + m[5]! * v[2],
    m[6]! * v[0] + m[7]! * v[1] + m[8]! * v[2],
  ];
}

function matTranspose(m: Orientation): Orientation {
  return [
    m[0]!, m[3]!, m[6]!,
    m[1]!, m[4]!, m[7]!,
    m[2]!, m[5]!, m[8]!,
  ];
}

function det3(m: Orientation): number {
  return (
    m[0]! * (m[4]! * m[8]! - m[5]! * m[7]!) -
    m[1]! * (m[3]! * m[8]! - m[5]! * m[6]!) +
    m[2]! * (m[3]! * m[7]! - m[4]! * m[6]!)
  );
}

/** 90° rotation about world +X (right-hand). */
const ROT_X_POS: Orientation = [
  1, 0, 0,
  0, 0, -1,
  0, 1, 0,
];

/** 90° rotation about world −X. */
const ROT_X_NEG: Orientation = [
  1, 0, 0,
  0, 0, 1,
  0, -1, 0,
];

/** 90° rotation about world +Y. */
const ROT_Y_POS: Orientation = [
  0, 0, 1,
  0, 1, 0,
  -1, 0, 0,
];

/** 90° rotation about world −Y. */
const ROT_Y_NEG: Orientation = [
  0, 0, -1,
  0, 1, 0,
  1, 0, 0,
];

/** 90° rotation about world +Z. */
const ROT_Z_POS: Orientation = [
  0, -1, 0,
  1, 0, 0,
  0, 0, 1,
];

/** 90° rotation about world −Z. */
const ROT_Z_NEG: Orientation = [
  0, 1, 0,
  -1, 0, 0,
  0, 0, 1,
];

const GENERATORS = [ROT_X_POS, ROT_X_NEG, ROT_Y_POS, ROT_Y_NEG, ROT_Z_POS, ROT_Z_NEG];

function matKey(m: Orientation): string {
  return m.map((x) => (Object.is(x, -0) ? 0 : x)).join(',');
}

/** All 24 orientations of the cube rotation group. */
export function allOrientations(): Orientation[] {
  const seen = new Map<string, Orientation>();
  const queue: Orientation[] = [IDENTITY];
  seen.set(matKey(IDENTITY), IDENTITY);

  while (queue.length > 0) {
    const cur = queue.pop()!;
    for (const g of GENERATORS) {
      const next = matMul(g, cur);
      // Snap tiny float noise (shouldn't happen with ±1,0)
      const snapped = next.map((x) => Math.round(x)) as unknown as Orientation;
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

export function getAllOrientations(): readonly Orientation[] {
  return CACHED_ORIENTATIONS;
}

/** World-space unit vector for a screen swipe. */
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
 * Map a screen swipe through the current orientation to a local signed axis.
 * local = Rᵀ · worldSwipe
 */
export function screenToLocalAxis(
  orientation: Orientation,
  dir: ScreenDir,
): SignedAxis {
  const world = screenDirToWorld(dir);
  const local = matVec(matTranspose(orientation), world);
  const abs = local.map(Math.abs);
  let axis = 0 as 0 | 1 | 2;
  if (abs[1]! >= abs[0]! && abs[1]! >= abs[2]!) axis = 1;
  else if (abs[2]! >= abs[0]! && abs[2]! >= abs[1]!) axis = 2;
  else axis = 0;
  const sign = (local[axis]! >= 0 ? 1 : -1) as 1 | -1;
  return { axis, sign };
}

/**
 * Apply a 90° tumble in the swipe direction (world space), then compose onto orientation.
 * Swipe right → −90° about Y (front face tumbles right).
 * Swipe left  → +90° about Y
 * Swipe up    → +90° about X
 * Swipe down  → −90° about X
 */
export function tumbleOrientation(
  orientation: Orientation,
  dir: ScreenDir,
): Orientation {
  let rot: Orientation;
  switch (dir) {
    case 'right':
      rot = ROT_Y_NEG;
      break;
    case 'left':
      rot = ROT_Y_POS;
      break;
    case 'up':
      rot = ROT_X_POS;
      break;
    case 'down':
      rot = ROT_X_NEG;
      break;
  }
  const next = matMul(rot, orientation).map((x) => Math.round(x)) as unknown as Orientation;
  return next;
}

/** Convert a free 3×3 matrix (from quaternion) to nearest cube orientation. */
export function snapToNearestOrientation(m: Orientation | number[]): Orientation {
  let best = CACHED_ORIENTATIONS[0]!;
  let bestDot = -Infinity;
  for (const cand of CACHED_ORIENTATIONS) {
    // Frobenius inner product
    let dot = 0;
    for (let i = 0; i < 9; i++) dot += m[i]! * cand[i]!;
    if (dot > bestDot) {
      bestDot = dot;
      best = cand;
    }
  }
  return best;
}

/** Build orientation matrix from Three.js-style basis (columns = images of local axes). */
export function orientationFromBasis(
  x: readonly [number, number, number],
  y: readonly [number, number, number],
  z: readonly [number, number, number],
): Orientation {
  return [
    x[0], y[0], z[0],
    x[1], y[1], z[1],
    x[2], y[2], z[2],
  ];
}

/** Extract column vectors (local axes in world space). */
export function basisFromOrientation(o: Orientation): {
  x: [number, number, number];
  y: [number, number, number];
  z: [number, number, number];
} {
  return {
    x: [o[0]!, o[3]!, o[6]!],
    y: [o[1]!, o[4]!, o[7]!],
    z: [o[2]!, o[5]!, o[8]!],
  };
}

export function orientationsEqual(a: Orientation, b: Orientation): boolean {
  for (let i = 0; i < 9; i++) if (a[i] !== b[i]) return false;
  return true;
}

export { matMul, matVec, matTranspose };
