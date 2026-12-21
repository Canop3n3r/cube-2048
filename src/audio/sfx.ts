import { mergeTierForValue, type MergeTier } from '../engine/mergeFx';

const MUTE_KEY = 'cube2048:muted';

export type SfxKind = 'slide' | 'merge' | 'combo' | 'blocked';

export type MergeTone = {
  /** Base frequency Hz for the lead partial. */
  freq: number;
  /** Number of layered partials (richness). */
  partials: number;
  /** Duration seconds. */
  duration: number;
  /** Peak gain. */
  gain: number;
};

/** Map merged tile value → pleasant escalating chime parameters. */
export function mergeToneForValue(value: number): MergeTone {
  const tier = mergeTierForValue(value);
  return mergeToneForTier(tier, value);
}

export function mergeToneForTier(tier: MergeTier, value = 4): MergeTone {
  // Pentatonic-ish ladder so higher tiles feel brighter, not shrill.
  const ladder = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1174.66];
  const step = Math.max(0, Math.round(Math.log2(Math.max(value, 4) / 4)));
  const freq = ladder[Math.min(step, ladder.length - 1)]!;
  switch (tier) {
    case 1:
      return { freq, partials: 1, duration: 0.12, gain: 0.08 };
    case 2:
      return { freq, partials: 2, duration: 0.16, gain: 0.09 };
    case 3:
      return { freq, partials: 3, duration: 0.2, gain: 0.1 };
    case 4:
      return { freq, partials: 4, duration: 0.28, gain: 0.11 };
    default:
      return { freq, partials: 5, duration: 0.38, gain: 0.12 };
  }
}

/** Extra shimmer lift for multi-merge combos in one swipe. */
export function comboShimmerGain(combo: number): number {
  if (combo < 2) return 0;
  if (combo === 2) return 0.045;
  if (combo === 3) return 0.06;
  return 0.075;
}

export function loadMuted(storage: Pick<Storage, 'getItem'> | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(
  muted: boolean,
  storage: Pick<Storage, 'setItem'> | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* ignore */
  }
}

type AudioContextCtor = new () => AudioContext;

/**
 * Procedural Web Audio SFX. Fully safe when AudioContext is missing (tests / headless).
 * Unlock on the first user gesture via unlock().
 */
export class SfxEngine {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private muted: boolean;
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  private readonly Ctx: AudioContextCtor | null;

  constructor(
    opts: {
      storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
      AudioContextImpl?: AudioContextCtor | null;
      muted?: boolean;
    } = {},
  ) {
    this.storage = opts.storage === undefined ? defaultStorage() : opts.storage;
    this.Ctx =
      opts.AudioContextImpl === undefined ? detectAudioContext() : opts.AudioContextImpl;
    this.muted = opts.muted ?? loadMuted(this.storage);
  }

  get isMuted(): boolean {
    return this.muted;
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    saveMuted(muted, this.storage);
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** Call from the first pointer/touch/key gesture. Never throws. */
  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    if (!this.Ctx) return;
    try {
      this.ctx = new this.Ctx();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          /* ignore */
        });
      }
      // Tiny silent buffer primes some mobile browsers.
      const buf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      this.ctx = null;
    }
  }

  playSlide(): void {
    if (!this.canPlay()) return;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime;
    // Soft whoosh/tick: short noise burst through a bandpass + quiet sine tick.
    try {
      const dur = 0.09;
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const env = 1 - i / data.length;
        data[i] = (Math.random() * 2 - 1) * env * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 920;
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.045, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t0);
      src.stop(t0 + dur + 0.02);

      this.tone(t0, 660, 0.05, 0.025, 'sine');
    } catch {
      /* ignore */
    }
  }

  playBlocked(): void {
    if (!this.canPlay()) return;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime;
    try {
      // Low muffled thud.
      this.tone(t0, 90, 0.14, 0.07, 'triangle');
      this.tone(t0, 55, 0.18, 0.05, 'sine');
    } catch {
      /* ignore */
    }
  }

  playMerge(value: number, combo = 1): void {
    if (!this.canPlay()) return;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime;
    try {
      const tone = mergeToneForValue(value);
      for (let i = 0; i < tone.partials; i++) {
        const f = tone.freq * (i === 0 ? 1 : i === 1 ? 1.5 : i === 2 ? 2 : 2.5 + i * 0.25);
        const g = tone.gain * (i === 0 ? 1 : 0.55 / i);
        this.tone(t0 + i * 0.012, f, tone.duration * (1 - i * 0.08), g, i === 0 ? 'sine' : 'triangle');
      }
      const shimmer = comboShimmerGain(combo);
      if (shimmer > 0) {
        // Extra harmonic lift for combos.
        this.tone(t0 + 0.04, tone.freq * 3, 0.22, shimmer, 'sine');
        this.tone(t0 + 0.07, tone.freq * 4, 0.18, shimmer * 0.7, 'triangle');
        if (combo >= 3) {
          this.tone(t0 + 0.1, tone.freq * 5, 0.16, shimmer * 0.5, 'sine');
        }
      }
      if (mergeTierForValue(value) >= 5) {
        // Soft celebratory arpeggio for 1024+.
        this.tone(t0 + 0.08, tone.freq * 1.25, 0.2, tone.gain * 0.7, 'sine');
        this.tone(t0 + 0.16, tone.freq * 1.5, 0.22, tone.gain * 0.55, 'triangle');
      }
    } catch {
      /* ignore */
    }
  }

  private canPlay(): boolean {
    return this.unlocked && !this.muted && !!this.ctx;
  }

  private tone(
    when: number,
    freq: number,
    duration: number,
    gainValue: number,
    type: OscillatorType,
  ): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainValue), when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + duration + 0.02);
  }
}

function detectAudioContext(): AudioContextCtor | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}
