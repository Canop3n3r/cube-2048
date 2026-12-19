/** Unit quaternion as [x, y, z, w]. */
export type Quat = [number, number, number, number];

/** Continuous 3×3 rotation matrix, row-major (local → world). */
export type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number,
];

export const IDENTITY_QUAT: Quat = [0, 0, 0, 1];

export function quatClone(q: Quat): Quat {
  return [q[0], q[1], q[2], q[3]];
}

export function quatNormalize(q: Quat): Quat {
  const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

export function quatMultiply(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

/** Quaternion from axis-angle (axis should be unit). */
export function quatFromAxisAngle(
  axis: readonly [number, number, number],
  angle: number,
): Quat {
  const half = angle * 0.5;
  const s = Math.sin(half);
  return quatNormalize([axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(half)]);
}

/** Convert quaternion to row-major rotation matrix (local → world). */
export function quatToMatrix(q: Quat): Mat3 {
  const [x, y, z, w] = quatNormalize(q);
  const xx = x * x;
  const yy = y * y;
  const zz = z * z;
  const xy = x * y;
  const xz = x * z;
  const yz = y * z;
  const wx = w * x;
  const wy = w * y;
  const wz = w * z;
  return [
    1 - 2 * (yy + zz),
    2 * (xy - wz),
    2 * (xz + wy),
    2 * (xy + wz),
    1 - 2 * (xx + zz),
    2 * (yz - wx),
    2 * (xz - wy),
    2 * (yz + wx),
    1 - 2 * (xx + yy),
  ];
}

/** Build quaternion from a row-major rotation matrix. */
export function quatFromMatrix(m: Mat3 | readonly number[]): Quat {
  const m00 = m[0]!;
  const m01 = m[1]!;
  const m02 = m[2]!;
  const m10 = m[3]!;
  const m11 = m[4]!;
  const m12 = m[5]!;
  const m20 = m[6]!;
  const m21 = m[7]!;
  const m22 = m[8]!;
  const trace = m00 + m11 + m22;
  let x: number;
  let y: number;
  let z: number;
  let w: number;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    w = 0.25 / s;
    x = (m21 - m12) * s;
    y = (m02 - m20) * s;
    z = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    w = (m21 - m12) / s;
    x = 0.25 * s;
    y = (m01 + m10) / s;
    z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    w = (m02 - m20) / s;
    x = (m01 + m10) / s;
    y = 0.25 * s;
    z = (m12 + m21) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    w = (m10 - m01) / s;
    x = (m02 + m20) / s;
    y = (m12 + m21) / s;
    z = 0.25 * s;
  }
  return quatNormalize([x, y, z, w]);
}

/**
 * Integrate quaternion by world-space angular velocity (rad/s) over dt.
 * ω = (wx, wy, wz) in world coords; q' = 0.5 * ω_quat * q
 */
export function integrateQuat(q: Quat, omega: readonly [number, number, number], dt: number): Quat {
  const [wx, wy, wz] = omega;
  const speed = Math.hypot(wx, wy, wz);
  if (speed < 1e-10 || dt <= 0) return quatNormalize(q);
  const axis: [number, number, number] = [wx / speed, wy / speed, wz / speed];
  const delta = quatFromAxisAngle(axis, speed * dt);
  // World-space: apply delta on the left
  return quatNormalize(quatMultiply(delta, q));
}

export function matTranspose(m: Mat3): Mat3 {
  return [
    m[0], m[3], m[6],
    m[1], m[4], m[7],
    m[2], m[5], m[8],
  ];
}

export function matVec(m: Mat3, v: readonly [number, number, number]): [number, number, number] {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

export function quatAlmostEqual(a: Quat, b: Quat, eps = 1e-5): boolean {
  // q and -q represent the same rotation
  const d1 = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3]);
  const d2 = Math.hypot(a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]);
  return Math.min(d1, d2) < eps;
}
