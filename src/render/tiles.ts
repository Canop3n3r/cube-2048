import * as THREE from 'three';
import { SIZE, coordOf } from '../engine/grid';
import type { Board } from '../engine/types';
import { mergeTierForValue, type MergeTier } from '../engine/mergeFx';
import { styleForValue, textColorForValue } from './colors';
import { formatTileLabel, tileLabelFontSize } from '../engine/win';

const TILE_SCALE = 0.68; // ~65–70% of cell

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function makeNumberTexture(value: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const style = styleForValue(value);
  // Bake tile body color into the texture so Mesh color can stay white —
  // otherwise material tint multiplies numerals and kills contrast.
  ctx.fillStyle = hexToCss(style.color);
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = style.facePlate ?? 'rgba(255,255,255,0.1)';
  const pad = 28;
  roundRect(ctx, pad, pad, size - pad * 2, size - pad * 2, 36);
  ctx.fill();
  ctx.fillStyle = textColorForValue(value);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = formatTileLabel(value);
  const fontSize = tileLabelFontSize(label);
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
  basePos: THREE.Vector3;
  /** Brief emissive flash after a merge lands (seconds remaining). */
  flash: number;
  flashPeak: number;
  baseEmissive: number;
}

interface PathTrail {
  line: THREE.Line;
  life: number;
}

export class TileRenderer {
  readonly group = new THREE.Group();
  private readonly cellSize: number;
  private readonly tiles = new Map<string, TileMesh>();
  private readonly geo: THREE.BufferGeometry;
  private readonly textureCache = new Map<number, THREE.CanvasTexture>();
  private readonly trails: PathTrail[] = [];
  private shakeT = 0;
  private shakeAxis: THREE.Vector3 = new THREE.Vector3(1, 0, 0);
  private animToken = 0;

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

