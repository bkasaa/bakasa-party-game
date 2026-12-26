import type { MusicTheme, SoundKey } from './soundEngine';

/**
 * Warm, non-harsh Web Audio fallback synthesizer.
 * All tones pass through a soft low-pass filter and dynamics compressor
 * so fallback SFX and background grooves stay gentle, musical, and comfortable
 * for long mobile party sessions and voice chat.
 */
class FallbackAudioSynth {
  private sfxBus: GainNode | null = null;
  private sfxFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Background music fallback state
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private activeTheme: MusicTheme | null = null;
  private musicTimerId: number | null = null;
  private stepIndex = 0;
  private sfxVolume = 1;
  private musicVolume = 1;
  private lastCtx: AudioContext | null = null;

  public setSfxVolume(value: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, value));
    if (this.sfxBus && this.lastCtx) {
      this.sfxBus.gain.setTargetAtTime(0.68 * this.sfxVolume, this.lastCtx.currentTime, 0.03);
    }
  }

  public setMusicVolume(value: number): void {
    this.musicVolume = Math.max(0, Math.min(1, value));
    if (this.musicGain && this.lastCtx && this.activeTheme) {
      this.musicGain.gain.setTargetAtTime(
        this.musicTargetVol(this.activeTheme),
        this.lastCtx.currentTime,
        0.08
      );
    }
  }

  private musicTargetVol(theme: MusicTheme): number {
    const base = theme === 'arcade' ? 0.34 : theme === 'spy' ? 0.32 : 0.35;
    return base * this.musicVolume;
  }

  private ensureSfxBus(ctx: AudioContext): GainNode {
    if (!this.compressor) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, ctx.currentTime);
      comp.knee.setValueAtTime(18, ctx.currentTime);
      comp.ratio.setValueAtTime(4, ctx.currentTime);
      comp.attack.setValueAtTime(0.006, ctx.currentTime);
      comp.release.setValueAtTime(0.18, ctx.currentTime);
      comp.connect(ctx.destination);
      this.compressor = comp;
    }

    if (!this.sfxFilter) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3200, ctx.currentTime);
      lp.Q.setValueAtTime(0.55, ctx.currentTime);
      lp.connect(this.compressor);
      this.sfxFilter = lp;
    }

    if (!this.sfxBus) {
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0.68 * this.sfxVolume, ctx.currentTime);
      bus.connect(this.sfxFilter);
      this.sfxBus = bus;
    }

    return this.sfxBus;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.8);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink-tinted noise (softens harsh high-frequency hiss)
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.08) * 1.4));
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private playTone(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      type?: OscillatorType;
      freq: number;
      endFreq?: number;
      startAt?: number;
      attack?: number;
      duration: number;
      gain: number;
      filterHz?: number;
      filterEndHz?: number;
    }
  ): void {
    const t0 = opts.startAt ?? ctx.currentTime;
    const attack = Math.max(0.004, opts.attack ?? 0.008);
    const dur = Math.max(attack + 0.015, opts.duration);

    const osc = ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(24, opts.freq), t0);
    if (opts.endFreq && opts.endFreq !== opts.freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, opts.endFreq), t0 + dur);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(Math.max(0.001, opts.gain), t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    if (opts.filterHz) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(0.7, t0);
      filter.frequency.setValueAtTime(opts.filterHz, t0);
      if (opts.filterEndHz) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(80, opts.filterEndHz), t0 + dur);
      }
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(dest);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private playFilteredNoise(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      startAt?: number;
      attack?: number;
      duration: number;
      gain: number;
      filterType?: BiquadFilterType;
      freq: number;
      endFreq?: number;
      q?: number;
    }
  ): void {
    const t0 = opts.startAt ?? ctx.currentTime;
    const attack = Math.max(0.004, opts.attack ?? 0.01);
    const dur = Math.max(attack + 0.015, opts.duration);

    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType ?? 'bandpass';
    filter.Q.setValueAtTime(opts.q ?? 1.1, t0);
    filter.frequency.setValueAtTime(opts.freq, t0);
    if (opts.endFreq && opts.endFreq !== opts.freq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, opts.endFreq), t0 + dur);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(Math.max(0.001, opts.gain), t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    src.start(t0, Math.random() * 0.25);
    src.stop(t0 + dur + 0.02);
  }

  public playSfx(
    ctx: AudioContext,
    sound: SoundKey,
    urgency = 0,
    rateJitter = 1
  ): void {
    if (ctx.state !== 'running') return;
    this.lastCtx = ctx;
    const bus = this.ensureSfxBus(ctx);
    const now = ctx.currentTime;
    const urg = Math.max(0, Math.min(1, urgency));
    const r = rateJitter;

    switch (sound) {
      case 'click': {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 410 * r,
          endFreq: 245 * r,
          attack: 0.004,
          duration: 0.052,
          gain: 0.16,
          filterHz: 1400,
        });
        break;
      }

      case 'pop': {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 330 * r,
          endFreq: 560 * r,
          attack: 0.005,
          duration: 0.072,
          gain: 0.2,
          filterHz: 1800,
        });
        break;
      }

      case 'next': {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 523.25,
          attack: 0.008,
          duration: 0.12,
          gain: 0.17,
        });
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: 783.99,
          startAt: now + 0.055,
          attack: 0.008,
          duration: 0.16,
          gain: 0.13,
          filterHz: 1900,
        });
        break;
      }

      case 'whoosh': {
        this.playFilteredNoise(ctx, bus, {
          filterType: 'bandpass',
          freq: 280,
          endFreq: 860,
          q: 1.2,
          attack: 0.035,
          duration: 0.19,
          gain: 0.15,
        });
        break;
      }

      case 'reveal': {
        const notes = [523.25, 659.25, 783.99, 987.77];
        notes.forEach((f, idx) => {
          this.playTone(ctx, bus, {
            type: idx % 2 === 0 ? 'sine' : 'triangle',
            freq: f,
            startAt: now + idx * 0.06,
            attack: 0.012,
            duration: 0.28,
            gain: 0.13,
            filterHz: 2200,
          });
        });
        break;
      }

      case 'vote': {
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: 190,
          endFreq: 92,
          attack: 0.005,
          duration: 0.085,
          gain: 0.2,
          filterHz: 900,
        });
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 540,
          startAt: now + 0.02,
          attack: 0.008,
          duration: 0.11,
          gain: 0.13,
        });
        break;
      }

      case 'tick': {
        this.playFilteredNoise(ctx, bus, {
          filterType: 'bandpass',
          freq: 920 * r,
          q: 2.2,
          attack: 0.002,
          duration: 0.028,
          gain: 0.09,
        });
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 620 * r,
          endFreq: 420 * r,
          attack: 0.003,
          duration: 0.036,
          gain: 0.1,
        });
        break;
      }

      case 'tickUrgent': {
        const pitch = 690 + urg * 110;
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: pitch,
          endFreq: pitch * 0.72,
          attack: 0.004,
          duration: 0.058,
          gain: 0.15 + urg * 0.04,
          filterHz: 1800,
        });
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: pitch * 1.25,
          startAt: now + 0.045,
          attack: 0.004,
          duration: 0.05,
          gain: 0.08,
          filterHz: 1600,
        });
        break;
      }

      case 'explosion': {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 118,
          endFreq: 32,
          attack: 0.008,
          duration: 0.44,
          gain: 0.34,
        });
        this.playFilteredNoise(ctx, bus, {
          filterType: 'lowpass',
          freq: 620,
          endFreq: 110,
          q: 0.8,
          attack: 0.012,
          duration: 0.48,
          gain: 0.28,
        });
        break;
      }

      case 'victory': {
        const chord = [523.25, 659.25, 783.99, 1046.5];
        chord.forEach((f, i) => {
          this.playTone(ctx, bus, {
            type: 'triangle',
            freq: f,
            startAt: now + i * 0.085,
            attack: 0.014,
            duration: i === chord.length - 1 ? 0.55 : 0.24,
            gain: 0.16,
            filterHz: 2100,
          });
          this.playTone(ctx, bus, {
            type: 'sine',
            freq: f * 0.5,
            startAt: now + i * 0.085,
            attack: 0.014,
            duration: 0.3,
            gain: 0.1,
          });
        });
        break;
      }

      case 'goal': {
        this.playFilteredNoise(ctx, bus, {
          filterType: 'bandpass',
          freq: 460,
          endFreq: 680,
          q: 0.9,
          attack: 0.06,
          duration: 0.52,
          gain: 0.18,
        });
        [392, 493.88, 587.33, 783.99].forEach((f, i) => {
          this.playTone(ctx, bus, {
            type: 'triangle',
            freq: f,
            startAt: now + i * 0.045,
            attack: 0.015,
            duration: 0.46,
            gain: 0.14,
            filterHz: 2000,
          });
        });
        break;
      }

      case 'correct': {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 587.33,
          attack: 0.008,
          duration: 0.14,
          gain: 0.2,
        });
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 880,
          startAt: now + 0.07,
          attack: 0.008,
          duration: 0.22,
          gain: 0.2,
        });
        break;
      }

      case 'catch': {
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: 360 * r,
          endFreq: 640 * r,
          attack: 0.006,
          duration: 0.095,
          gain: 0.18,
          filterHz: 1700,
        });
        break;
      }

      case 'gold': {
        [880, 1108.73, 1318.51].forEach((f, idx) => {
          this.playTone(ctx, bus, {
            type: 'sine',
            freq: f,
            startAt: now + idx * 0.055,
            attack: 0.008,
            duration: 0.24,
            gain: 0.13,
            filterHz: 2500,
          });
        });
        break;
      }

      case 'defeat': {
        [392, 349.23, 293.66].forEach((f, idx) => {
          this.playTone(ctx, bus, {
            type: 'triangle',
            freq: f,
            endFreq: f * 0.94,
            startAt: now + idx * 0.14,
            attack: 0.018,
            duration: 0.26,
            gain: 0.15,
            filterHz: 950,
          });
        });
        break;
      }

      case 'wrong': {
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: 210,
          endFreq: 165,
          attack: 0.01,
          duration: 0.14,
          gain: 0.18,
          filterHz: 680,
        });
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: 175,
          endFreq: 132,
          startAt: now + 0.11,
          attack: 0.01,
          duration: 0.19,
          gain: 0.17,
          filterHz: 580,
        });
        break;
      }

      case 'error': {
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: 195,
          endFreq: 150,
          attack: 0.008,
          duration: 0.12,
          gain: 0.16,
          filterHz: 700,
        });
        break;
      }

      case 'hit': {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 165 * r,
          endFreq: 48 * r,
          attack: 0.004,
          duration: 0.12,
          gain: 0.27,
        });
        this.playFilteredNoise(ctx, bus, {
          filterType: 'lowpass',
          freq: 520,
          endFreq: 180,
          attack: 0.003,
          duration: 0.075,
          gain: 0.16,
        });
        break;
      }

      case 'slash': {
        this.playFilteredNoise(ctx, bus, {
          filterType: 'bandpass',
          freq: 1350 * r,
          endFreq: 420 * r,
          q: 1.5,
          attack: 0.006,
          duration: 0.12,
          gain: 0.18,
        });
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: 480 * r,
          endFreq: 190 * r,
          attack: 0.006,
          duration: 0.085,
          gain: 0.11,
          filterHz: 1400,
        });
        break;
      }

      case 'bounce': {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 215 * r,
          endFreq: 380 * r,
          attack: 0.006,
          duration: 0.11,
          gain: 0.2,
          filterHz: 1500,
        });
        break;
      }

      case 'sting': {
        [261.63, 311.13, 392].forEach((f) => {
          this.playTone(ctx, bus, {
            type: 'triangle',
            freq: f,
            attack: 0.02,
            duration: 0.34,
            gain: 0.11,
            filterHz: 1100,
          });
        });
        break;
      }

      case 'powerup': {
        [440, 554.37, 659.25, 880].forEach((f, i) => {
          this.playTone(ctx, bus, {
            type: 'sine',
            freq: f,
            startAt: now + i * 0.045,
            attack: 0.008,
            duration: 0.15,
            gain: 0.14,
            filterHz: 2400,
          });
        });
        break;
      }

      case 'freeze': {
        this.playFilteredNoise(ctx, bus, {
          filterType: 'bandpass',
          freq: 1800,
          endFreq: 1100,
          q: 1.4,
          attack: 0.02,
          duration: 0.24,
          gain: 0.1,
        });
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 987.77,
          endFreq: 1318.51,
          attack: 0.01,
          duration: 0.26,
          gain: 0.12,
          filterHz: 2400,
        });
        break;
      }

      case 'shatter': {
        this.playFilteredNoise(ctx, bus, {
          filterType: 'bandpass',
          freq: 1550,
          endFreq: 850,
          q: 1.1,
          attack: 0.004,
          duration: 0.18,
          gain: 0.16,
        });
        [1180, 1480, 1760].forEach((f, idx) => {
          this.playTone(ctx, bus, {
            type: 'sine',
            freq: f,
            endFreq: f * 0.86,
            startAt: now + idx * 0.025,
            attack: 0.004,
            duration: 0.11,
            gain: 0.08,
            filterHz: 2300,
          });
        });
        break;
      }

      case 'wallBounce': {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 150 * r,
          endFreq: 75 * r,
          attack: 0.004,
          duration: 0.07,
          gain: 0.16,
          filterHz: 750,
        });
        break;
      }

      case 'heartbeat': {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 72,
          endFreq: 42,
          attack: 0.01,
          duration: 0.12,
          gain: 0.25,
          filterHz: 240,
        });
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 62,
          endFreq: 38,
          startAt: now + 0.15,
          attack: 0.01,
          duration: 0.14,
          gain: 0.2,
          filterHz: 220,
        });
        break;
      }

      case 'laser': {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 610 * r,
          endFreq: 210 * r,
          attack: 0.004,
          duration: 0.1,
          gain: 0.16,
          filterHz: 1500,
        });
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: 310 * r,
          endFreq: 130 * r,
          attack: 0.004,
          duration: 0.09,
          gain: 0.1,
          filterHz: 1100,
        });
        break;
      }

      case 'clash': {
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: 520 * r,
          endFreq: 440 * r,
          attack: 0.004,
          duration: 0.13,
          gain: 0.14,
          filterHz: 1300,
        });
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 785 * r,
          endFreq: 690 * r,
          attack: 0.004,
          duration: 0.12,
          gain: 0.11,
        });
        break;
      }

      case 'splash': {
        this.playFilteredNoise(ctx, bus, {
          filterType: 'bandpass',
          freq: 520,
          endFreq: 1180,
          q: 1.0,
          attack: 0.01,
          duration: 0.22,
          gain: 0.16,
        });
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 290,
          endFreq: 610,
          attack: 0.008,
          duration: 0.11,
          gain: 0.14,
        });
        break;
      }

      case 'cardFlip': {
        this.playFilteredNoise(ctx, bus, {
          filterType: 'bandpass',
          freq: 1200 * r,
          q: 1.6,
          attack: 0.002,
          duration: 0.035,
          gain: 0.11,
        });
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 310 * r,
          endFreq: 210 * r,
          attack: 0.003,
          duration: 0.04,
          gain: 0.09,
        });
        break;
      }

      case 'diceRoll': {
        [0, 0.048, 0.098].forEach((offset, i) => {
          this.playFilteredNoise(ctx, bus, {
            filterType: 'bandpass',
            freq: (780 + i * 110) * r,
            q: 2.0,
            startAt: now + offset,
            attack: 0.002,
            duration: 0.032,
            gain: 0.12,
          });
        });
        break;
      }

      case 'buzzerLock': {
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: 392,
          attack: 0.008,
          duration: 0.22,
          gain: 0.16,
          filterHz: 1650,
        });
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 587.33,
          attack: 0.008,
          duration: 0.24,
          gain: 0.15,
        });
        break;
      }

      case 'confirm': {
        this.playTone(ctx, bus, { type: 'sine', freq: 659.25, attack: 0.006, duration: 0.11, gain: 0.17 });
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 987.77,
          startAt: now + 0.06,
          attack: 0.006,
          duration: 0.18,
          gain: 0.17,
          filterHz: 2200,
        });
        break;
      }

      case 'countdown': {
        // Single countdown beep; urgency (0..1) raises pitch for 3-2-1, use urgency=1 for "go"
        const pitch = 660 + urg * 440;
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: pitch,
          attack: 0.005,
          duration: urg >= 1 ? 0.32 : 0.14,
          gain: 0.18,
          filterHz: 2000,
        });
        break;
      }

      case 'buzzer': {
        // Game-show wrong/time-up buzzer: low square-ish buzz, softened by filter
        [0, 0.16].forEach((offset) => {
          this.playTone(ctx, bus, {
            type: 'sawtooth',
            freq: 138,
            endFreq: 124,
            startAt: now + offset,
            attack: 0.008,
            duration: 0.15,
            gain: 0.13,
            filterHz: 620,
          });
          this.playTone(ctx, bus, {
            type: 'triangle',
            freq: 207,
            startAt: now + offset,
            attack: 0.008,
            duration: 0.15,
            gain: 0.1,
            filterHz: 700,
          });
        });
        break;
      }

      case 'kick': {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: 150 * r,
          endFreq: 52 * r,
          attack: 0.003,
          duration: 0.13,
          gain: 0.3,
        });
        this.playFilteredNoise(ctx, bus, {
          filterType: 'lowpass',
          freq: 900,
          endFreq: 240,
          attack: 0.002,
          duration: 0.06,
          gain: 0.14,
        });
        break;
      }

      case 'whistle': {
        // Referee whistle: high warbling tone + breath noise
        for (let i = 0; i < 6; i++) {
          this.playTone(ctx, bus, {
            type: 'sine',
            freq: i % 2 === 0 ? 2350 : 2050,
            startAt: now + i * 0.045,
            attack: 0.006,
            duration: 0.055,
            gain: 0.075,
            filterHz: 3200,
          });
        }
        this.playFilteredNoise(ctx, bus, {
          filterType: 'bandpass',
          freq: 2200,
          q: 6,
          attack: 0.01,
          duration: 0.3,
          gain: 0.05,
        });
        break;
      }

      case 'win': {
        // Bigger fanfare than 'victory': rising arpeggio into a held chord + sparkle
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.playTone(ctx, bus, {
            type: 'triangle',
            freq: f,
            startAt: now + i * 0.09,
            attack: 0.012,
            duration: 0.3,
            gain: 0.16,
            filterHz: 2200,
          });
        });
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f) => {
          this.playTone(ctx, bus, {
            type: 'triangle',
            freq: f,
            startAt: now + 0.4,
            attack: 0.02,
            duration: 0.75,
            gain: 0.13,
            filterHz: 2300,
          });
        });
        this.playFilteredNoise(ctx, bus, {
          filterType: 'bandpass',
          freq: 700,
          endFreq: 1100,
          q: 0.8,
          startAt: now + 0.36,
          attack: 0.08,
          duration: 0.6,
          gain: 0.1,
        });
        break;
      }
    }
  }

  private ensureMusicBus(ctx: AudioContext, theme: MusicTheme): GainNode {
    if (!this.compressor) {
      this.ensureSfxBus(ctx);
    }
    if (!this.musicFilter) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.setValueAtTime(0.5, ctx.currentTime);
      lp.connect(this.compressor ?? ctx.destination);
      this.musicFilter = lp;
    }
    const cutoff = theme === 'spy' ? 1050 : theme === 'arcade' ? 1650 : 1350;
    this.musicFilter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.15);

    if (!this.musicGain) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.connect(this.musicFilter);
      this.musicGain = g;
    }

    return this.musicGain;
  }

  private scheduleMusicStep(ctx: AudioContext, theme: MusicTheme): void {
    if (ctx.state !== 'running') return;
    const bus = this.ensureMusicBus(ctx, theme);
    const step = this.stepIndex % 16;
    this.stepIndex += 1;
    const bar = Math.floor(step / 4);
    const beatInBar = step % 4;
    const now = ctx.currentTime;

    if (theme === 'ambient') {
      // Warm Fmaj7 -> Dm9 -> Bbmaj7 -> C6 lo-fi hangout groove
      const chords = [
        [174.61, 220.0, 261.63, 329.63],
        [146.83, 220.0, 261.63, 329.63],
        [116.54, 174.61, 220.0, 293.66],
        [130.81, 196.0, 220.0, 261.63],
      ];
      const melody = [523.25, 0, 440, 392, 349.23, 0, 440, 0, 587.33, 0, 523.25, 440, 392, 0, 349.23, 0];
      const chord = chords[bar];

      if (beatInBar === 0) {
        // Warm soft Rhodes chord pad swell
        chord.forEach((f) => {
          this.playTone(ctx, bus, {
            type: 'sine',
            freq: f,
            startAt: now,
            attack: 0.14,
            duration: 1.42,
            gain: 0.085,
          });
        });
        // Deep cozy bass root
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: chord[0] * 0.5,
          startAt: now,
          attack: 0.03,
          duration: 0.85,
          gain: 0.16,
        });
      } else if (beatInBar === 2) {
        // Gentle off-beat bass pulse
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: chord[0] * 0.5,
          startAt: now,
          attack: 0.025,
          duration: 0.45,
          gain: 0.11,
        });
      }

      const melNote = melody[step];
      if (melNote > 0) {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: melNote,
          startAt: now + 0.01,
          attack: 0.02,
          duration: 0.42,
          gain: 0.055,
        });
      }
      return;
    }

    if (theme === 'spy') {
      // Calm moody lounge tension (Am -> Fmaj7 -> Dm7 -> Em7)
      const roots = [110.0, 87.31, 146.83, 164.81];
      const pads = [
        [220.0, 261.63, 329.63],
        [174.61, 220.0, 261.63],
        [146.83, 220.0, 261.63],
        [164.81, 196.0, 246.94],
      ];
      const root = roots[bar];
      const pad = pads[bar];

      if (beatInBar === 0) {
        pad.forEach((f) => {
          this.playTone(ctx, bus, {
            type: 'sine',
            freq: f,
            startAt: now,
            attack: 0.16,
            duration: 1.32,
            gain: 0.075,
          });
        });
      }
      if (beatInBar === 0 || beatInBar === 2) {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: root,
          startAt: now,
          attack: 0.02,
          duration: 0.36,
          gain: 0.14,
        });
      }
      if (beatInBar === 3) {
        this.playTone(ctx, bus, {
          type: 'triangle',
          freq: pad[2],
          startAt: now,
          attack: 0.015,
          duration: 0.28,
          gain: 0.045,
          filterHz: 950,
        });
      }
      return;
    }

    // Arcade: Upbeat yet gentle warm marimba groove (C -> G -> Am -> F)
    const chords = [
      [261.63, 329.63, 392.0],
      [196.0, 246.94, 293.66],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
    ];
    const bass = [130.81, 98.0, 110.0, 87.31];
    const arp = [523.25, 659.25, 587.33, 440, 392, 493.88, 587.33, 493.88, 440, 523.25, 659.25, 523.25, 349.23, 440, 523.25, 440];

    if (beatInBar === 0) {
      chords[bar].forEach((f) => {
        this.playTone(ctx, bus, {
          type: 'sine',
          freq: f,
          startAt: now,
          attack: 0.025,
          duration: 0.65,
          gain: 0.07,
        });
      });
    }
    if (beatInBar === 0 || beatInBar === 2) {
      this.playTone(ctx, bus, {
        type: 'sine',
        freq: bass[bar],
        startAt: now,
        attack: 0.01,
        duration: 0.24,
        gain: 0.14,
      });
    }
    if (beatInBar % 2 === 1) {
      this.playTone(ctx, bus, {
        type: 'triangle',
        freq: arp[step],
        startAt: now,
        attack: 0.008,
        duration: 0.18,
        gain: 0.048,
        filterHz: 1550,
      });
    }
  }

  public startMusic(ctx: AudioContext, theme: MusicTheme): void {
    if (typeof window === 'undefined' || ctx.state !== 'running') return;
    this.lastCtx = ctx;
    if (this.activeTheme === theme && this.musicTimerId !== null) {
      // Ensure volume is gently restored if resumed
      const bus = this.ensureMusicBus(ctx, theme);
      const targetVol = this.musicTargetVol(theme);
      bus.gain.setTargetAtTime(targetVol, ctx.currentTime, 0.25);
      return;
    }

    this.stopMusic(ctx);
    this.activeTheme = theme;
    this.stepIndex = 0;

    const bus = this.ensureMusicBus(ctx, theme);
    const targetVol = this.musicTargetVol(theme);
    bus.gain.cancelScheduledValues(ctx.currentTime);
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(targetVol, ctx.currentTime + 0.55);

    const stepMs = theme === 'arcade' ? 290 : theme === 'spy' ? 355 : 385;
    this.scheduleMusicStep(ctx, theme);
    this.musicTimerId = window.setInterval(() => {
      if (ctx.state === 'running' && this.activeTheme === theme) {
        this.scheduleMusicStep(ctx, theme);
      }
    }, stepMs);
  }

  public stopMusic(ctx?: AudioContext | null): void {
    if (this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    this.activeTheme = null;
    if (this.musicGain && ctx) {
      try {
        this.musicGain.gain.cancelScheduledValues(ctx.currentTime);
        this.musicGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      } catch {
        // Ignore cleanup ramp errors
      }
    }
  }
}

export const fallbackAudioSynth = new FallbackAudioSynth();
