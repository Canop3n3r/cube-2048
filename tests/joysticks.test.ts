import { describe, expect, it } from 'vitest';
import { applyResponse, combineStickRates } from '../src/input/joysticks';

describe('joystick response', () => {
  it('zeros inside the deadzone', () => {
    expect(applyResponse(0)).toBe(0);
    expect(applyResponse(0.05)).toBe(0);
    expect(applyResponse(-0.08)).toBe(0);
  });

  it('uses a quadratic curve so mid deflection is gentle', () => {
    const mid = applyResponse(0.56);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(0.56);
  });

  it('reaches full scale at the rim', () => {
    expect(applyResponse(1)).toBeCloseTo(1);
    expect(applyResponse(-1)).toBeCloseTo(-1);
  });

  it('combines left yaw/pitch with right roll/pitch', () => {
    const rates = combineStickRates(
      { wx: 0.4, wy: 0.8, wz: 0 },
      { wx: 0.2, wy: 0, wz: -0.5 },
    );
    expect(rates.wx).toBeCloseTo(0.6);
    expect(rates.wy).toBeCloseTo(0.8);
    expect(rates.wz).toBeCloseTo(-0.5);
  });
});