  private makeMesh(value: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial[]> {
    const style = styleForValue(value);
    const map = this.tex(value);
    const mats = Array.from({ length: 6 }, () => {
      const m = new THREE.MeshStandardMaterial({
        // White multiply keeps baked texture numerals at full luminance.
        color: 0xffffff,
        emissive: style.emissive,
        emissiveIntensity: style.emissiveIntensity * 0.55,
        transparent: style.opacity < 1,
        opacity: style.opacity,
        roughness: 0.42,
        metalness: 0.06,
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
        const baseEmissive = mesh.material[0]!.emissiveIntensity;
        const pos = this.cellWorldPos(i);
        mesh.position.copy(pos);
        const isSpawn = spawnIndex === i;
        mesh.scale.setScalar(isSpawn ? 0.01 : 1);
        this.group.add(mesh);
        tile = {
          mesh,
          value,
          index: i,
          pop: isSpawn ? 0 : 1,
          basePos: pos.clone(),
          flash: 0,
          flashPeak: baseEmissive,
          baseEmissive,
        };
        this.tiles.set(key, tile);
      } else {
        const pos = this.cellWorldPos(i);
        tile.mesh.position.copy(pos);
        tile.basePos.copy(pos);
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
   * Draws a path trail so the drift direction is easy to follow.
   */
  animateSlides(
    fromBoard: Board,
    slides: Array<{ from: number; to: number; value: number; mergedValue?: number }>,
    toBoard: Board,
    spawnIndex: number | null | undefined,
    durationMs: number,
    onDone: () => void,
  ): void {
    const token = ++this.animToken;
    this.clearAll();
    this.clearTrails();
    const animating: Array<{
      mesh: THREE.Mesh;
      from: THREE.Vector3;
      to: THREE.Vector3;
      moving: boolean;
      mergeTier: MergeTier | 0;
      bounceAmp: number;
      trail: THREE.Line | null;
      ghosts: THREE.Mesh[];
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

      const mergeTier = s.mergedValue !== undefined ? mergeTierForValue(s.mergedValue) : 0;
      const bounceAmp = mergeBounceAmp(mergeTier);
      const ghosts: THREE.Mesh[] = [];
      if (moving) {
        const trail = makeTrail(from, to, s.mergedValue !== undefined);
        this.group.add(trail);
        // Ghost steps along the path so drift direction is obvious on a phone
        for (let g = 1; g <= 3; g++) {
          const ghost = this.makeMesh(s.value);
          ghost.position.lerpVectors(from, to, g / 4);
          ghost.scale.setScalar(0.72);
          setMeshOpacity(ghost, 0.22 + g * 0.08);
          this.group.add(ghost);
          ghosts.push(ghost);
        }
        animating.push({
          mesh,
          from,
          to,
          moving,
          mergeTier,
          bounceAmp,
          trail,
          ghosts,
        });
      } else {
        animating.push({
          mesh,
          from,
          to,
          moving,
          mergeTier,
          bounceAmp,
          trail: null,
          ghosts,
        });
      }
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
        mergeTier: 0,
        bounceAmp: 0,
        trail: null,
        ghosts: [],
      });
    }

    const start = performance.now();
    const step = (now: number) => {
      if (token !== this.animToken) {
        for (const a of animating) {
          this.group.remove(a.mesh);
          disposeMesh(a.mesh);
          if (a.trail) {
            this.group.remove(a.trail);
            disposeLine(a.trail);
          }
          for (const g of a.ghosts) {
            this.group.remove(g);
            disposeMesh(g);
          }
        }
        return;
      }
      const t = Math.min(1, (now - start) / durationMs);
      const e = easeInOutCubic(t);
      for (const a of animating) {
        a.mesh.position.lerpVectors(a.from, a.to, e);
        if (a.moving) {
          const lift = 1.06 + 0.08 * Math.sin(Math.PI * e);
          a.mesh.scale.setScalar(lift);
          if (a.trail) {
            const mat = a.trail.material as THREE.LineBasicMaterial;
            mat.opacity = 0.15 + 0.7 * (1 - t * 0.35);
          }
        }
        if (a.mergeTier > 0 && t > 0.72) {
          const p = (t - 0.72) / 0.28;
          a.mesh.scale.setScalar(1 + a.bounceAmp * Math.sin(Math.PI * p));
        }
      }
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        for (const a of animating) {
          this.group.remove(a.mesh);
          disposeMesh(a.mesh);
          if (a.trail) {
            // Keep trails briefly so the path stays readable after landing
            this.trails.push({ line: a.trail, life: 0.28 });
          }
          for (const g of a.ghosts) {
            this.group.remove(g);
            disposeMesh(g);
          }
        }
        this.sync(toBoard, spawnIndex);
        onDone();
      }
    };
    requestAnimationFrame(step);
  }

  /** Shake all tiles along a local axis when a compress is blocked. */
  shakeBlocked(axis: 0 | 1 | 2, sign: 1 | -1): void {
    this.shakeT = 1;
    this.shakeAxis.set(axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0);
  }

  /** Brief emissive flash on a merged tile — intensity scales with tier. */
  flashMerge(index: number, value: number, tier: MergeTier): void {
    const tile = [...this.tiles.values()].find((t) => t.index === index && t.value === value);
    if (!tile) return;
    tile.flash = 0.18 + tier * 0.05;
    tile.flashPeak = tile.baseEmissive * (1.6 + tier * 0.55);
  }

  cancelAnim(): void {
    this.animToken++;
  }

  update(dt: number): void {
    for (const tile of this.tiles.values()) {
      if (tile.pop < 1) {
        tile.pop = Math.min(1, tile.pop + dt * 4.5);
        const s = easeOutBack(tile.pop);
        tile.mesh.scale.setScalar(s);
      }
      if (tile.flash > 0) {
        tile.flash = Math.max(0, tile.flash - dt);
        const u = tile.flash > 0 ? Math.min(1, tile.flash / 0.2) : 0;
        const intensity = tile.baseEmissive + (tile.flashPeak - tile.baseEmissive) * u;
        setMeshEmissive(tile.mesh, intensity);
        if (tile.flash === 0) setMeshEmissive(tile.mesh, tile.baseEmissive);
      }
    }

    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt * 4.2);
      const amp = 0.12 * this.shakeT;
      const wobble = Math.sin((1 - this.shakeT) * Math.PI * 8) * amp;
      for (const tile of this.tiles.values()) {
        tile.mesh.position.copy(tile.basePos).addScaledVector(this.shakeAxis, wobble);
      }
      if (this.shakeT === 0) {
        for (const tile of this.tiles.values()) {
          tile.mesh.position.copy(tile.basePos);
        }
      }
    }

    for (let i = this.trails.length - 1; i >= 0; i--) {
      const tr = this.trails[i]!;
      tr.life -= dt;
      const mat = tr.line.material as THREE.LineBasicMaterial;
      mat.opacity = Math.max(0, tr.life / 0.28) * 0.55;
      if (tr.life <= 0) {
        this.group.remove(tr.line);
        disposeLine(tr.line);
        this.trails.splice(i, 1);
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

  private clearTrails(): void {
    for (const tr of this.trails) {
      this.group.remove(tr.line);
      disposeLine(tr.line);
    }
    this.trails.length = 0;
  }
}

function mergeBounceAmp(tier: MergeTier | 0): number {
  if (tier <= 0) return 0;
  if (tier === 1) return 0.14;
  if (tier === 2) return 0.22;
  if (tier === 3) return 0.32;
  if (tier === 4) return 0.42;
  return 0.55;
}

function setMeshEmissive(mesh: THREE.Mesh, intensity: number): void {
  const mats = mesh.material;
  if (Array.isArray(mats)) {
    for (const m of mats) {
      (m as THREE.MeshStandardMaterial).emissiveIntensity = intensity;
    }
  } else {
    (mats as THREE.MeshStandardMaterial).emissiveIntensity = intensity;
  }
}

function setMeshOpacity(mesh: THREE.Mesh, opacity: number): void {
  const mats = mesh.material;
  if (Array.isArray(mats)) {
    for (const m of mats) {
      const mat = m as THREE.MeshStandardMaterial;
      mat.transparent = true;
      mat.opacity = opacity;
      mat.depthWrite = false;
    }
  } else {
    const mat = mats as THREE.MeshStandardMaterial;
    mat.transparent = true;
    mat.opacity = opacity;
    mat.depthWrite = false;
  }
}

function makeTrail(from: THREE.Vector3, to: THREE.Vector3, merge: boolean): THREE.Line {
  const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
  const mat = new THREE.LineBasicMaterial({
    color: merge ? 0xfbbf24 : 0x5eead4,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
  });
  const line = new THREE.Line(geo, mat);
  line.renderOrder = 10;
  return line;
}

function disposeLine(line: THREE.Line): void {
  line.geometry.dispose();
  (line.material as THREE.Material).dispose();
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
