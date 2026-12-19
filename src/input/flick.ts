export type FlickHandlers = {
  onFlick: (dx: number, dy: number, speed: number) => void;
};

/**
 * Multi-touch flick detector on the cube canvas.
 * Tracks many pointerIds so a joystick thumb elsewhere never blocks cube flicks.
 */
export class FlickController {
  private readonly el: HTMLElement;
  private readonly handlers: FlickHandlers;
  private readonly pointers = new Map<
    number,
    { startX: number; startY: number; lastX: number; lastY: number; startTime: number; samples: Array<{ t: number; x: number; y: number }> }
  >();

  private readonly minDist = 28;
  private readonly maxDurationMs = 280;

  constructor(el: HTMLElement, handlers: FlickHandlers) {
    this.el = el;
    this.handlers = handlers;
    this.onDown = this.onDown.bind(this);
    this.onMove = this.onMove.bind(this);
    this.onUp = this.onUp.bind(this);
    this.el.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  dispose(): void {
    this.el.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
  }

  get activeCount(): number {
    return this.pointers.size;
  }

  private onDown(e: PointerEvent): void {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Allow multiple simultaneous cube pointers
    e.preventDefault();
    const now = performance.now();
    this.pointers.set(e.pointerId, {
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startTime: now,
      samples: [{ t: now, x: e.clientX, y: e.clientY }],
    });
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }

  private onMove(e: PointerEvent): void {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    p.lastX = e.clientX;
    p.lastY = e.clientY;
    const now = performance.now();
    p.samples.push({ t: now, x: e.clientX, y: e.clientY });
    // Keep a short trail for velocity
    while (p.samples.length > 8) p.samples.shift();
  }

  private onUp(e: PointerEvent): void {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);

    const dt = performance.now() - p.startTime;
    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    const dist = Math.hypot(dx, dy);
    if (dist < this.minDist || dt > this.maxDurationMs) return;

    // Prefer recent velocity for "flick" feel
    let speed = dist / Math.max(dt, 1);
    if (p.samples.length >= 2) {
      const a = p.samples[0]!;
      const b = p.samples[p.samples.length - 1]!;
      const sdt = Math.max(b.t - a.t, 1);
      speed = Math.hypot(b.x - a.x, b.y - a.y) / sdt;
    }

    this.handlers.onFlick(dx, dy, speed);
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
