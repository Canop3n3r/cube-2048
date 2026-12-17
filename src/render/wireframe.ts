import * as THREE from 'three';
import { SIZE } from '../engine/grid';

/** Minimal outer wireframe + subtle corner ticks for the 4×4×4 volume. */
export function createWireframe(cellSize: number): THREE.Group {
  const group = new THREE.Group();
  const extent = SIZE * cellSize;
  const half = extent / 2;
  const color = 0x3a4558;

  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(extent, extent, extent));
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.45,
    }),
  );
  group.add(line);

  // Corner ticks
  const tick = cellSize * 0.22;
  const tickMat = new THREE.LineBasicMaterial({
    color: 0x5eead4,
    transparent: true,
    opacity: 0.35,
  });
  const corners: Array<[number, number, number]> = [];
  for (const x of [-half, half]) {
    for (const y of [-half, half]) {
      for (const z of [-half, half]) {
        corners.push([x, y, z]);
      }
    }
  }

  for (const [cx, cy, cz] of corners) {
    const sx = Math.sign(cx) || 1;
    const sy = Math.sign(cy) || 1;
    const sz = Math.sign(cz) || 1;
    const pts = [
      new THREE.Vector3(cx, cy, cz),
      new THREE.Vector3(cx - sx * tick, cy, cz),
      new THREE.Vector3(cx, cy, cz),
      new THREE.Vector3(cx, cy - sy * tick, cz),
      new THREE.Vector3(cx, cy, cz),
      new THREE.Vector3(cx, cy, cz - sz * tick),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.LineSegments(geo, tickMat));
  }

  return group;
}
