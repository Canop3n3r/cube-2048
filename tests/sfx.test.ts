/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest';
import {
  SfxEngine,
  comboShimmerGain,
  loadMuted,
  mergeToneForValue,
  saveMuted,
} from '../src/audio/sfx';

describe('merge tone mapping', () => {
  it('escalates pitch/richness with merged value', () => {
    const t4 = mergeToneForValue(4);
    const t64 = mergeToneForValue(64);
    const t256 = mergeToneForValue(256);
    const t2048 = mergeToneForValue(2048);
    expect(t4.partials).toBe(1);
    expect(t64.partials).toBeGreaterThan(t4.partials);
    expect(t256.partials).toBeGreaterThan(t64.partials);
    expect(t2048.partials).toBeGreaterThanOrEqual(t256.partials);
    expect(t2048.freq).toBeGreaterThan(t4.freq);
    expect(t2048.duration).toBeGreaterThan(t4.duration);
  });

  it('adds shimmer for multi-merge combos', () => {
    expect(comboShimmerGain(1)).toBe(0);
    expect(comboShimmerGain(2)).toBeGreaterThan(0);
    expect(comboShimmerGain(4)).toBeGreaterThan(comboShimmerGain(2));
  });
});

describe('mute persistence', () => {
  it('defaults to unmuted and persists toggle', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
    };
    expect(loadMuted(storage)).toBe(false);
    saveMuted(true, storage);
    expect(loadMuted(storage)).toBe(true);
    saveMuted(false, storage);
    expect(loadMuted(storage)).toBe(false);
  });
});

describe('SfxEngine safety', () => {
  it('is a safe no-op when AudioContext is unavailable', () => {
    const engine = new SfxEngine({ AudioContextImpl: null, storage: null });
    expect(() => {
      engine.unlock();
      engine.playSlide();
      engine.playBlocked();
      engine.playMerge(64, 3);
    }).not.toThrow();
    expect(engine.isUnlocked).toBe(true);
  });

  it('respects mute and persists via storage', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
    };
    const createOscillator = vi.fn(() => ({
      type: 'sine',
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }));
    const createGain = vi.fn(() => ({
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    }));
    const createBuffer = vi.fn(() => ({
      getChannelData: () => new Float32Array(8),
    }));
    const createBufferSource = vi.fn(() => ({
      buffer: null,
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }));
    const createBiquadFilter = vi.fn(() => ({
      type: 'bandpass',
      frequency: { value: 0 },
      Q: { value: 0 },
      connect: vi.fn(),
    }));

    class FakeCtx {
      currentTime = 0;
      sampleRate = 44100;
      state = 'running';
      destination = {};
      resume = vi.fn(async () => {});
      createOscillator = createOscillator;
      createGain = createGain;
      createBuffer = createBuffer;
      createBufferSource = createBufferSource;
      createBiquadFilter = createBiquadFilter;
    }

    const engine = new SfxEngine({
      storage,
      AudioContextImpl: FakeCtx as unknown as new () => AudioContext,
    });
    engine.unlock();
    engine.playSlide();
    expect(createBufferSource).toHaveBeenCalled();

    engine.setMuted(true);
    expect(engine.isMuted).toBe(true);
    expect(loadMuted(storage)).toBe(true);
    createOscillator.mockClear();
    engine.playMerge(128, 2);
    expect(createOscillator).not.toHaveBeenCalled();

    engine.toggleMuted();
    expect(engine.isMuted).toBe(false);
    engine.playBlocked();
    expect(createOscillator).toHaveBeenCalled();
  });
});
