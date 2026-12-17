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

  /**
   * Animate every tile from its pre-move cell to its post-merge cell while the cube is still.
   * Merge partners both travel to the shared destination so the player can track the motion.
   */
  animateSlides(
    fromBoard: Board,
    slides: Array<{ from: number; to: number; value: number; mergedValue?: number }>,
    toBoard: Board,
    spawnIndex: number | null | undefined,
    durationMs: number,
    onDone: () => void,
  ): void {
    this.clearAll();
    const animating: Array<{
      mesh: THREE.Mesh;
      from: THREE.Vector3;
      to: THREE.Vector3;
      moving: boolean;
      mergePulse: boolean;
    }> = [];

    const used = new Set<number>();
    for (const s of slides) {
      if (used.has(s.from)) continue;
      used.add(s.from);
      const mesh = this.makeMesh(s.value);
      const from = this.cellWorldPos(s.from);
      const to = this.cellWorldPos(s.to);
      const moving = s.from !== s.to;
      mesh.position.copy(from);
      if (moving) mesh.scale.setScalar(1.06);
      this.group.add(mesh);
      animating.push({
        mesh,
        from,
        to,
        moving,
        mergePulse: s.mergedValue !== undefined,
      });
    }

    for (let i = 0; i < fromBoard.length; i++) {
      if (fromBoard[i] === 0) continue;
      if (used.has(i)) continue;
      const mesh = this.makeMesh(fromBoard[i]!);
      const pos = this.cellWorldPos(i);
      mesh.position.copy(pos);
      this.group.add(mesh);
      animating.push({
        mesh,
        from: pos.clone(),
        to: pos.clone(),
        moving: false,
        mergePulse: false,
      });
    }

    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      // Ease-in-out so travel is readable for most of the duration
      const e = easeInOutCubic(t);
      for (const a of animating) {
        a.mesh.position.lerpVectors(a.from, a.to, e);
        if (a.moving) {
          // Slight lift during travel, settle at end
          const lift = 1.06 + 0.08 * Math.sin(Math.PI * e);
          a.mesh.scale.setScalar(lift);
        }
        if (a.mergePulse && t > 0.72) {
          const p = (t - 0.72) / 0.28;
          a.mesh.scale.setScalar(1 + 0.18 * Math.sin(Math.PI * p));
        }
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

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
