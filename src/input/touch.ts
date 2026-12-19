import { PointerTracker, type PointerSample } from './pointers';

export type InputTarget = PointerSample['target'];

export type MultiTouchHandlers = {
  hitTest: (x: number, y: number) => InputTarget;
  onDown: (id: number, x: number, y: number, target: InputTarget) => void;
  onMove: (id: number, x: number, y: number, target: InputTarget) => void;
  onUp: (id: number, x: number, y: number, target: InputTarget) => void;
};

/**
 * Unified multi-touch router.
 *
 * Uses Touch Events on phones (iOS Safari is unreliable with per-element
 * pointer capture for a second finger) and Pointer Events for mouse/pen.
 * Document-level listeners keep a joystick finger and a cube finger independent.
 */
export class MultiTouchRouter {
  readonly tracker = new PointerTracker();
  private readonly handlers: MultiTouchHandlers;
  private mouseId: number | null = null;

  constructor(handlers: MultiTouchHandlers) {
    this.handlers = handlers;
    this.onTouchStart = this.onTouchStart.bind(this);
    this.onTouchMove = this.onTouchMove.bind(this);
    this.onTouchEnd = this.onTouchEnd.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);

    const opts: AddEventListenerOptions = { passive: false, capture: true };
    document.addEventListener('touchstart', this.onTouchStart, opts);
    document.addEventListener('touchmove', this.onTouchMove, opts);
    document.addEventListener('touchend', this.onTouchEnd, opts);
    document.addEventListener('touchcancel', this.onTouchEnd, opts);
    document.addEventListener('pointerdown', this.onPointerDown, opts);
    window.addEventListener('pointermove', this.onPointerMove, opts);
    window.addEventListener('pointerup', this.onPointerUp, opts);
    window.addEventListener('pointercancel', this.onPointerUp, opts);
  }

  dispose(): void {
    const opts: AddEventListenerOptions = { capture: true };
    document.removeEventListener('touchstart', this.onTouchStart, opts);
    document.removeEventListener('touchmove', this.onTouchMove, opts);
    document.removeEventListener('touchend', this.onTouchEnd, opts);
    document.removeEventListener('touchcancel', this.onTouchEnd, opts);
    document.removeEventListener('pointerdown', this.onPointerDown, opts);
    window.removeEventListener('pointermove', this.onPointerMove, opts);
    window.removeEventListener('pointerup', this.onPointerUp, opts);
    window.removeEventListener('pointercancel', this.onPointerUp, opts);
  }

  private onTouchStart(e: TouchEvent): void {
    let handled = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches.item(i);
      if (!t) continue;
      // Invisible overlay buttons used to sit over the cube; ignore non-game targets.
      const target = this.handlers.hitTest(t.clientX, t.clientY);
      if (target === 'other') continue;
      handled = true;
      this.tracker.down(t.identifier, t.clientX, t.clientY, target);
      this.handlers.onDown(t.identifier, t.clientX, t.clientY, target);
    }
    if (handled) e.preventDefault();
  }

  private onTouchMove(e: TouchEvent): void {
    let handled = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches.item(i);
      if (!t) continue;
      const sample = this.tracker.move(t.identifier, t.clientX, t.clientY);
      if (!sample) continue;
      handled = true;
      this.handlers.onMove(t.identifier, t.clientX, t.clientY, sample.target);
    }
    if (handled) e.preventDefault();
  }

  private onTouchEnd(e: TouchEvent): void {
    let handled = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches.item(i);
      if (!t) continue;
      const sample = this.tracker.up(t.identifier);
      if (!sample) continue;
      handled = true;
      this.handlers.onUp(t.identifier, t.clientX, t.clientY, sample.target);
    }
    if (handled) e.preventDefault();
  }

  private onPointerDown(e: PointerEvent): void {
    // Touch is handled via Touch Events to keep multi-touch reliable on iOS.
    if (e.pointerType === 'touch') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.mouseId != null) return;
    const target = this.handlers.hitTest(e.clientX, e.clientY);
    if (target === 'other') return;
    e.preventDefault();
    this.mouseId = e.pointerId;
    this.tracker.down(e.pointerId, e.clientX, e.clientY, target);
    this.handlers.onDown(e.pointerId, e.clientX, e.clientY, target);
  }

  private onPointerMove(e: PointerEvent): void {
    if (e.pointerType === 'touch') return;
    if (e.pointerId !== this.mouseId) return;
    const sample = this.tracker.move(e.pointerId, e.clientX, e.clientY);
    if (!sample) return;
    this.handlers.onMove(e.pointerId, e.clientX, e.clientY, sample.target);
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.pointerType === 'touch') return;
    if (e.pointerId !== this.mouseId) return;
    const sample = this.tracker.up(e.pointerId);
    this.mouseId = null;
    if (!sample) return;
    this.handlers.onUp(e.pointerId, e.clientX, e.clientY, sample.target);
  }
}

export function hitRect(
  x: number,
  y: number,
  el: HTMLElement,
  pad = 0,
): boolean {
  const r = el.getBoundingClientRect();
  return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
}
