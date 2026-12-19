/**
 * Pure multi-touch pointer registry for unit tests and shared tracking logic.
 * Tracks active pointers by pointerId with zero shared mutable globals.
 */
export type PointerSample = {
  pointerId: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  startTime: number;
  target: 'left' | 'right' | 'cube' | 'other';
};

export class PointerTracker {
  private readonly active = new Map<number, PointerSample>();

  get size(): number {
    return this.active.size;
  }

  get(id: number): PointerSample | undefined {
    return this.active.get(id);
  }

  values(): IterableIterator<PointerSample> {
    return this.active.values();
  }

  down(
    pointerId: number,
    x: number,
    y: number,
    target: PointerSample['target'],
    time = performance.now(),
  ): PointerSample {
    const sample: PointerSample = {
      pointerId,
      x,
      y,
      startX: x,
      startY: y,
      startTime: time,
      target,
    };
    this.active.set(pointerId, sample);
    return sample;
  }

  move(pointerId: number, x: number, y: number): PointerSample | null {
    const s = this.active.get(pointerId);
    if (!s) return null;
    s.x = x;
    s.y = y;
    return s;
  }

  up(pointerId: number): PointerSample | null {
    const s = this.active.get(pointerId) ?? null;
    this.active.delete(pointerId);
    return s;
  }

  clear(): void {
    this.active.clear();
  }

  /** How many pointers are currently on joysticks vs cube. */
  counts(): { left: number; right: number; cube: number; other: number } {
    const out = { left: 0, right: 0, cube: 0, other: 0 };
    for (const s of this.active.values()) out[s.target]++;
    return out;
  }

  hasJoystickAndCube(): boolean {
    const c = this.counts();
    return (c.left > 0 || c.right > 0) && c.cube > 0;
  }
}
