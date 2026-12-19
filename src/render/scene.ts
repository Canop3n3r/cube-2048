import * as THREE from 'three';
import type { Board, Orientation, SignedAxis, TileSlide } from '../engine/types';
import type { MergeFxPlan } from '../engine/mergeFx';
import {
  IDENTITY_QUAT,
  integrateQuat,
  quatClone,
  quatNormalize,
  type Quat,
} from '../engine/quat';
import { createWireframe } from './wireframe';
import { TileRenderer } from './tiles';
import { MergeFxLayer } from './mergeFx';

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
    this.camera.position.set(0, 0.15, 10.4);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    const ambient = new THREE.AmbientLight(0xd0dae8, 1.05);
    this.scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(4, 7, 9);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x9eb6ff, 0.55);
    fill.position.set(-5, -1, 5);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0x5eead4, 0.35);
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
   * Animate tile compress/merge paths while the cube orientation stays exactly
   * where the joysticks left it — no freeze, nudge, or 90° snap.
   * Merge VFX fires near landing so rings/particles sync with the bounce —
   * still non-blocking (does not gate the next swipe).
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
    // Capture orientation so a mid-anim assert can prove we never mutated it.
    const before = quatClone(this.quat);

    if (mergePlan && mergePlan.combo > 0) {
      window.setTimeout(() => {
        if (token !== this.moveToken) return;
        this.playMergeFx(mergePlan);
      }, Math.floor(SLIDE_MS * 0.7));
    }

    this.tiles.animateSlides(fromBoard, slides, mergedBoard, null, SLIDE_MS, () => {
      if (token !== this.moveToken) return;
      // Orientation must be untouched by the swipe animation path.
      this.quat = before;
      this.applyRootRotation();
      this.tiles.sync(finalBoard, spawnIndex);
      if (mergePlan) {
        for (const ev of mergePlan.events) {
          this.tiles.flashMerge(ev.index, ev.value, ev.tier);
        }
      }
      onDone();
    });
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
