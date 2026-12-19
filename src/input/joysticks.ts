export type StickId = 'left' | 'right';

export type StickState = {
  /** Normalized deflection in [-1, 1]. */
  x: number;
  y: number;
  active: boolean;
};

export type JoystickRates = {
  /** World angular velocity contribution (rad/s). */
  wx: number;
  wy: number;
  wz: number;
};

const DEADZONE = 0.08;
const MAX_RATE = 4.2; // rad/s at full deflection

/**
 * Virtual thumb stick with per-pointerId capture.
 * Visual: base ring + movable nub drawn on a canvas.
 */
export class VirtualJoystick {
  readonly id: StickId;
  readonly el: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private pointerId: number | null = null;
  private cx = 0;
  private cy = 0;
  private radius = 48;
  private nubX = 0;
  private nubY = 0;
  private _x = 0;
  private _y = 0;
  private _active = false;

  constructor(id: StickId, host: HTMLElement) {
    this.id = id;
    this.el = host;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'joystick-canvas';
    this.canvas.setAttribute('aria-label', id === 'left' ? 'Yaw / pitch stick' : 'Roll / pitch stick');
    host.appendChild(this.canvas);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2d context required');
    this.ctx = ctx;

    this.onDown = this.onDown.bind(this);
    this.onMove = this.onMove.bind(this);
    this.onUp = this.onUp.bind(this);
    this.canvas.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);

    this.resize();
  }

  get state(): StickState {
    return { x: this._x, y: this._y, active: this._active };
  }

  /** Map stick deflection to world angular rates. */
  rates(): JoystickRates {
    const x = applyDeadzone(this._x);
    const y = applyDeadzone(this._y);
    if (this.id === 'left') {
      // Left: yaw (Y) + pitch (X)
      return { wx: y * MAX_RATE, wy: x * MAX_RATE, wz: 0 };
    }
    // Right: roll (Z) + pitch (X)
    return { wx: y * MAX_RATE, wy: 0, wz: -x * MAX_RATE };
  }

  resize(): void {
    const rect = this.el.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.min(rect.width, rect.height) || 96;
    this.canvas.width = Math.floor(size * dpr);
    this.canvas.height = Math.floor(size * dpr);
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cx = size / 2;
    this.cy = size / 2;
    this.radius = size * 0.38;
    this.draw();
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
  }

  private onDown(e: PointerEvent): void {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.pointerId != null) return;
    e.preventDefault();
    e.stopPropagation();
    this.pointerId = e.pointerId;
    this._active = true;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    this.updateFromEvent(e);
  }

  private onMove(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    this.updateFromEvent(e);
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this._active = false;
    this._x = 0;
    this._y = 0;
    this.nubX = 0;
    this.nubY = 0;
    this.draw();
  }

  private updateFromEvent(e: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const lx = e.clientX - rect.left - this.cx;
    const ly = e.clientY - rect.top - this.cy;
    const dist = Math.hypot(lx, ly);
    const max = this.radius;
    const clamped = dist > max && dist > 0 ? max / dist : 1;
    this.nubX = lx * clamped;
    this.nubY = ly * clamped;
    this._x = this.nubX / max;
    this._y = -this.nubY / max; // screen Y down → stick Y up
    this.draw();
  }

  private draw(): void {
    const ctx = this.ctx;
    const size = this.canvas.width / (Math.min(window.devicePixelRatio || 1, 2));
    ctx.clearRect(0, 0, size, size);

    // Soft pad
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, this.radius * 1.35, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12, 16, 24, 0.55)';
    ctx.fill();

    // Base ring
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, this.radius, 0, Math.PI * 2);
    ctx.strokeStyle = this._active ? 'rgba(94, 234, 212, 0.7)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Axis cues
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(this.cx - this.radius * 0.85, this.cy);
    ctx.lineTo(this.cx + this.radius * 0.85, this.cy);
    ctx.moveTo(this.cx, this.cy - this.radius * 0.85);
    ctx.lineTo(this.cx, this.cy + this.radius * 0.85);
    ctx.stroke();

    // Nub
    const nx = this.cx + this.nubX;
    const ny = this.cy + this.nubY;
    const nubR = this.radius * 0.42;
    const grd = ctx.createRadialGradient(nx - nubR * 0.25, ny - nubR * 0.25, nubR * 0.1, nx, ny, nubR);
    grd.addColorStop(0, this._active ? '#9af5e4' : '#d7dde8');
    grd.addColorStop(1, this._active ? '#2dd4bf' : '#8b93a7');
    ctx.beginPath();
    ctx.arc(nx, ny, nubR, 0, Math.PI * 2);
    ctx.fillStyle = grd;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function applyDeadzone(v: number): number {
  const a = Math.abs(v);
  if (a < DEADZONE) return 0;
  const scaled = (a - DEADZONE) / (1 - DEADZONE);
  return Math.sign(v) * Math.min(1, scaled);
}

/** Combine left + right stick rates. */
export function combineStickRates(left: JoystickRates, right: JoystickRates): JoystickRates {
  return {
    wx: left.wx + right.wx,
    wy: left.wy + right.wy,
    wz: left.wz + right.wz,
  };
}
