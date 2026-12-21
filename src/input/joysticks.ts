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

const DEADZONE = 0.12;
/** Gentler top speed so a full deflection is controllable on a phone / keyboard. */
export const MAX_RATE = 1.55;

/**
 * Virtual thumb stick. Input is driven by MultiTouchRouter (no own listeners),
 * so a second finger on the cube / other stick still works.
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
    this.resize();
  }

  get state(): StickState {
    return { x: this._x, y: this._y, active: this._active };
  }

  begin(pointerId: number, clientX: number, clientY: number): void {
    if (this.pointerId != null) return;
    this.pointerId = pointerId;
    this._active = true;
    this.updateFromPoint(clientX, clientY);
  }

  move(pointerId: number, clientX: number, clientY: number): void {
    if (pointerId !== this.pointerId) return;
    this.updateFromPoint(clientX, clientY);
  }

  end(pointerId: number): void {
    if (pointerId !== this.pointerId) return;
    this.pointerId = null;
    this._active = false;
    this._x = 0;
    this._y = 0;
    this.nubX = 0;
    this.nubY = 0;
    this.draw();
  }

  /** Map stick deflection to world angular rates with a soft response curve. */
  rates(): JoystickRates {
    const x = applyResponse(this._x);
    const y = applyResponse(this._y);
    if (this.id === 'left') {
      return { wx: y * MAX_RATE, wy: x * MAX_RATE, wz: 0 };
    }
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
    this.canvas.remove();
  }

  private updateFromPoint(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const lx = clientX - rect.left - this.cx;
    const ly = clientY - rect.top - this.cy;
    const dist = Math.hypot(lx, ly);
    const max = this.radius;
    const clamped = dist > max && dist > 0 ? max / dist : 1;
    this.nubX = lx * clamped;
    this.nubY = ly * clamped;
    this._x = this.nubX / max;
    this._y = -this.nubY / max;
    this.draw();
  }

  private draw(): void {
    const ctx = this.ctx;
    const size = this.canvas.width / (Math.min(window.devicePixelRatio || 1, 2));
    ctx.clearRect(0, 0, size, size);

    ctx.beginPath();
    ctx.arc(this.cx, this.cy, this.radius * 1.35, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12, 16, 24, 0.55)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(this.cx, this.cy, this.radius, 0, Math.PI * 2);
    ctx.strokeStyle = this._active ? 'rgba(94, 234, 212, 0.7)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(this.cx - this.radius * 0.85, this.cy);
    ctx.lineTo(this.cx + this.radius * 0.85, this.cy);
    ctx.moveTo(this.cx, this.cy - this.radius * 0.85);
    ctx.lineTo(this.cx, this.cy + this.radius * 0.85);
    ctx.stroke();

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

/** Deadzone + quadratic curve so small motions stay precise. */
export function applyResponse(v: number): number {
  const a = Math.abs(v);
  if (a < DEADZONE) return 0;
  const t = Math.min(1, (a - DEADZONE) / (1 - DEADZONE));
  return Math.sign(v) * t * t;
}

export function combineStickRates(left: JoystickRates, right: JoystickRates): JoystickRates {
  return combineRates(left, right);
}

/** Sum any number of world angular-rate contributions (sticks + keyboard). */
export function combineRates(...parts: JoystickRates[]): JoystickRates {
  let wx = 0;
  let wy = 0;
  let wz = 0;
  for (const p of parts) {
    wx += p.wx;
    wy += p.wy;
    wz += p.wz;
  }
  return { wx, wy, wz };
}
