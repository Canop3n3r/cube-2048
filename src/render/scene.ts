import * as THREE from 'three';
import type { Board, Orientation, SignedAxis, TileSlide } from '../engine/types';
import type { MergeFxPlan } from '../engine/mergeFx';
import {
  IDENTITY_QUAT,
  integrateQuat,
  quatClone,
  quatMultiply,
  quatNormalize,
  type Quat,
} from '../engine/quat';
import { createWireframe } from './wireframe';
import { TileRenderer } from './tiles';
import { MergeFxLayer } from './mergeFx';
import { defaultCameraPosition } from '../engine/ux';

const CELL = 1;
const DAMPING = 5.2;
const SLIDE_MS = 280;

export class GameScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly cubeRoot: THREE.Group;
  readonly tiles: TileRenderer;
  readonly mergeFx: MergeFxLayer;

  private quat: Quat = quatClone(IDENTITY_QUAT);
  private omega: [number, number, number] = [0, 0, 0];
  private stickRates: [number, number, number] = [0, 0, 0];

  private moveToken = 0;

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    // Default ¾ view so depth layers separate.
    const [cx, cy, cz] = defaultCameraPosition();
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    // Soft fog helps rear tiles fall back so foreground numerals stay crisp.
    this.scene.fog = new THREE.Fog(0x0b0d12, 11.5, 18.5);

    const ambient = new THREE.AmbientLight(0xc5d0e0, 0.92);
    this.scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 1.45);
    key.position.set(4, 7, 9);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x9eb6ff, 0.48);
    fill.position.set(-5, -1, 5);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0x5eead4, 0.4);
    rim.position.set(0, -4, -6);
    this.scene.add(rim);

    this.cubeRoot = new THREE.Group();
    this.cubeRoot.scale.setScalar(0.88);
    this.scene.add(this.cubeRoot);

    this.cubeRoot.add(createWireframe(CELL));
    this.tiles = new TileRenderer(CELL);
    this.cubeRoot.add(this.tiles.group);

    this.mergeFx = new MergeFxLayer();
    this.cubeRoot.add(this.mergeFx.group);

    this.setOrientation(IDENTITY_QUAT);
    this.resize();
  }

  resize(): void {
    const parent = this.renderer.domElement.parentElement;
    if (!parent) return;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    this.camera.aspect = w / Math.max(h, 1);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setOrientation(o: Orientation): void {
    this.quat = quatNormalize(quatClone(o));
    this.omega = [0, 0, 0];
    this.applyRootRotation();
  }

  getOrientation(): Orientation {
    return quatClone(this.quat);
  }

  /** Cube-local orientation in camera space, where +X is right and +Y is up. */
  getViewOrientation(): Orientation {
    const { x, y, z, w } = this.camera.quaternion;
    return quatMultiply([-x, -y, -z, w], this.quat);
  }

  setStickRates(wx: number, wy: number, wz: number): void {
    this.stickRates = [wx, wy, wz];
  }

  syncBoard(board: Board, spawnIndex?: number | null): void {
    this.tiles.sync(board, spawnIndex);
  }

  shakeBlocked(axis: SignedAxis): void {
    this.tiles.shakeBlocked(axis.axis, axis.sign);
  }

  /** Fire non-blocking merge celebration VFX (does not pause input or spin). */
  playMergeFx(plan: MergeFxPlan): void {
    this.mergeFx.play(plan);
  }

  /**
   * Animate tile compress/merge paths in cube-local space.
   * Never touches quat / omega — spin stays fully live during slides,
   * interrupts, VFX, and completion (no hitch / rollback).
   */
  animateCompress(
    fromBoard: Board,
    slides: TileSlide[],
    mergedBoard: Board,
    finalBoard: Board,
    spawnIndex: number | null | undefined,
    onDone: () => void,
    mergePlan?: MergeFxPlan | null,
  ): void {
    const token = ++this.moveToken;

    if (mergePlan && mergePlan.combo > 0) {
      window.setTimeout(() => {
        if (token !== this.moveToken) return;
        this.playMergeFx(mergePlan);
      }, Math.floor(SLIDE_MS * 0.7));
    }

    this.tiles.animateSlides(fromBoard, slides, mergedBoard, null, SLIDE_MS, () => {
      if (token !== this.moveToken) return;
      this.tiles.sync(finalBoard, spawnIndex);
      if (mergePlan) {
        for (const ev of mergePlan.events) {
          this.tiles.flashMerge(ev.index, ev.value, ev.tier);
        }
      }
      onDone();
    });
  }

  /** Live angular velocity (rad/s) — for tests / diagnostics. */
  getAngularVelocity(): [number, number, number] {
    return [this.omega[0], this.omega[1], this.omega[2]];
  }

  cancelTileAnim(): void {
    this.moveToken++;
    this.tiles.cancelAnim();
  }

  private applyRootRotation(): void {
    this.cubeRoot.quaternion.set(this.quat[0], this.quat[1], this.quat[2], this.quat[3]);
  }

  update(dt: number): void {
    const [sx, sy, sz] = this.stickRates;
    const stickMag = Math.hypot(sx, sy, sz);
    if (stickMag > 1e-4) {
      const blend = Math.min(1, dt * 10);
      this.omega[0] += (sx - this.omega[0]) * blend;
      this.omega[1] += (sy - this.omega[1]) * blend;
      this.omega[2] += (sz - this.omega[2]) * blend;
    } else {
      const damp = Math.exp(-DAMPING * dt);
      this.omega[0] *= damp;
      this.omega[1] *= damp;
      this.omega[2] *= damp;
      if (Math.hypot(this.omega[0], this.omega[1], this.omega[2]) < 0.01) {
        this.omega = [0, 0, 0];
      }
    }

    if (Math.hypot(this.omega[0], this.omega[1], this.omega[2]) > 1e-6) {
      this.quat = integrateQuat(this.quat, this.omega, dt);
      this.applyRootRotation();
    }

    this.tiles.update(dt);
    this.mergeFx.update(dt);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}
