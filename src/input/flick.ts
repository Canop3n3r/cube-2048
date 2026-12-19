/**
 * Cube flick tracker. Fed by MultiTouchRouter so it stays independent of joystick fingers.
 */
export class FlickTracker {
  private readonly pointers = new Map<
    number,
    {
      startX: number;
      startY: number;
      startTime: number;
      samples: Array<{ t: number; x: number; y: number }>;
    }
  >();

  private readonly minDist = 26;
  private readonly maxDurationMs = 320;

  down(id: number, x: number, y: number): void {
    const now = performance.now();
    this.pointers.set(id, {
      startX: x,
      startY: y,
      startTime: now,
      samples: [{ t: now, x, y }],
    });
  }

  move(id: number, x: number, y: number): void {
    const p = this.pointers.get(id);
    if (!p) return;
    const now = performance.now();
    p.samples.push({ t: now, x, y });
    while (p.samples.length > 8) p.samples.shift();
  }

  /** Returns flick vector if this pointer completed a valid flick; otherwise null. */
  up(id: number, x: number, y: number): { dx: number; dy: number; speed: number } | null {
    const p = this.pointers.get(id);
    if (!p) return null;
    this.pointers.delete(id);

    const dt = performance.now() - p.startTime;
    const dx = x - p.startX;
    const dy = y - p.startY;
    const dist = Math.hypot(dx, dy);
    if (dist < this.minDist || dt > this.maxDurationMs) return null;

    let speed = dist / Math.max(dt, 1);
    if (p.samples.length >= 2) {
      const a = p.samples[0]!;
      const b = p.samples[p.samples.length - 1]!;
      const sdt = Math.max(b.t - a.t, 1);
      speed = Math.hypot(b.x - a.x, b.y - a.y) / sdt;
    }
    return { dx, dy, speed };
  }

  cancel(id: number): void {
    this.pointers.delete(id);
  }
}

export function bindKeyboard(onDir: (dir: 'left' | 'right' | 'up' | 'down') => void): () => void {
  const map: Record<string, 'left' | 'right' | 'up' | 'down'> = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
    a: 'left',
    d: 'right',
    w: 'up',
    s: 'down',
    A: 'left',
    D: 'right',
    W: 'up',
    S: 'down',
  };
  const handler = (e: KeyboardEvent) => {
    const dir = map[e.key];
    if (!dir) return;
    e.preventDefault();
    onDir(dir);
  };
  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}
