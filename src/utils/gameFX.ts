import { soundEngine, type SoundKey, triggerHaptic } from './soundEngine';

export type GameFXSoundKey =
  | 'click'
  | 'countdownTick'
  | 'countdownUrgent'
  | 'buzzerLock'
  | 'successChime'
  | 'failBuzz'
  | 'explosion'
  | 'cardFlip'
  | 'diceRoll'
  | 'victoryFanfare';

const SOUND_KEY_MAP: Record<GameFXSoundKey, SoundKey> = {
  click: 'click',
  countdownTick: 'tick',
  countdownUrgent: 'tickUrgent',
  buzzerLock: 'buzzerLock',
  successChime: 'correct',
  failBuzz: 'wrong',
  explosion: 'explosion',
  cardFlip: 'cardFlip',
  diceRoll: 'diceRoll',
  victoryFanfare: 'victory',
};

const HAPTIC_MAP: Partial<Record<GameFXSoundKey, number | number[]>> = {
  buzzerLock: [25, 20, 35],
  successChime: [18, 24],
  failBuzz: [40, 30, 50],
  explosion: [60, 40, 90],
  cardFlip: 12,
  diceRoll: [14, 24, 14],
  victoryFanfare: [30, 40, 60],
};

/**
 * Shared GameFX utility wrapping synthesized Web Audio SFX, haptics,
 * CSS screen-shake effects, and global mute controls.
 */
export const GameFX = {
  play(key: GameFXSoundKey, options?: { urgency?: number; vibrate?: boolean }): void {
    const mapped = SOUND_KEY_MAP[key];
    soundEngine.play(mapped, options?.urgency ?? 0);
    if (options?.vibrate !== false) {
      const pattern = HAPTIC_MAP[key];
      if (pattern) {
        triggerHaptic(pattern);
      }
    }
  },

  playUrgentTick(secondsLeft: number, totalSeconds = 5): void {
    if (secondsLeft <= 0) return;
    if (secondsLeft <= 3) {
      soundEngine.play('tickUrgent', 1);
      triggerHaptic(18);
    } else {
      const urgency = Math.min(1, Math.max(0, 1 - secondsLeft / Math.max(1, totalSeconds)));
      soundEngine.play('tick', urgency);
    }
  },

  vibrate(pattern: number | number[] = 15): void {
    triggerHaptic(pattern);
  },

  shake(target?: HTMLElement | null, durationMs = 360): void {
    if (typeof document === 'undefined') return;
    const el = target ?? document.getElementById('root') ?? document.body;
    if (!el) return;
    el.classList.remove('animate-screen-shake');
    void el.offsetWidth;
    el.classList.add('animate-screen-shake');
    window.setTimeout(() => {
      el.classList.remove('animate-screen-shake');
    }, durationMs);
  },

  isMuted(): boolean {
    return soundEngine.isMuted();
  },

  setMuted(muted: boolean): void {
    soundEngine.setMuted(muted);
  },

  toggleMute(): boolean {
    return soundEngine.toggleMute();
  },

  subscribe(listener: (muted: boolean) => void): () => void {
    return soundEngine.subscribe(listener);
  },
};
