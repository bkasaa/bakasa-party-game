import { MUSIC_FILE_MAP, SFX_FILE_MAP } from './audioManifest';
import { fallbackAudioSynth } from './fallbackAudioSynth';

export type SoundKey =
  | 'click'
  | 'pop'
  | 'next'
  | 'whoosh'
  | 'reveal'
  | 'vote'
  | 'tick'
  | 'tickUrgent'
  | 'explosion'
  | 'victory'
  | 'goal'
  | 'correct'
  | 'catch'
  | 'gold'
  | 'defeat'
  | 'wrong'
  | 'error'
  | 'hit'
  | 'slash'
  | 'bounce'
  | 'sting'
  | 'powerup'
  | 'freeze'
  | 'shatter'
  | 'wallBounce'
  | 'heartbeat'
  | 'laser'
  | 'clash'
  | 'splash'
  | 'cardFlip'
  | 'diceRoll'
  | 'buzzerLock'
  | 'confirm'
  | 'countdown'
  | 'buzzer'
  | 'kick'
  | 'whistle'
  | 'win';

export type MusicTheme = 'ambient' | 'spy' | 'arcade';

const MUTE_STORAGE_KEY = 'bakasa_sound_muted';
const MUSIC_MUTE_STORAGE_KEY = 'qada_music_muted';
const SFX_VOLUME_STORAGE_KEY = 'qada_sfx_volume_v1';
const MUSIC_VOLUME_STORAGE_KEY = 'qada_music_volume_v1';

function loadVolume(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const v = Number(raw);
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
  } catch {
    return fallback;
  }
}

const PITCH_JITTER_SOUNDS = new Set<SoundKey>([
  'click',
  'pop',
  'tick',
  'hit',
  'slash',
  'bounce',
  'wallBounce',
  'clash',
  'catch',
  'cardFlip',
  'laser',
  'kick',
]);

const DEFAULT_SFX_VOLUME: Partial<Record<SoundKey, number>> = {
  click: 0.55,
  pop: 0.62,
  tick: 0.52,
  wallBounce: 0.45,
  whoosh: 0.65,
  victory: 0.88,
  goal: 0.88,
  explosion: 0.9,
  confirm: 0.7,
  countdown: 0.65,
  buzzer: 0.85,
  kick: 0.8,
  whistle: 0.7,
  win: 0.92,
};

let lastHapticAt = 0;

