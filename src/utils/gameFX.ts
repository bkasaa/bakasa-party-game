import { soundEngine, type SoundKey, triggerHaptic } from './soundEngine';

export type GameFXSoundKey =
  | 'click'
  | 'confirm'
  | 'countdownTick'
  | 'countdownUrgent'
  | 'countdown'
  | 'buzzerLock'
  | 'buzzer'
  | 'successChime'
  | 'correct'
  | 'failBuzz'
  | 'wrong'
  | 'explosion'
  | 'cardFlip'
  | 'diceRoll'
  | 'kick'
  | 'goal'
  | 'whistle'
  | 'reveal'
  | 'victoryFanfare'
  | 'win';

const SOUND_KEY_MAP: Record<GameFXSoundKey, SoundKey> = {
  click: 'click',
  confirm: 'confirm',
  countdownTick: 'tick',
  countdownUrgent: 'tickUrgent',
  countdown: 'countdown',
  buzzerLock: 'buzzerLock',
  buzzer: 'buzzer',
  successChime: 'correct',
  correct: 'correct',
  failBuzz: 'wrong',
  wrong: 'wrong',
  explosion: 'explosion',
  cardFlip: 'cardFlip',
  diceRoll: 'diceRoll',
  kick: 'kick',
  goal: 'goal',
  whistle: 'whistle',
  reveal: 'reveal',
  victoryFanfare: 'victory',
  win: 'win',
};

const HAPTIC_MAP: Partial<Record<GameFXSoundKey, number | number[]>> = {
  confirm: 18,
  buzzerLock: [25, 20, 35],
  buzzer: [50, 30, 60],
  successChime: [18, 24],
  correct: [18, 24],
  failBuzz: [40, 30, 50],
  wrong: [40, 30, 50],
  explosion: [60, 40, 90],
  cardFlip: 12,
  diceRoll: [14, 24, 14],
  kick: 22,
  goal: [35, 40, 70],
  whistle: [20, 30, 20],
  reveal: 16,
  victoryFanfare: [30, 40, 60],
  win: [35, 45, 80],
};

/**
 * The 7 core juice effects (CONSULT 2026-12-26) with fixed timings.
 * Transform/opacity only, so everything stays on the compositor at 60fps.
 * Classes are injected once by ensureFxStyles(); helpers below apply them.
 * Wake Lock opt-in for any game screen: `useWakeLock(isPlaying)` from
 * src/hooks/useWakeLock.ts (already wired globally in App + tournament flow).
 */
export const FX_TIMINGS = {
  pressMs: 140,
  popInMs: 260,
  scoreTickMs: 300,
  correctFlashMs: 360,
  wrongShakeMs: 320,
  revealMs: 420,
  winPopMs: 520,
  confettiMs: 1400,
} as const;

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

let fxStylesInjected = false;

export function ensureFxStyles(): void {
  if (fxStylesInjected || typeof document === 'undefined') return;
  fxStylesInjected = true;
  const style = document.createElement('style');
  style.dataset.qadaFx = 'true';
  style.textContent = `
.fx-press{transition:transform ${FX_TIMINGS.pressMs}ms cubic-bezier(.34,1.56,.64,1)}
.fx-press:active{transform:scale(.96)}
@keyframes fx-pop-in{0%{opacity:0;transform:scale(.88) translateY(10px)}100%{opacity:1;transform:scale(1) translateY(0)}}
.fx-pop-in{animation:fx-pop-in ${FX_TIMINGS.popInMs}ms cubic-bezier(.34,1.56,.64,1) both}
@keyframes fx-score-tick{0%{transform:scale(1)}40%{transform:scale(1.22)}100%{transform:scale(1)}}
.fx-score-tick{animation:fx-score-tick ${FX_TIMINGS.scoreTickMs}ms cubic-bezier(.34,1.56,.64,1) both}
@keyframes fx-correct-flash{0%{opacity:0;transform:scale(.96)}35%{opacity:.55}100%{opacity:0;transform:scale(1.04)}}
.fx-correct-flash{position:relative}
.fx-correct-flash::after{content:'';position:absolute;inset:0;border-radius:inherit;background:#22c55e;pointer-events:none;animation:fx-correct-flash ${FX_TIMINGS.correctFlashMs}ms ease-out both}
@keyframes fx-wrong-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-7px)}45%{transform:translateX(6px)}70%{transform:translateX(-4px)}90%{transform:translateX(2px)}}
.fx-wrong-shake{animation:fx-wrong-shake ${FX_TIMINGS.wrongShakeMs}ms cubic-bezier(.36,.07,.19,.97) both}
@keyframes fx-reveal{0%{opacity:0;transform:scale(.8) rotate(-2deg)}60%{opacity:1;transform:scale(1.05) rotate(1deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
.fx-reveal{animation:fx-reveal ${FX_TIMINGS.revealMs}ms cubic-bezier(.34,1.56,.64,1) both}
@keyframes fx-win-pop{0%{opacity:0;transform:scale(.7) translateY(16px)}55%{opacity:1;transform:scale(1.06) translateY(0)}100%{opacity:1;transform:scale(1) translateY(0)}}
.fx-win-pop{animation:fx-win-pop ${FX_TIMINGS.winPopMs}ms cubic-bezier(.34,1.56,.64,1) both}
@media (prefers-reduced-motion: reduce){
.fx-press{transition:none}.fx-press:active{transform:none}
.fx-pop-in,.fx-score-tick,.fx-wrong-shake,.fx-reveal,.fx-win-pop{animation:none}
.fx-correct-flash::after{animation:none;opacity:0}
}`;
  document.head.appendChild(style);
}

