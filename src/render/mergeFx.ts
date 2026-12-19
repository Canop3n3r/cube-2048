import * as THREE from 'three';
import type { MergeFxPlan, MergeTier } from '../engine/mergeFx';
import { SIZE, coordOf } from '../engine/grid';
import { styleForValue } from './colors';

type Particle = {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
};

type Ring = {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
};

type Callout = {
  sprite: THREE.Sprite;
  life: number;
  maxLife: number;
  startY: number;
};

const CELL = 1;

/**
 * Non-blocking merge celebration VFX parented under the cube root.
 * Never freezes gameplay — update() fades everything out on its own.
 */
export class MergeFxLayer {
  readonly group = new THREE.Group();
  private readonly particles: Particle[] = [];
  private readonly rings: Ring[] = [];
  private readonly callouts: Callout[] = [];
  private readonly particleGeo = new THREE.SphereGeometry(0.06, 6, 6);
  private readonly ringGeo = new THREE.RingGeometry(0.55, 0.72, 32);

  play(plan: MergeFxPlan): void {
    if (plan.combo === 0) return;

    for (const ev of plan.events) {
      const pos = cellWorldPos(ev.index);
      this.spawnRing(pos, ev.value, ev.tier);
      this.spawnParticles(pos, ev.value, ev.tier);
    }

    if (plan.callout) {
      this.spawnCallout(plan.callout, plan.tier);
    }
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.exp(-2.4 * dt));
      const t = Math.max(0, p.life / p.maxLife);
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = t;
      p.mesh.scale.setScalar(0.4 + 0.8 * t);
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        mat.dispose();
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.life -= dt;
      const u = 1 - Math.max(0, r.life / r.maxLife);
      const s = r.startScale + (r.endScale - r.startScale) * easeOutCubic(u);
      r.mesh.scale.set(s, s, s);
      const mat = r.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - u) * 0.85;
      if (r.life <= 0) {
        this.group.remove(r.mesh);
        mat.dispose();
        this.rings.splice(i, 1);
      }
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i]!;
      c.life -= dt;
      const u = 1 - Math.max(0, c.life / c.maxLife);
      c.sprite.position.y = c.startY + u * 0.7;
      const mat = c.sprite.material as THREE.SpriteMaterial;
      mat.opacity = u < 0.15 ? u / 0.15 : Math.max(0, 1 - (u - 0.15) / 0.85);
      const sc = 1.1 + u * 0.35;
      c.sprite.scale.set(1.8 * sc, 0.55 * sc, 1);
      if (c.life <= 0) {
        this.group.remove(c.sprite);
        mat.map?.dispose();
        mat.dispose();
        this.callouts.splice(i, 1);
      }
    }
  }

  private spawnRing(pos: THREE.Vector3, value: number, tier: MergeTier): void {
    const style = styleForValue(value);
    const count = tier >= 5 ? 3 : tier >= 4 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: style.color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.position.copy(pos);
      // Orient shockwave outward from cube center so it reads in 3D.
      const outward = pos.lengthSq() > 1e-6 ? pos.clone().normalize() : new THREE.Vector3(0, 0, 1);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), outward);
      mesh.renderOrder = 20;
      this.group.add(mesh);
      this.rings.push({
        mesh,
        life: 0.35 + tier * 0.06 + i * 0.05,
        maxLife: 0.35 + tier * 0.06 + i * 0.05,
        startScale: 0.35 + i * 0.12,
        endScale: 1.4 + tier * 0.35 + i * 0.25,
      });
    }
  }

  private spawnParticles(pos: THREE.Vector3, value: number, tier: MergeTier): void {
    const style = styleForValue(value);
    const count = tier === 1 ? 6 : tier === 2 ? 12 : tier === 3 ? 20 : tier === 4 ? 32 : 48;
    const speed = 0.8 + tier * 0.55;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: tier >= 5 ? (i % 2 === 0 ? 0xfbbf24 : 0xf472b6) : style.color,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(pos);
      mesh.renderOrder = 21;
      this.group.add(mesh);
      const dir = new THREE.Vector3(
        Math.random() * 2 - 1,
        Math.random() * 2 - 1,
        Math.random() * 2 - 1,
      ).normalize();
      this.particles.push({
        mesh,
        vel: dir.multiplyScalar(speed * (0.5 + Math.random())),
        life: 0.28 + tier * 0.08 + Math.random() * 0.15,
        maxLife: 0.45 + tier * 0.08,
      });
    }
  }

  private spawnCallout(text: string, tier: MergeTier): void {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = `700 ${tier >= 5 ? 54 : 48}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tier >= 5 ? '#fbbf24' : tier >= 4 ? '#c084fc' : '#5eead4';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 12;
    ctx.fillText(text, 256, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(0, 2.2, 2.4);
    sprite.scale.set(1.8, 0.55, 1);
    sprite.renderOrder = 30;
    this.group.add(sprite);
    this.callouts.push({
      sprite,
      life: 0.95,
      maxLife: 0.95,
      startY: 2.2,
    });
  }
}

function cellWorldPos(index: number): THREE.Vector3 {
  const { x, y, z } = coordOf(index);
  const half = (SIZE * CELL) / 2;
  return new THREE.Vector3(
    x * CELL + CELL / 2 - half,
    y * CELL + CELL / 2 - half,
    z * CELL + CELL / 2 - half,
  );
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}
