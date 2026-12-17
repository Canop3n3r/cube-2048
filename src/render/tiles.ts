import * as THREE from 'three';
import { SIZE, coordOf } from '../engine/grid';
import type { Board } from '../engine/types';
import { styleForValue, textColorForValue } from './colors';

const TILE_SCALE = 0.68; // ~65–70% of cell

function makeNumberTexture(value: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  // Light face plate so dark digits stay high-contrast on low-value tiles
  ctx.fillStyle = value <= 4 ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.16)';
  const pad = 28;
  roundRect(ctx, pad, pad, size - pad * 2, size - pad * 2, 36);
  ctx.fill();
  ctx.fillStyle = textColorForValue(value);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = String(value);
  const fontSize = label.length >= 4 ? 72 : label.length === 3 ? 96 : 118;
  ctx.font = `700 ${fontSize}px "Space Grotesk", "Avenir Next", sans-serif`;
  ctx.fillText(label, size / 2, size / 2 + 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

interface TileMesh {
  mesh: THREE.Mesh;
  value: number;
  index: number;
  pop: number; // 0..1 spawn animation
}

export class TileRenderer {
  readonly group = new THREE.Group();
  private readonly cellSize: number;
  private readonly tiles = new Map<string, TileMesh>();
  private readonly geo: THREE.BufferGeometry;
  private readonly textureCache = new Map<number, THREE.CanvasTexture>();

  constructor(cellSize: number) {
    this.cellSize = cellSize;
    const s = cellSize * TILE_SCALE;
    // BoxGeometry keeps crisp per-face UVs so numerals read on all 6 sides.
    // Soft rounded look comes from the face-plate texture + lighting.
    this.geo = new THREE.BoxGeometry(s, s, s);
  }

  private tex(value: number): THREE.CanvasTexture {
    let t = this.textureCache.get(value);
    if (!t) {
      t = makeNumberTexture(value);
      this.textureCache.set(value, t);
    }
    return t;
  }

  private cellWorldPos(index: number): THREE.Vector3 {
    const { x, y, z } = coordOf(index);
    const half = (SIZE * this.cellSize) / 2;
    const c = this.cellSize;
    return new THREE.Vector3(
      x * c + c / 2 - half,
      y * c + c / 2 - half,
      z * c + c / 2 - half,
    );
  }

  private makeMesh(value: number): THREE.Mesh {
    const style = styleForValue(value);
    const map = this.tex(value);
    const mats = Array.from({ length: 6 }, () => {
      const m = new THREE.MeshStandardMaterial({
        color: style.color,
        emissive: style.emissive,
        emissiveIntensity: style.emissiveIntensity,
        transparent: style.opacity < 1,
        opacity: style.opacity,
        roughness: 0.4,
        metalness: 0.08,
        map,
        depthWrite: style.opacity >= 0.95,
      });
      return m;
    });
    const mesh = new THREE.Mesh(this.geo, mats);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }

  /** Sync visual tiles to board. `spawnIndex` gets a pop-in. */
  sync(board: Board, spawnIndex?: number | null): void {
    const alive = new Set<string>();

    for (let i = 0; i < board.length; i++) {
      const value = board[i]!;
      if (value === 0) continue;
      const key = `${i}:${value}`;
      alive.add(key);
      let tile = this.tiles.get(key);
      if (!tile) {
        // Reuse by index if value changed
        const byIndex = [...this.tiles.entries()].find(([, t]) => t.index === i);
        if (byIndex) {
          this.group.remove(byIndex[1].mesh);
          disposeMesh(byIndex[1].mesh);
          this.tiles.delete(byIndex[0]);
        }
        const mesh = this.makeMesh(value);
        const pos = this.cellWorldPos(i);
        mesh.position.copy(pos);
        const isSpawn = spawnIndex === i;
        mesh.scale.setScalar(isSpawn ? 0.01 : 1);
        this.group.add(mesh);
        tile = { mesh, value, index: i, pop: isSpawn ? 0 : 1 };
        this.tiles.set(key, tile);
      } else {
        tile.mesh.position.copy(this.cellWorldPos(i));
      }
    }

    for (const [key, tile] of this.tiles) {
      if (!alive.has(key)) {
        this.group.remove(tile.mesh);
        disposeMesh(tile.mesh);
        this.tiles.delete(key);
      }
    }
  }

  /** Animate slides then call onDone. Positions interpolate in local cube space. */
  animateSlides(
    fromBoard: Board,
    slides: Array<{ from: number; to: number; value: number; mergedValue?: number }>,
    toBoard: Board,
    spawnIndex: number | null | undefined,
    durationMs: number,
    onDone: () => void,
  ): void {
    // Build temporary meshes at `from` positions
    this.clearAll();
    const animating: Array<{
      mesh: THREE.Mesh;
      from: THREE.Vector3;
      to: THREE.Vector3;
    }> = [];

    const used = new Set<number>();
    for (const s of slides) {
      if (used.has(s.from)) continue;
      used.add(s.from);
      const mesh = this.makeMesh(s.value);
      const from = this.cellWorldPos(s.from);
      const to = this.cellWorldPos(s.to);
      mesh.position.copy(from);
      this.group.add(mesh);
      animating.push({ mesh, from, to });
    }

    // Also show tiles that didn't move (not in slides as from)
    for (let i = 0; i < fromBoard.length; i++) {
      if (fromBoard[i] === 0) continue;
      if (used.has(i)) continue;
      const mesh = this.makeMesh(fromBoard[i]!);
      mesh.position.copy(this.cellWorldPos(i));
      this.group.add(mesh);
      animating.push({
        mesh,
        from: mesh.position.clone(),
        to: this.cellWorldPos(i),
      });
    }

    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const e = easeOutCubic(t);
      for (const a of animating) {
        a.mesh.position.lerpVectors(a.from, a.to, e);
      }
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        for (const a of animating) {
          this.group.remove(a.mesh);
          disposeMesh(a.mesh);
        }
        this.sync(toBoard, spawnIndex);
        onDone();
      }
    };
    requestAnimationFrame(step);
  }

  update(dt: number): void {
    for (const tile of this.tiles.values()) {
      if (tile.pop < 1) {
        tile.pop = Math.min(1, tile.pop + dt * 4.5);
        const s = easeOutBack(tile.pop);
        tile.mesh.scale.setScalar(s);
      }
    }
  }

  clearAll(): void {
    for (const tile of this.tiles.values()) {
      this.group.remove(tile.mesh);
      disposeMesh(tile.mesh);
    }
    this.tiles.clear();
  }
}

function disposeMesh(mesh: THREE.Mesh): void {
  const mats = mesh.material;
  if (Array.isArray(mats)) {
    for (const m of mats) m.dispose();
  } else {
    mats.dispose();
  }
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