function applyFxClass(el: HTMLElement | null | undefined, cls: string, ms: number): void {
  if (!el || prefersReducedMotion()) return;
  ensureFxStyles();
  el.classList.remove(cls);
  void el.offsetWidth; // restart animation
  el.classList.add(cls);
  window.setTimeout(() => el.classList.remove(cls), ms + 40);
}

const CONFETTI_COLORS = ['#F59E0B', '#FF6B4A', '#14B8A6', '#EC4899', '#8B5CF6', '#FDE68A'];

/**
 * Shared GameFX utility wrapping synthesized Web Audio SFX, haptics,
 * the 7 core juice effects, and global mute/volume controls.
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

  /** 3-2-1 beeps; secondsLeft<=0 plays the higher "go" beep. */
  playCountdown(secondsLeft: number): void {
    if (secondsLeft <= 0) {
      soundEngine.play('countdown', 1);
      triggerHaptic([25, 30, 40]);
    } else if (secondsLeft <= 3) {
      soundEngine.play('countdown', (3 - secondsLeft) / 3);
      triggerHaptic(16);
    }
  },

  vibrate(pattern: number | number[] = 15): void {
    triggerHaptic(pattern);
  },

  // --- 7 core effects (fixed timings, transform/opacity only) ---
  /** 1. Press feedback: add once to a button (scale .96 on :active). */
  press(el: HTMLElement | null | undefined): void {
    if (!el || prefersReducedMotion()) return;
    ensureFxStyles();
    el.classList.add('fx-press');
  },
  /** 2. Pop-in entrance for cards/rows. */
  popIn(el: HTMLElement | null | undefined): void {
    applyFxClass(el, 'fx-pop-in', FX_TIMINGS.popInMs);
  },
  /** 3. Score number tick when points change. */
  scoreTick(el: HTMLElement | null | undefined): void {
    applyFxClass(el, 'fx-score-tick', FX_TIMINGS.scoreTickMs);
  },
  /** 4. Correct-answer green flash overlay. */
  correctFlash(el: HTMLElement | null | undefined): void {
    applyFxClass(el, 'fx-correct-flash', FX_TIMINGS.correctFlashMs);
  },
  /** 5. Wrong-answer shake. */
  wrongShake(el: HTMLElement | null | undefined): void {
    applyFxClass(el, 'fx-wrong-shake', FX_TIMINGS.wrongShakeMs);
  },
  /** 6. Reveal moment (answer/card/zoom). */
  reveal(el: HTMLElement | null | undefined): void {
    applyFxClass(el, 'fx-reveal', FX_TIMINGS.revealMs);
  },
  /** 7a. Win pop for the champion card. */
  winPop(el: HTMLElement | null | undefined): void {
    applyFxClass(el, 'fx-win-pop', FX_TIMINGS.winPopMs);
  },
  /** 7b. Confetti-lite: ~36 WAAPI pieces, self-cleaning, reduced-motion safe. */
  confettiLite(container?: HTMLElement | null): void {
    if (typeof document === 'undefined' || prefersReducedMotion()) return;
    const host = container ?? document.body;
    const layer = document.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.style.cssText =
      'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:60';
    host.appendChild(layer);
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < 36; i++) {
      const piece = document.createElement('div');
      const size = 6 + Math.random() * 7;
      piece.style.cssText = `position:absolute;top:-16px;left:${Math.random() * w}px;width:${size}px;height:${size * (Math.random() > 0.5 ? 1 : 0.45)}px;border-radius:2px;background:${CONFETTI_COLORS[i % CONFETTI_COLORS.length]};opacity:0;will-change:transform,opacity`;
      layer.appendChild(piece);
      const drift = (Math.random() - 0.5) * 160;
      const spin = (Math.random() - 0.5) * 720;
      piece.animate(
        [
          { transform: 'translate3d(0,0,0) rotate(0deg)', opacity: 1 },
          {
            transform: `translate3d(${drift}px,${h * (0.55 + Math.random() * 0.4)}px,0) rotate(${spin}deg)`,
            opacity: 0,
          },
        ],
        {
          duration: FX_TIMINGS.confettiMs * (0.75 + Math.random() * 0.5),
          delay: Math.random() * 220,
          easing: 'cubic-bezier(.2,.7,.4,1)',
          fill: 'forwards',
        }
      );
    }
    window.setTimeout(() => layer.remove(), FX_TIMINGS.confettiMs + 700);
  },

  shake(target?: HTMLElement | null, durationMs = 360): void {
    if (typeof document === 'undefined' || prefersReducedMotion()) return;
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
