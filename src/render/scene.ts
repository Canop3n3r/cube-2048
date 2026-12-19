import * as THREE from 'three';
import type { Board, Orientation, SignedAxis, TileSlide } from '../engine/types';
import {
  IDENTITY_QUAT,
  integrateQuat,
  quatClone,
  quatNormalize,
  type Quat,
} from '../engine/quat';
import { snapQuatToNearest } from '../engine/rotation';
import { createWireframe } from './wireframe';
import { TileRenderer } from './tiles';

const CELL = 1;
const DAMPING = 5.2;
const LOCK_DURATION = 0.28;
const SLIDE_MS = 280;

export class GameScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly cubeRoot: THREE.Group;
  readonly tiles: TileRenderer;

  private quat: Quat = quatClone(IDENTITY_QUAT);
  private omega: [number, number, number] = [0, 0, 0];
  private stickRates: [number, number, number] = [0, 0, 0];

  private locking = false;
  private lockFrom = new THREE.Quaternion();
  private lockTo = new THREE.Quaternion();
  private lockT = 1;
  private lockOnDone: (() => void) | null = null;

  private moveToken = 0;
  /** When true, joystick spin is ignored so tile motion stays readable. */
  private freezeSpin = false;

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
    this.locking = false;
    this.lockOnDone = null;
    this.freezeSpin = false;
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

  /**
   * Freeze the cube, animate tile paths, then lock to the nearest 90° pose
   * so the player can read where every numbered cube drifted.
   */
  animateCompress(
    fromBoard: Board,
    slides: TileSlide[],
    mergedBoard: Board,
    finalBoard: Board,
    spawnIndex: number | null | undefined,
    onDone: () => void,
  ): void {
    const token = ++this.moveToken;
    this.freezeSpin = true;
    this.omega = [0, 0, 0];
    this.locking = false;

    this.tiles.animateSlides(fromBoard, slides, mergedBoard, null, SLIDE_MS, () => {
      if (token !== this.moveToken) return;
      this.lockToNearest(() => {
        if (token !== this.moveToken) return;
        this.tiles.sync(finalBoard, spawnIndex);
        this.freezeSpin = false;
        onDone();
      });
    });
  }

  cancelTileAnim(): void {
    this.moveToken++;
    this.tiles.cancelAnim();
    this.freezeSpin = false;
    this.locking = false;
    this.lockOnDone = null;
  }

  private lockToNearest(onDone: () => void): void {
    const target = snapQuatToNearest(this.quat);
    this.lockFrom.set(this.quat[0], this.quat[1], this.quat[2], this.quat[3]);
    this.lockTo.set(target[0], target[1], target[2], target[3]);
    // Take the short path
    if (this.lockFrom.dot(this.lockTo) < 0) {
      this.lockTo.set(-target[0], -target[1], -target[2], -target[3]);
    }
    this.lockT = 0;
    this.locking = true;
    this.lockOnDone = onDone;
  }

  private applyRootRotation(): void {
    this.cubeRoot.quaternion.set(this.quat[0], this.quat[1], this.quat[2], this.quat[3]);
  }

  update(dt: number): void {
    if (this.locking) {
      this.lockT = Math.min(1, this.lockT + dt / LOCK_DURATION);
      const e = easeOutCubic(this.lockT);
      const q = new THREE.Quaternion().slerpQuaternions(this.lockFrom, this.lockTo, e);
      this.quat = [q.x, q.y, q.z, q.w];
      this.applyRootRotation();
      if (this.lockT >= 1) {
        this.locking = false;
        const done = this.lockOnDone;
        this.lockOnDone = null;
        done?.();
      }
      this.tiles.update(dt);
      return;
    }

    if (!this.freezeSpin) {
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
    }

    this.tiles.update(dt);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}
