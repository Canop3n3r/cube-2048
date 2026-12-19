import { describe, expect, it } from 'vitest';
import { PointerTracker } from '../src/input/pointers';

describe('PointerTracker multi-touch', () => {
  it('tracks multiple pointerIds independently', () => {
    const t = new PointerTracker();
    t.down(1, 10, 20, 'left', 1000);
    t.down(2, 200, 400, 'cube', 1001);
    t.down(3, 300, 500, 'right', 1002);
    expect(t.size).toBe(3);
    expect(t.counts()).toEqual({ left: 1, right: 1, cube: 1, other: 0 });
    expect(t.hasJoystickAndCube()).toBe(true);
  });

  it('move updates only the matching pointer', () => {
    const t = new PointerTracker();
    t.down(7, 0, 0, 'cube', 0);
    t.move(7, 40, -10);
    expect(t.get(7)?.x).toBe(40);
    expect(t.get(7)?.startX).toBe(0);
  });

  it('up removes pointer and allows simultaneous joystick+cube scenario teardown', () => {
    const t = new PointerTracker();
    t.down(1, 0, 0, 'left');
    t.down(2, 0, 0, 'cube');
    expect(t.hasJoystickAndCube()).toBe(true);
    t.up(2);
    expect(t.hasJoystickAndCube()).toBe(false);
    expect(t.counts().left).toBe(1);
  });

  it('clear empties registry', () => {
    const t = new PointerTracker();
    t.down(1, 0, 0, 'right');
    t.clear();
    expect(t.size).toBe(0);
  });
});
