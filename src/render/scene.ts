import * as THREE from 'three';
import type { Board, Orientation, TileSlide } from '../engine/types';
import {
  IDENTITY_QUAT,
  integrateQuat,
  quatClone,
  quatNormalize,
  type Quat,
} from '../engine/quat';
import { createWireframe } from './wireframe';
import { TileRenderer } from './tiles';

const CELL = 1;
const DAMPING = 3.8; // 1/s — silky inertia when sticks release
const IMPULSE_GAIN = 2.6;

export class GameScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly cubeRoot: THREE.Group;
  readonly tiles: TileRenderer;

  /** Free continuous orientation — never snapped. */
  private quat: Quat = quatClone(IDENTITY_QUAT);
  /** World-space angular velocity (rad/s). */
  private omega: [number, number, number] = [0, 0, 0];
  /** External stick rates applied each frame. */
  private stickRates: [number, number, number] = [0, 0, 0];

  private animToken = 0;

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

  /** Joystick angular rates (rad/s) in world space. */
  setStickRates(wx: number, wy: number, wz: number): void {
    this.stickRates = [wx, wy, wz];
  }

  /**
   * Add a fluid rotational impulse from a screen flick (no 90° snap).
   * axis should be a unit world axis; strength scales with flick speed.
   */
  addFlickImpulse(axis: readonly [number, number, number], strength: number): void {
    const s = Math.min(strength, 3.5) * IMPULSE_GAIN;
    this.omega[0] += axis[0] * s;
    this.omega[1] += axis[1] * s;
    this.omega[2] += axis[2] * s;
  }

  syncBoard(board: Board, spawnIndex?: number | null): void {
    this.tiles.sync(board, spawnIndex);
  }

  /**
   * Snappy compress animation (~100ms). Interrupts prior tile anim for rapid flicks.
   * Cube keeps spinning freely the whole time.
   */
  animateCompress(
    fromBoard: Board,
    slides: TileSlide[],
    mergedBoard: Board,
    finalBoard: Board,
    spawnIndex: number | null | undefined,
    onDone: () => void,
  ): void {
    const token = ++this.animToken;
    this.tiles.animateSlides(fromBoard, slides, mergedBoard, null, 100, () => {
      if (token !== this.animToken) return;
      this.tiles.sync(finalBoard, spawnIndex);
      onDone();
    });
  }

  /** Cancel in-flight tile animation (for rapid consecutive flicks). */
  cancelTileAnim(): void {
    this.animToken++;
  }

  private applyRootRotation(): void {
    this.cubeRoot.quaternion.set(this.quat[0], this.quat[1], this.quat[2], this.quat[3]);
  }

  update(dt: number): void {
    // Blend stick command into omega, then damp when released
    const [sx, sy, sz] = this.stickRates;
    const stickMag = Math.hypot(sx, sy, sz);
    if (stickMag > 1e-4) {
      // Follow stick quickly for responsive spin
      const blend = Math.min(1, dt * 18);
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
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}