export function triggerHaptic(pattern: number | number[] = 15): void {
  if (typeof navigator === 'undefined') return;
  const now = performance.now();
  if (now - lastHapticAt < 28) return;
  lastHapticAt = now;
  if (navigator.vibrate) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration failures on unsupported devices/iframes
    }
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxMasterGain: GainNode | null = null;
  private muted: boolean = false;
  private musicMuted: boolean = false;
  private sfxVolume: number = loadVolume(SFX_VOLUME_STORAGE_KEY, 1);
  private musicVolume: number = loadVolume(MUSIC_VOLUME_STORAGE_KEY, 1);
  private volumeListeners: Set<(sfx: number, music: number) => void> = new Set();

  // External manifest overrides + decoded buffer & audio pool caches
  private customUrls: Partial<Record<SoundKey, string>> = { ...SFX_FILE_MAP };
  private musicUrls: Record<MusicTheme, string> = { ...MUSIC_FILE_MAP };
  private decodedBuffers: Map<string, AudioBuffer> = new Map();
  private inFlightLoads: Map<string, Promise<AudioBuffer | null>> = new Map();
  private verifiedMusicUrls: Set<string> = new Set();
  private inFlightMusicProbes: Map<string, Promise<boolean>> = new Map();
  private unavailableUrls: Set<string> = new Set();
  private htmlPool: Map<string, HTMLAudioElement[]> = new Map();

  private listeners: Set<(muted: boolean) => void> = new Set();
  private musicListeners: Set<(muted: boolean) => void> = new Set();

  // Looping <audio> element for curated BGM tracks
  private bgmAudio: HTMLAudioElement | null = null;
  private currentBgmUrl: string | null = null;
  private activeMusic: MusicTheme | null = null;
  private overrideTheme: MusicTheme | null = null;
  private ambientEnabled: boolean = false;
  private pageHidden: boolean = typeof document !== 'undefined' ? document.hidden : false;

  private unlocked: boolean = false;
  private preloadedManifest: boolean = false;
  private globalListenersBound: boolean = false;
  private lastPlayAt: number = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
      this.musicMuted = localStorage.getItem(MUSIC_MUTE_STORAGE_KEY) === 'true';
    } catch {
      this.muted = false;
      this.musicMuted = false;
    }
    fallbackAudioSynth.setSfxVolume(this.sfxVolume);
    fallbackAudioSynth.setMusicVolume(this.musicVolume);
    this.installGlobalInteractions();
  }

  public installGlobalUnlock(): void {
    this.installGlobalInteractions();
  }

  private getTargetMusicTheme(): MusicTheme | null {
    return this.overrideTheme ?? (this.ambientEnabled ? 'ambient' : null);
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.sfxMasterGain) {
      this.sfxMasterGain = this.ctx.createGain();
      this.sfxMasterGain.gain.setValueAtTime(0.9 * this.sfxVolume, this.ctx.currentTime);
      this.sfxMasterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private preloadExternalManifest(): void {
    if (this.preloadedManifest || typeof window === 'undefined') return;
    this.preloadedManifest = true;

    // Warm all manifest SFX and music availability lazily so real .mp3 files load seamlessly
    (Object.keys(this.customUrls) as SoundKey[]).forEach((key) => {
      const url = this.customUrls[key];
      if (url) {
        void this.loadDecodedBuffer(url);
      }
    });

    (Object.values(this.musicUrls) as string[]).forEach((url) => {
      if (url) {
        void this.probeMusicUrl(url);
      }
    });
  }

  private async probeMusicUrl(url: string): Promise<boolean> {
    if (this.verifiedMusicUrls.has(url)) return true;
    if (this.unavailableUrls.has(url)) return false;

    const existing = this.inFlightMusicProbes.get(url);
    if (existing) return existing;

    const probePromise = (async (): Promise<boolean> => {
      try {
        let res = await fetch(url, { method: 'HEAD', cache: 'force-cache' });
        if (res.status === 405) {
          res = await fetch(url, {
            method: 'GET',
            headers: { Range: 'bytes=0-15' },
            cache: 'force-cache',
          });
        }
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (!res.ok || contentType.includes('text/html') || contentType.includes('xhtml')) {
          this.unavailableUrls.add(url);
          return false;
        }
        this.verifiedMusicUrls.add(url);
        return true;
      } catch {
        this.unavailableUrls.add(url);
        return false;
      } finally {
        this.inFlightMusicProbes.delete(url);
      }
    })();

    this.inFlightMusicProbes.set(url, probePromise);
    return probePromise;
  }

  private async loadDecodedBuffer(url: string): Promise<AudioBuffer | null> {
    if (this.unavailableUrls.has(url)) return null;
    const cached = this.decodedBuffers.get(url);
    if (cached) return cached;

    const existing = this.inFlightLoads.get(url);
    if (existing) return existing;

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(url, { cache: 'force-cache' });
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        // Guard against SPA HTML fallback returning 200 text/html for missing audio files
        if (!res.ok || contentType.includes('text/html')) {
          this.unavailableUrls.add(url);
          return null;
        }
        const raw = await res.arrayBuffer();
        const ctx = this.getAudioContext();
        if (!ctx) return null;
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        this.decodedBuffers.set(url, decoded);
        return decoded;
      } catch {
        this.unavailableUrls.add(url);
        return null;
      } finally {
        this.inFlightLoads.delete(url);
      }
    })();

    this.inFlightLoads.set(url, promise);
    return promise;
  }

  private playHtmlPooled(url: string, volume: number, rate: number): void {
    if (typeof window === 'undefined' || this.unavailableUrls.has(url)) return;
    try {
      let pool = this.htmlPool.get(url);
      if (!pool) {
        pool = [];
        this.htmlPool.set(url, pool);
      }
      let audio = pool.find((el) => el.paused || el.ended);
      if (!audio) {
        if (pool.length < 4) {
          audio = new Audio(url);
          audio.preload = 'auto';
          audio.addEventListener('error', () => {
            this.unavailableUrls.add(url);
          });
          pool.push(audio);
        } else {
          audio = pool[0];
        }
      }
      audio.currentTime = 0;
      audio.volume = Math.max(0, Math.min(1, volume));
      audio.playbackRate = rate;
      audio.play().catch(() => {
        // Silent no-op when autoplay blocked or asset unavailable
      });
    } catch {
      this.unavailableUrls.add(url);
    }
  }

  private ensureBgmAudio(url: string): HTMLAudioElement | null {
    if (typeof window === 'undefined' || this.unavailableUrls.has(url)) return null;
    if (!this.bgmAudio) {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0.24;
      el.addEventListener('error', () => {
        if (this.currentBgmUrl) {
          this.unavailableUrls.add(this.currentBgmUrl);
        }
      });
      this.bgmAudio = el;
    }
    if (this.currentBgmUrl !== url) {
      this.currentBgmUrl = url;
      this.bgmAudio.src = url;
      this.bgmAudio.load();
    }
    return this.bgmAudio;
  }

  private pauseMusicLoop(): void {
    if (this.bgmAudio && !this.bgmAudio.paused) {
      try {
        this.bgmAudio.pause();
      } catch {
        // Ignore pause cleanup errors
      }
    }
    fallbackAudioSynth.stopMusic(this.ctx);
  }

  private syncMusicPlayback(): void {
    if (!this.unlocked) return; // no audio before the first user gesture
    const target = this.getTargetMusicTheme();
    this.activeMusic = target;

    if (!target || this.muted || this.musicMuted || this.pageHidden) {
      this.pauseMusicLoop();
      return;
    }

    const url = this.musicUrls[target];
    if (url && this.verifiedMusicUrls.has(url)) {
      // Real .mp3 track available: ensure fallback stops and play the .mp3
      fallbackAudioSynth.stopMusic(this.ctx);
      const bgm = this.ensureBgmAudio(url);
      if (!bgm) return;
      bgm.volume = (target === 'arcade' ? 0.22 : target === 'spy' ? 0.24 : 0.25) * this.musicVolume;
      if (bgm.paused) {
        bgm.play().catch(() => {
          // Wait for first user gesture
        });
      }
      return;
    }

    if (url && !this.unavailableUrls.has(url)) {
      // Probe once whether the real .mp3 exists before choosing .mp3 vs fallback
      void this.probeMusicUrl(url).then(() => {
        if (this.getTargetMusicTheme() === target && !this.pageHidden) {
          this.syncMusicPlayback();
        }
      });
      return;
    }

    // No external .mp3 present yet -> play calm, warm synthesized lounge/theme groove
    if (this.bgmAudio && !this.bgmAudio.paused) {
      try {
        this.bgmAudio.pause();
      } catch {
        // Ignore pause cleanup errors
      }
    }
    const ctx = this.getAudioContext();
    if (ctx && ctx.state === 'running') {
      fallbackAudioSynth.startMusic(ctx, target);
    }
  }

  private installGlobalInteractions(): void {
    if (typeof window === 'undefined' || this.globalListenersBound) return;
    this.globalListenersBound = true;

    const handleFirstGesture = () => {
      this.unlock();
    };

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      this.pageHidden = document.hidden;
      if (this.pageHidden) {
        this.pauseMusicLoop();
        if (this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      } else {
        if (this.ctx && this.ctx.state === 'suspended' && (!this.muted || !this.musicMuted)) {
          this.ctx
            .resume()
            .then(() => this.syncMusicPlayback())
            .catch(() => {});
        } else {
          this.syncMusicPlayback();
        }
      }
    };

    const handlePageHide = () => {
      this.pageHidden = true;
      this.pauseMusicLoop();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    };

    const handlePageShow = () => {
      this.pageHidden = typeof document !== 'undefined' ? document.hidden : false;
      if (!this.pageHidden && this.ctx && this.ctx.state === 'suspended' && (!this.muted || !this.musicMuted)) {
        this.ctx
          .resume()
          .then(() => this.syncMusicPlayback())
          .catch(() => {});
      } else {
        this.syncMusicPlayback();
      }
    };

    const findInteractiveTarget = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      const el = target.closest('button, [role="button"], a[href]');
      if (!(el instanceof HTMLElement)) return null;
      if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return null;
      if (el.dataset.noTactile === 'true' || el.closest('[data-no-tactile="true"]')) return null;
      return el;
    };

    const handlePointerDown = (e: Event) => {
      handleFirstGesture();
      const interactive = findInteractiveTarget(e.target);
      if (interactive) {
        triggerHaptic(15);
      }
    };

    const handleButtonClick = (e: Event) => {
      const interactive = findInteractiveTarget(e.target);
      if (!interactive) return;
      handleFirstGesture();
      const elapsed = performance.now() - this.lastPlayAt;
      if (elapsed > 65) {
        this.play('click');
      }
    };

    window.addEventListener('touchstart', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('click', handleButtonClick, { capture: false, passive: true });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
  }

  public timeSinceLastPlay(): number {
    return performance.now() - this.lastPlayAt;
  }

  public registerAudioAssets(urls: Partial<Record<SoundKey, string>>): void {
    this.customUrls = { ...this.customUrls, ...urls };
    Object.values(urls).forEach((src) => {
      if (src) {
        this.unavailableUrls.delete(src);
        void this.loadDecodedBuffer(src);
      }
    });
  }

  public registerMusicAssets(urls: Partial<Record<MusicTheme, string>>): void {
    this.musicUrls = { ...this.musicUrls, ...urls };
    Object.values(urls).forEach((src) => {
      if (src) {
        this.unavailableUrls.delete(src);
        this.verifiedMusicUrls.delete(src);
      }
    });
    this.syncMusicPlayback();
  }

  public unlock(): void {
    this.unlocked = true;
    const ctx = this.getAudioContext();
    if (ctx && !this.unlocked) {
      try {
        const silentBuffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = silentBuffer;
        source.connect(ctx.destination);
        source.start(0);
      } catch {
        // Ignore if context is not ready yet
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          this.unlocked = true;
          this.preloadExternalManifest();
          this.syncMusicPlayback();
        })
        .catch(() => {});
    } else {
      this.unlocked = true;
      this.preloadExternalManifest();
      this.syncMusicPlayback();
    }
  }

  public vibrate(pattern: number | number[] = 15): void {
    triggerHaptic(pattern);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public setMuted(value: boolean): void {
    this.muted = value;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, String(value));
    } catch {
      // Ignore storage failures
    }
    this.syncMusicPlayback();
    this.listeners.forEach((cb) => cb(this.muted));
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.play('pop');
    }
    return this.muted;
  }

  public setMusicMuted(value: boolean): void {
    this.musicMuted = value;
    try {
      localStorage.setItem(MUSIC_MUTE_STORAGE_KEY, String(value));
    } catch {
      // Ignore storage failures
    }
    this.syncMusicPlayback();
    this.musicListeners.forEach((cb) => cb(this.musicMuted));
  }

  public toggleMusicMute(): boolean {
    this.setMusicMuted(!this.musicMuted);
    return this.musicMuted;
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setSfxVolume(value: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, value));
    try {
      localStorage.setItem(SFX_VOLUME_STORAGE_KEY, String(this.sfxVolume));
    } catch {
      // Ignore storage failures
    }
    if (this.ctx && this.sfxMasterGain) {
      this.sfxMasterGain.gain.setTargetAtTime(0.9 * this.sfxVolume, this.ctx.currentTime, 0.03);
    }
    fallbackAudioSynth.setSfxVolume(this.sfxVolume);
    this.volumeListeners.forEach((cb) => cb(this.sfxVolume, this.musicVolume));
  }

  public setMusicVolume(value: number): void {
    this.musicVolume = Math.max(0, Math.min(1, value));
    try {
      localStorage.setItem(MUSIC_VOLUME_STORAGE_KEY, String(this.musicVolume));
    } catch {
      // Ignore storage failures
    }
    fallbackAudioSynth.setMusicVolume(this.musicVolume);
    if (this.bgmAudio && this.activeMusic) {
      const base = this.activeMusic === 'arcade' ? 0.22 : this.activeMusic === 'spy' ? 0.24 : 0.25;
      this.bgmAudio.volume = base * this.musicVolume;
    }
    this.volumeListeners.forEach((cb) => cb(this.sfxVolume, this.musicVolume));
  }

  public subscribeVolumes(cb: (sfx: number, music: number) => void): () => void {
    this.volumeListeners.add(cb);
    return () => {
      this.volumeListeners.delete(cb);
    };
  }

  public subscribe(cb: (muted: boolean) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  public subscribeMusic(cb: (muted: boolean) => void): () => void {
    this.musicListeners.add(cb);
    return () => {
      this.musicListeners.delete(cb);
    };
  }

  public setAmbientEnabled(enabled: boolean): void {
    if (this.ambientEnabled === enabled) return;
    this.ambientEnabled = enabled;
    this.syncMusicPlayback();
  }

  public startMusic(theme: MusicTheme): void {
    if (theme === 'ambient') {
      this.ambientEnabled = true;
      this.overrideTheme = null;
    } else {
      this.overrideTheme = theme;
    }
    this.syncMusicPlayback();
  }

  public stopMusic(): void {
    this.overrideTheme = null;
    this.syncMusicPlayback();
  }

  public getActiveMusicTheme(): MusicTheme | null {
    return this.activeMusic;
  }

  private playBufferSfx(buffer: AudioBuffer, volume: number, rate: number): boolean {
    const ctx = this.getAudioContext();
    if (!ctx || ctx.state !== 'running') return false;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.setValueAtTime(rate, ctx.currentTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      src.connect(gain);
      gain.connect(this.sfxMasterGain ?? ctx.destination);
      src.start(0);
      return true;
    } catch {
      return false;
    }
  }

  private playWarmFallback(sound: SoundKey, urgency: number, rate: number): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'running') {
      fallbackAudioSynth.playSfx(ctx, sound, urgency, rate);
    } else {
      ctx
        .resume()
        .then(() => {
          if (!this.muted && !this.pageHidden && ctx.state === 'running') {
            fallbackAudioSynth.playSfx(ctx, sound, urgency, rate);
          }
        })
        .catch(() => {});
    }
  }

  public play(sound: SoundKey, urgency = 0): void {
    this.lastPlayAt = performance.now();
    if (!this.unlocked || this.muted || this.pageHidden) return;

    const url = this.customUrls[sound];
    const baseVolume = DEFAULT_SFX_VOLUME[sound] ?? 0.78;
    const volume = Math.min(1, baseVolume + Math.max(0, Math.min(1, urgency)) * 0.16);
    const rate = PITCH_JITTER_SOUNDS.has(sound) ? 0.96 + Math.random() * 0.08 : 1;

    // 1. If the external .mp3 is already confirmed missing, play warm filtered fallback immediately
    if (!url || this.unavailableUrls.has(url)) {
      this.playWarmFallback(sound, urgency, rate);
      return;
    }

    // 2. If the real .mp3 AudioBuffer is decoded and ready, always prioritize playing it
    const buffer = this.decodedBuffers.get(url);
    if (buffer) {
      if (!this.playBufferSfx(buffer, volume, rate)) {
        this.playHtmlPooled(url, volume * this.sfxVolume, rate);
      }
      return;
    }

    // 3. First check/load the external .mp3; only invoke fallback if it does not exist on disk
    void this.loadDecodedBuffer(url).then((loaded) => {
      if (this.muted || this.pageHidden) return;
      if (loaded) {
        if (!this.playBufferSfx(loaded, volume, rate)) {
          this.playHtmlPooled(url, volume * this.sfxVolume, rate);
        }
      } else {
        this.playWarmFallback(sound, urgency, rate);
      }
    });
  }
}

export const soundEngine = new SoundEngine();
export const soundManager = soundEngine;
