export type SoundEvent =
  | 'select'
  | 'move'
  | 'capture'
  | 'castle'
  | 'check'
  | 'gameOver'
  | 'flip';

const MUTE_STORAGE_KEY = 'chessinom_sfx_muted';

/**
 * Encodes a mono Float32Array (-1..1) into a tiny PCM 16-bit WAV Blob URL so that
 * background tabs can still play move/check alerts cleanly via HTMLAudioElement
 * even when browsers throttle or suspend AudioContext in hidden tabs.
 */
function encodeWavBlobUrl(samples: Float32Array, sampleRate = 22050): string | null {
  if (typeof Blob === 'undefined' || typeof URL === 'undefined') return null;
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

function buildOfflineWoodWav(
  variant: 'move' | 'capture' | 'castle' | 'check' | 'gameOver'
): string | null {
  const sr = 22050;
  const dur =
    variant === 'gameOver'
      ? 0.45
      : variant === 'castle'
        ? 0.24
        : variant === 'check'
          ? 0.24
          : 0.14;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);

  const addWoodHit = (
    startSec: number,
    f0: number,
    f1: number,
    hitDur: number,
    vol: number
  ) => {
    const startIdx = Math.floor(startSec * sr);
    const hitLen = Math.floor(hitDur * sr);
    let phase = 0;
    for (let i = 0; i < hitLen && startIdx + i < len; i++) {
      const t = i / hitLen;
      const freq = f0 * Math.pow(f1 / f0, t);
      phase += (2 * Math.PI * freq) / sr;
      // Soft triangle + subtle noise transient for wood body
      const tri = (2 / Math.PI) * Math.asin(Math.sin(phase));
      const env = Math.min(1, i / (sr * 0.004)) * Math.exp(-t * 5.2);
      const click = i < sr * 0.018 ? (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.005)) * 0.35 : 0;
      out[startIdx + i] += (tri + click) * env * vol;
    }
  };

  if (variant === 'move') {
    addWoodHit(0, 215, 74, 0.09, 0.55);
  } else if (variant === 'capture') {
    addWoodHit(0, 168, 48, 0.13, 0.72);
    addWoodHit(0.018, 390, 160, 0.055, 0.32);
  } else if (variant === 'castle') {
    addWoodHit(0, 210, 74, 0.085, 0.55);
    addWoodHit(0.095, 235, 82, 0.085, 0.52);
  } else if (variant === 'check') {
    const notes = [587.33, 880.0];
    notes.forEach((freq, idx) => {
      const startIdx = Math.floor(idx * 0.065 * sr);
      const nLen = Math.floor(0.15 * sr);
      for (let i = 0; i < nLen && startIdx + i < len; i++) {
        const t = i / nLen;
        const env = Math.min(1, i / (sr * 0.006)) * Math.exp(-t * 4.5);
        out[startIdx + i] += Math.sin((2 * Math.PI * freq * i) / sr) * env * 0.35;
      }
    });
  } else if (variant === 'gameOver') {
    const chord = [261.63, 329.63, 392.0, 523.25];
    chord.forEach((freq, idx) => {
      const startIdx = Math.floor(idx * 0.05 * sr);
      const nLen = Math.floor(0.36 * sr);
      for (let i = 0; i < nLen && startIdx + i < len; i++) {
        const t = i / nLen;
        const env = Math.min(1, i / (sr * 0.01)) * Math.exp(-t * 4.0);
        out[startIdx + i] += Math.sin((2 * Math.PI * freq * i) / sr) * env * 0.22;
      }
    });
  }

  return encodeWavBlobUrl(out, sr);
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private customBuffers = new Map<SoundEvent, AudioBuffer>();
  private bgAudioUrls = new Map<SoundEvent, string>();
  private listeners = new Set<(muted: boolean) => void>();
  private unlocked = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
      } catch {
        this.muted = false;
      }

      // Eagerly unlock Web Audio on first user interaction so later rival moves (even in background tabs) sound reliably
      const unlockOnce = () => {
        this.unlock();
        if (this.unlocked) {
          window.removeEventListener('pointerdown', unlockOnce);
          window.removeEventListener('keydown', unlockOnce);
          window.removeEventListener('touchstart', unlockOnce);
        }
      };
      window.addEventListener('pointerdown', unlockOnce, { passive: true });
      window.addEventListener('keydown', unlockOnce, { passive: true });
      window.addEventListener('touchstart', unlockOnce, { passive: true });
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    this.ensureBgAudioCache();
    this.unlocked = true;
  }

  private ensureBgAudioCache(): void {
    if (this.bgAudioUrls.size > 0 || typeof window === 'undefined') return;
    (['move', 'capture', 'castle', 'check', 'gameOver'] as const).forEach((ev) => {
      const url = buildOfflineWoodWav(ev);
      if (url) this.bgAudioUrls.set(ev, url);
    });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(value: boolean): void {
    this.muted = value;
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, String(value));
    } catch {
      // ignore storage failure
    }
    this.listeners.forEach((fn) => fn(this.muted));
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.play('select');
    }
    return this.muted;
  }

  public subscribe(fn: (muted: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * Optional loader to replace procedural SFX with real files placed in /public/sfx/
   */
  public async loadCustomFiles(
    events: SoundEvent[],
    ext: 'ogg' | 'wav' = 'ogg'
  ): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    await Promise.all(
      events.map(async (ev) => {
        try {
          const res = await fetch(`/sfx/${ev}.${ext}`);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const buf = await ctx.decodeAudioData(arr);
          this.customBuffers.set(ev, buf);
        } catch {
          // Keep procedural fallback
        }
      })
    );
  }

  private randomPitch(range = 0.05): number {
    return 1 + (Math.random() * 2 - 1) * range;
  }

  public play(event: SoundEvent): void {
    if (this.muted || typeof window === 'undefined') return;

    // When the browser tab is hidden (background), AudioContext can be suspended/throttled.
    // Playing our pre-synthesized in-memory WAV via HTMLAudioElement stays audible in background tabs.
    if (typeof document !== 'undefined' && document.hidden) {
      this.ensureBgAudioCache();
      const url = this.bgAudioUrls.get(event);
      if (url) {
        try {
          const audio = new Audio(url);
          audio.volume = 0.85;
          audio.play().catch(() => {
            this.playViaWebAudio(event);
          });
          return;
        } catch {
          // Fall through to Web Audio
        }
      }
    }

    this.playViaWebAudio(event);
  }

  private playViaWebAudio(event: SoundEvent): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const trigger = () => this.scheduleWebAudio(ctx, event);

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(trigger)
        .catch(() => {});
    } else {
      trigger();
    }
  }

  private scheduleWebAudio(ctx: AudioContext, event: SoundEvent): void {
    const pitch =
      event === 'move' ||
      event === 'select' ||
      event === 'capture' ||
      event === 'castle' ||
      event === 'flip'
        ? this.randomPitch(0.05)
        : 1.0;

    const custom = this.customBuffers.get(event);
    if (custom) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = custom;
      src.playbackRate.value = pitch;
      gain.gain.value = 0.7;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      return;
    }

    const now = ctx.currentTime;

    switch (event) {
      case 'select':
        this.synthWoodTap(ctx, now, {
          baseFreq: 540 * pitch,
          endFreq: 310 * pitch,
          duration: 0.038,
          volume: 0.16,
          clickFreq: 1650 * pitch,
          clickVol: 0.07,
        });
        break;

      case 'move':
        this.synthWoodTap(ctx, now, {
          baseFreq: 215 * pitch,
          endFreq: 74 * pitch,
          duration: 0.085,
          volume: 0.38,
          clickFreq: 980 * pitch,
          clickVol: 0.18,
        });
        break;

      case 'capture':
        this.synthWoodTap(ctx, now, {
          baseFreq: 168 * pitch,
          endFreq: 48 * pitch,
          duration: 0.135,
          volume: 0.52,
          clickFreq: 1220 * pitch,
          clickVol: 0.28,
        });
        this.synthWoodTap(ctx, now + 0.018, {
          baseFreq: 390 * pitch,
          endFreq: 160 * pitch,
          duration: 0.055,
          volume: 0.24,
          clickFreq: 1900 * pitch,
          clickVol: 0.14,
        });
        break;

      case 'castle':
        this.synthWoodTap(ctx, now, {
          baseFreq: 210 * pitch,
          endFreq: 74 * pitch,
          duration: 0.08,
          volume: 0.36,
          clickFreq: 960 * pitch,
          clickVol: 0.17,
        });
        this.synthWoodTap(ctx, now + 0.095, {
          baseFreq: 235 * pitch,
          endFreq: 82 * pitch,
          duration: 0.08,
          volume: 0.34,
          clickFreq: 1080 * pitch,
          clickVol: 0.17,
        });
        break;

      case 'flip':
        this.synthBoardFlip(ctx, now, pitch);
        break;

      case 'check':
        this.synthCheckAlert(ctx, now);
        break;

      case 'gameOver':
        this.synthGameOverChord(ctx, now);
        break;
    }
  }

  private synthBoardFlip(ctx: AudioContext, startTime: number, pitch: number): void {
    const dur = 0.22;
    const noiseLen = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      const env = Math.sin((i / noiseLen) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280 * pitch, startTime);
    filter.frequency.exponentialRampToValueAtTime(580 * pitch, startTime + dur * 0.5);
    filter.frequency.exponentialRampToValueAtTime(240 * pitch, startTime + dur);
    filter.Q.setValueAtTime(1.8, startTime);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, startTime);
    nGain.gain.linearRampToValueAtTime(0.11, startTime + 0.05);
    nGain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(startTime);

    this.synthWoodTap(ctx, startTime + 0.14, {
      baseFreq: 145 * pitch,
      endFreq: 62 * pitch,
      duration: 0.065,
      volume: 0.16,
      clickFreq: 720 * pitch,
      clickVol: 0.05,
    });
  }

  private synthWoodTap(
    ctx: AudioContext,
    startTime: number,
    opts: {
      baseFreq: number;
      endFreq: number;
      duration: number;
      volume: number;
      clickFreq: number;
      clickVol: number;
    }
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opts.baseFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(25, opts.endFreq),
      startTime + opts.duration
    );

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(opts.volume, startTime + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + opts.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + opts.duration + 0.01);

    const noiseLen = Math.max(1, Math.floor(ctx.sampleRate * 0.028));
    const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (noiseLen * 0.25));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opts.clickFreq, startTime);
    filter.Q.setValueAtTime(2.6, startTime);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(opts.clickVol, startTime);
    nGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.026);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(startTime);
  }

  private synthCheckAlert(ctx: AudioContext, startTime: number): void {
    const notes = [587.33, 880.0];
    notes.forEach((freq, idx) => {
      const t = startTime + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.2, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  private synthGameOverChord(ctx: AudioContext, startTime: number): void {
    const chord = [261.63, 329.63, 392.0, 523.25];
    chord.forEach((freq, idx) => {
      const t = startTime + idx * 0.055;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.48);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }
}

export const soundManager = new SoundManager();
