import * as THREE from 'three';
import type { Board, Orientation, TileSlide } from '../engine/types';
import { basisFromOrientation } from '../engine/rotation';
import { createWireframe } from './wireframe';
import { TileRenderer } from './tiles';

const CELL = 1;

export class GameScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly cubeRoot: THREE.Group;
  readonly tiles: TileRenderer;

  /** Free-orbit offset on top of discrete orientation (radians euler-ish via quaternion). */
  private orbitQuat = new THREE.Quaternion();
  private targetOrbit = new THREE.Quaternion();
  private discreteQuat = new THREE.Quaternion();
  private animatingRoll = false;
  private rollFrom = new THREE.Quaternion();
  private rollTo = new THREE.Quaternion();
  private rollT = 1;
  private rollDuration = 0.28;

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    // Keep full 4×4×4 wireframe in frame on tall phone viewports
    this.camera.position.set(0, 0.2, 11.2);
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
    // Slight uniform scale so near-face tiles stay inside phone portrait framing
    this.cubeRoot.scale.setScalar(0.92);
    this.scene.add(this.cubeRoot);

    this.cubeRoot.add(createWireframe(CELL));
    this.tiles = new TileRenderer(CELL);
    this.cubeRoot.add(this.tiles.group);

    this.setOrientationImmediate(
      [
        1, 0, 0,
        0, 1, 0,
        0, 0, 1,
      ],
    );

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

  private orientationToQuat(o: Orientation): THREE.Quaternion {
    const { x, y, z } = basisFromOrientation(o);
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(...x),
      new THREE.Vector3(...y),
      new THREE.Vector3(...z),
    );
    return new THREE.Quaternion().setFromRotationMatrix(m);
  }

  setOrientationImmediate(o: Orientation): void {
    this.discreteQuat = this.orientationToQuat(o);
    this.orbitQuat.identity();
    this.targetOrbit.identity();
    this.animatingRoll = false;
    this.rollT = 1;
    this.applyRootRotation();
  }

  private rollOnDone: (() => void) | null = null;

  /** Animate 90° tumble from previous discrete orientation to next. */
  animateRoll(
    from: Orientation,
    to: Orientation,
    duration = 0.32,
    onDone?: () => void,
  ): void {
    this.rollFrom = this.orientationToQuat(from);
    this.rollTo = this.orientationToQuat(to);
    this.discreteQuat.copy(this.rollTo);
    this.orbitQuat.identity();
    this.targetOrbit.identity();
    this.animatingRoll = true;
    this.rollT = 0;
    this.rollDuration = duration;
    this.rollOnDone = onDone ?? null;
  }

  /** Apply free-orbit delta (radians) during hold-drag. */
  orbitDrag(dx: number, dy: number): void {
    if (this.animatingRoll) return;
    // Drag right → rotate content with the finger (natural grab).
    const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -dx);
    const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -dy);
    this.targetOrbit.premultiply(qx).premultiply(qy);
    this.targetOrbit.normalize();
  }

  /** Snap orbit away; caller provides snapped discrete orientation. */
  snapOrbit(o: Orientation): void {
    this.discreteQuat = this.orientationToQuat(o);
    this.orbitQuat.identity();
    this.targetOrbit.identity();
    this.applyRootRotation();
  }

  /** Current visual rotation matrix (column-major three.js) as row-major orientation numbers. */
  getVisualOrientationMatrix(): number[] {
    const m = new THREE.Matrix4().makeRotationFromQuaternion(
      this.cubeRoot.quaternion.clone(),
    );
    const e = m.elements;
    // three.js is column-major; convert to row-major 3×3
    return [
      e[0]!, e[4]!, e[8]!,
      e[1]!, e[5]!, e[9]!,
      e[2]!, e[6]!, e[10]!,
    ];
  }

  syncBoard(board: Board, spawnIndex?: number | null): void {
    this.tiles.sync(board, spawnIndex);
  }

  /**
   * Play a readable move: slide tiles first (cube held still), then 90° roll, then spawn pop.
   * Sequencing makes tile travel easy to track before the cube reorients.
   */
  animateMove(
    fromBoard: Board,
    slides: TileSlide[],
    mergedBoard: Board,
    finalBoard: Board,
    spawnIndex: number | null | undefined,
    fromOri: Orientation,
    toOri: Orientation,
    onDone: () => void,
  ): void {
    this.setOrientationImmediate(fromOri);
    this.tiles.animateSlides(fromBoard, slides, mergedBoard, null, 420, () => {
      this.animateRoll(fromOri, toOri, 0.34, () => {
        this.tiles.sync(finalBoard, spawnIndex);
        onDone();
      });
    });
  }

  private applyRootRotation(): void {
    if (this.animatingRoll) {
      const q = new THREE.Quaternion().slerpQuaternions(
        this.rollFrom,
        this.rollTo,
        easeOutCubic(this.rollT),
      );
      this.cubeRoot.quaternion.copy(q);
    } else {
      const q = this.discreteQuat.clone().multiply(this.orbitQuat);
      this.cubeRoot.quaternion.copy(q);
    }
  }

  update(dt: number): void {
    if (this.animatingRoll) {
      this.rollT = Math.min(1, this.rollT + dt / this.rollDuration);
      if (this.rollT >= 1) {
        this.animatingRoll = false;
        const done = this.rollOnDone;
        this.rollOnDone = null;
        done?.();
      }
    } else {
      this.orbitQuat.slerp(this.targetOrbit, Math.min(1, dt * 14));
    }
    this.applyRootRotation();
    this.tiles.update(dt);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}
