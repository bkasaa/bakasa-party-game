import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, Eye, Lightbulb, Pause, Sparkles, ZoomIn } from 'lucide-react';
import {
  ZOOM_CATEGORIES,
  ZOOM_ITEMS,
  ZoomCategoryId,
  ZoomItem,
} from '../../data/zoomData';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import { Player, RoundDelta } from '../../types/game';
import { formatNumber } from '../../utils/formatNumber';
import { GameFX } from '../../utils/gameFX';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { pickUnseenItem } from '../../utils/usedItemsMemory';
import { ConfirmModal } from '../ConfirmModal';
import { LeaderboardScreen } from '../LeaderboardScreen';
import { PlayerAvatar } from '../PlayerAvatar';
import { TopBar } from '../TopBar';
import { ZoomIllustration } from './ZoomIllustration';

interface ZoomGameFlowProps {
  players: Player[];
  onApplyDeltas: (deltas: RoundDelta[]) => void;
  onExitToHub: () => void;
  onTournamentFinish?: (deltas: RoundDelta[]) => void;
}

type ZoomPhase = 'READY' | 'ZOOMING' | 'PICK_WINNER' | 'LEADERBOARD';

const ZOOM_DURATION_SEC = 18;
const TIER_3X_END_SEC = 6;
const TIER_2X_END_SEC = 12;

function zoomLevelLabel(scale: number): string {
  if (scale >= 3.2) return '🔍 قريبة أوي… تفاصيل بس';
  if (scale >= 1.8) return '🔍 بدأت تبان الملامح';
  if (scale > 1.05) return '🔍 قربت تكمل';
  return '✨ الصورة كاملة';
}

/** Deterministic confetti-lite pieces for the reveal moment (no media). */
const REVEAL_CONFETTI = [
  { left: '8%', dx: '-28px', rot: '300deg', color: 'var(--qada-gold)', delay: '0ms' },
  { left: '18%', dx: '18px', rot: '-260deg', color: 'var(--qada-accent-arcade)', delay: '40ms' },
  { left: '30%', dx: '-12px', rot: '380deg', color: 'var(--qada-accent-party)', delay: '80ms' },
  { left: '42%', dx: '24px', rot: '-320deg', color: 'var(--qada-gold-soft)', delay: '20ms' },
  { left: '52%', dx: '-20px', rot: '280deg', color: 'var(--qada-accent-arcade)', delay: '60ms' },
  { left: '62%', dx: '14px', rot: '-380deg', color: 'var(--qada-gold)', delay: '0ms' },
  { left: '72%', dx: '-16px', rot: '340deg', color: 'var(--qada-accent-party)', delay: '90ms' },
  { left: '82%', dx: '22px', rot: '-300deg', color: 'var(--qada-accent-football)', delay: '50ms' },
  { left: '90%', dx: '-24px', rot: '360deg', color: 'var(--qada-gold-soft)', delay: '30ms' },
] as const;

function computeZoomTransform(item: ZoomItem, progress: number) {
  const scale = Number((5.0 * Math.pow(1 / 5.0, progress)).toFixed(3));
  const panStrength = 1 - progress;
  const driftX = Math.sin(progress * Math.PI * 2.2) * 3.5 * panStrength;
  const driftY = Math.cos(progress * Math.PI * 1.8) * 3.5 * panStrength;
  const targetX = 50 + (item.focalX - 50) * panStrength + driftX;
  const targetY = 50 + (item.focalY - 50) * panStrength + driftY;
  return {
    scale,
    translateX: 50 - targetX,
    translateY: 50 - targetY,
  };
}

export const ZoomGameFlow: React.FC<ZoomGameFlowProps> = ({
  players,
  onApplyDeltas,
  onExitToHub,
  onTournamentFinish,
}) => {
  const [phase, setPhase] = useState<ZoomPhase>('READY');
  const [selectedCategory, setSelectedCategory] = useState<'الكل' | ZoomCategoryId>('الكل');
  const [totalRounds, setTotalRounds] = useState<3 | 5 | 7 | 10>(5);

  const [roundNum, setRoundNum] = useState<number>(1);
  const [currentItem, setCurrentItem] = useState<ZoomItem>(ZOOM_ITEMS[0]);
  const [pausedElapsedSec, setPausedElapsedSec] = useState<number>(0);
  const [potentialPointsUi, setPotentialPointsUi] = useState<1 | 2 | 3>(3);
  const [canUseHintUi, setCanUseHintUi] = useState<boolean>(false);
  const [hintCountdownUi, setHintCountdownUi] = useState<number>(8);
  const [hintRevealed, setHintRevealed] = useState<boolean>(false);
  const [earnedByPlayer, setEarnedByPlayer] = useState<Record<string, number>>({});
  const [roundDeltas, setRoundDeltas] = useState<RoundDelta[]>([]);
  const [roundScoreToast, setRoundScoreToast] = useState<{ key: number; text: string } | null>(
    null
  );
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [imageFailedId, setImageFailedId] = useState<string | null>(null);

  const startTimeRef = useRef<number>(0);
  const liveElapsedRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastSecBeepRef = useRef<number>(ZOOM_DURATION_SEC);
  const advancingRef = useRef<boolean>(false);

  // Direct DOM refs for silky-smooth 60fps zoom/HUD updates without React re-render stalls
  const zoomLayerRef = useRef<HTMLDivElement | null>(null);
  const zoomPctRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const timerLabelRef = useRef<HTMLSpanElement | null>(null);

  const filteredItems = useMemo(() => {
    const matches =
      selectedCategory === 'الكل'
        ? ZOOM_ITEMS
        : ZOOM_ITEMS.filter((it) => it.category === selectedCategory);
    return matches.length > 0 ? matches : ZOOM_ITEMS;
  }, [selectedCategory]);

  const isRoundInProgress = phase === 'ZOOMING' || phase === 'PICK_WINNER';
  useNavigationGuard(isRoundInProgress, () => setShowExitConfirm(true));

  const getTierPoints = useCallback(
    (elapsed: number): 1 | 2 | 3 =>
      elapsed <= TIER_3X_END_SEC ? 3 : elapsed <= TIER_2X_END_SEC ? 2 : 1,
    []
  );

  const drawNextItem = useCallback(
    (excludeId?: string): ZoomItem => {
      const pool = filteredItems.length > 0 ? filteredItems : ZOOM_ITEMS;
      if (pool.length === 1) return pool[0];

      const bucket = `zoom:${selectedCategory}`;
      let chosenId = pickUnseenItem(
        bucket,
        pool.map((it) => it.id)
      );

      // Guard against back-to-back identical item if the unseen cycle just reset
      if (excludeId && chosenId === excludeId) {
        const retryId = pickUnseenItem(
          bucket,
          pool.map((it) => it.id)
        );
        if (retryId && retryId !== excludeId) {
          chosenId = retryId;
        } else {
          const fallback = pool.find((it) => it.id !== excludeId);
          if (fallback) chosenId = fallback.id;
        }
      }

      return pool.find((it) => it.id === chosenId) ?? pool[0];
    },
    [filteredItems, selectedCategory]
  );

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const syncDomForElapsed = useCallback(
    (item: ZoomItem, elapsed: number, revealed: boolean) => {
      const progress = Math.max(0, Math.min(1, elapsed / ZOOM_DURATION_SEC));
      const { scale, translateX, translateY } = revealed
        ? { scale: 1, translateX: 0, translateY: 0 }
        : computeZoomTransform(item, progress);

      if (zoomLayerRef.current) {
        zoomLayerRef.current.style.transform = `scale(${scale}) translate3d(${translateX}%, ${translateY}%, 0)`;
      }
      if (zoomPctRef.current) {
        zoomPctRef.current.textContent = zoomLevelLabel(scale);
      }

      const rem = Math.max(0, ZOOM_DURATION_SEC - elapsed);
      const pts = getTierPoints(elapsed);

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${Math.max(0, 1 - progress)})`;
        progressBarRef.current.style.backgroundColor =
          pts === 3 ? '#10B981' : rem <= 3 ? '#E11D48' : '#F59E0B';
      }
      if (timerLabelRef.current) {
        timerLabelRef.current.textContent = revealed
          ? `تخمين بـ +${formatNumber(pts)} نقط`
          : `${rem.toFixed(1)} ث · +${formatNumber(pts)} نقط`;
      }
    },
    [getTierPoints]
  );

  useEffect(() => {
    advancingRef.current = false;
    if (phase !== 'ZOOMING') {
      stopAnimation();
      if (phase === 'PICK_WINNER') {
        syncDomForElapsed(currentItem, liveElapsedRef.current, true);
      }
      return;
    }

    startTimeRef.current = performance.now();
    liveElapsedRef.current = 0;
    lastSecBeepRef.current = ZOOM_DURATION_SEC;

    let lastTier: 1 | 2 | 3 = 3;
    let lastCanHint = false;
    let lastHintWait = 8;
    let lastTextUpdateAt = 0;

    setPausedElapsedSec(0);
    setPotentialPointsUi(3);
    setCanUseHintUi(false);
    setHintCountdownUi(8);
    syncDomForElapsed(currentItem, 0, false);

    const step = (now: number) => {
      const elapsed = Math.min(ZOOM_DURATION_SEC, (now - startTimeRef.current) / 1000);
      liveElapsedRef.current = elapsed;

      // Update GPU transform & progress bar every frame at 60fps
      const progress = Math.max(0, Math.min(1, elapsed / ZOOM_DURATION_SEC));
      const { scale, translateX, translateY } = computeZoomTransform(currentItem, progress);

      if (zoomLayerRef.current) {
        zoomLayerRef.current.style.transform = `scale(${scale}) translate3d(${translateX}%, ${translateY}%, 0)`;
      }
      if (progressBarRef.current) {
        const ptsNow = getTierPoints(elapsed);
        const remNow = Math.max(0, ZOOM_DURATION_SEC - elapsed);
        progressBarRef.current.style.transform = `scaleX(${Math.max(0, 1 - progress)})`;
        progressBarRef.current.style.backgroundColor =
          ptsNow === 3 ? '#10B981' : remNow <= 3 ? '#E11D48' : '#F59E0B';
      }

      // Throttle text node updates (~10fps)
      if (now - lastTextUpdateAt >= 90) {
        lastTextUpdateAt = now;
        const ptsNow = getTierPoints(elapsed);
        const remNow = Math.max(0, ZOOM_DURATION_SEC - elapsed);
        if (zoomPctRef.current) {
          zoomPctRef.current.textContent = zoomLevelLabel(scale);
        }
        if (timerLabelRef.current) {
          timerLabelRef.current.textContent = `${remNow.toFixed(1)} ث · +${formatNumber(ptsNow)} نقط`;
        }

        if (ptsNow !== lastTier) {
          lastTier = ptsNow;
          setPotentialPointsUi(ptsNow);
        }
        const canHintNow = elapsed >= 8;
        if (canHintNow !== lastCanHint) {
          lastCanHint = canHintNow;
          setCanUseHintUi(canHintNow);
        } else if (!canHintNow) {
          const waitSec = Math.max(1, Math.ceil(8 - elapsed));
          if (waitSec !== lastHintWait) {
            lastHintWait = waitSec;
            setHintCountdownUi(waitSec);
          }
        }
      }

      const secLeft = Math.ceil(ZOOM_DURATION_SEC - elapsed);
      if (secLeft !== lastSecBeepRef.current && secLeft > 0) {
        lastSecBeepRef.current = secLeft;
        if (secLeft <= 3) {
          GameFX.playUrgentTick(secLeft, 3);
        } else if (secLeft === 12 || secLeft === 6) {
          GameFX.play('countdownTick');
        }
      }

      if (elapsed >= ZOOM_DURATION_SEC) {
        rafRef.current = null;
        setPausedElapsedSec(ZOOM_DURATION_SEC);
        setPotentialPointsUi(1);
        soundManager.play('reveal');
        triggerHaptic(35);
        setPhase('PICK_WINNER');
        return;
      }

      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
    return stopAnimation;
  }, [phase, roundNum, currentItem, getTierPoints, stopAnimation, syncDomForElapsed]);

  const startMatch = () => {
    if (advancingRef.current) return;
    advancingRef.current = true;
    soundManager.unlock();
    soundManager.play('next');
    stopAnimation();
    const init: Record<string, number> = {};
    players.forEach((p) => {
      init[p.id] = 0;
    });
    const firstItem = drawNextItem();
    liveElapsedRef.current = 0;
    setEarnedByPlayer(init);
    setRoundDeltas([]);
    setRoundNum(1);
    setPausedElapsedSec(0);
    setPotentialPointsUi(3);
    setCanUseHintUi(false);
    setHintCountdownUi(8);
    setHintRevealed(false);
    setCurrentItem(firstItem);
    setPhase('ZOOMING');
  };

  const handlePauseAndReveal = () => {
    if (phase !== 'ZOOMING') return;
    stopAnimation();
    const frozenElapsed = liveElapsedRef.current;
    setPausedElapsedSec(frozenElapsed);
    setPotentialPointsUi(getTierPoints(frozenElapsed));
    soundManager.play('reveal');
    triggerHaptic(30);
    setPhase('PICK_WINNER');
  };

  const awardAndAdvance = (winnerId: string | null) => {
    if (phase !== 'PICK_WINNER' || advancingRef.current) return;
    advancingRef.current = true;
    stopAnimation();

    const points = winnerId ? getTierPoints(pausedElapsedSec) : 0;
    const nextEarned = { ...earnedByPlayer };
    if (winnerId) {
      GameFX.play('successChime');
      nextEarned[winnerId] = (nextEarned[winnerId] ?? 0) + points;
      const winnerName = players.find((p) => p.id === winnerId)?.name ?? '';
      setRoundScoreToast({
        key: Date.now(),
        text: `✨ +${formatNumber(points)} نقط لـ ${winnerName}!`,
      });
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setRoundScoreToast(null), 1000);
    } else {
      soundManager.play('click');
    }
    setEarnedByPlayer(nextEarned);

    if (roundNum < totalRounds) {
      const nextItem = drawNextItem(currentItem.id);
      liveElapsedRef.current = 0;
      setRoundNum((r) => r + 1);
      setPausedElapsedSec(0);
      setPotentialPointsUi(3);
      setCanUseHintUi(false);
      setHintCountdownUi(8);
      setHintRevealed(false);
      setCurrentItem(nextItem);
      setPhase('ZOOMING');
      return;
    }

    const deltas: RoundDelta[] = players.map((p) => ({
      playerId: p.id,
      delta: nextEarned[p.id] ?? 0,
    }));
    setRoundDeltas(deltas);
    onApplyDeltas(deltas);
    GameFX.play('victoryFanfare');
    setPhase('LEADERBOARD');
  };

  const resetToSetup = () => {
    stopAnimation();
    advancingRef.current = false;
    liveElapsedRef.current = 0;
    setRoundNum(1);
    setPausedElapsedSec(0);
    setPotentialPointsUi(3);
    setCanUseHintUi(false);
    setHintCountdownUi(8);
    setHintRevealed(false);
    setEarnedByPlayer({});
    setRoundDeltas([]);
    setPhase('READY');
  };

  const isEarlyBonus = potentialPointsUi === 3;

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <TopBar
        title={phase === 'LEADERBOARD' ? 'النتيجة' : 'زووم 🔍'}
        exitVariant={isRoundInProgress ? 'exit' : 'back'}
        exitLabel={isRoundInProgress ? 'خروج' : 'رجوع'}
        onExit={() => {
          if (isRoundInProgress) setShowExitConfirm(true);
          else onExitToHub();
        }}
      />

      <main className="flex-1 w-full max-w-xl mx-auto qada-safe-x qada-safe-bottom pt-2 flex flex-col">
        {/* PHASE 1: READY */}
        {phase === 'READY' && (
          <div className="flex-1 flex flex-col items-center justify-center py-3 text-center gap-4 animate-screen-in">
            <div className="w-full max-w-md rounded-3xl qada-card p-5">
              <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-[#FFFBEB] dark:bg-amber-950/50 border-2 border-[#FDE68A] dark:border-amber-700 flex items-center justify-center text-[#D97706] dark:text-[#FBBF24]">
                <ZoomIn className="w-9 h-9" />
              </div>

              <h2 className="text-2xl font-black text-[#1E293B] dark:text-white mb-2">
                خمّن الصورة من قريب!
              </h2>
              <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed tabular-nums">
                {formatNumber(ZOOM_ITEMS.length)} صورة ورسمة بتبدأ مقربة أوي على تفصيلة صغيرة وبتتفك
                تدريجياً في {ZOOM_DURATION_SEC} ثانية: ×3 نقاط (أول 6ث) · ×2 نقاط (6-12ث) · ×1 نقطة
                (آخر 6ث)!
              </p>
            </div>

            <div className="w-full max-w-md rounded-3xl qada-card p-4 text-right flex flex-col gap-3.5">
              <div>
                <div className="qada-text-caption font-black text-[#64748B] dark:text-[#94A3B8] mb-2">
                  اختار الفئة:
                </div>
                <div className="flex flex-wrap gap-2">
                  {ZOOM_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        soundManager.play('click');
                        setSelectedCategory(cat);
                      }}
                      className={`min-h-[var(--qada-touch)] px-4 rounded-xl qada-text-caption font-black border transition-transform active:scale-95 whitespace-nowrap ${
                        selectedCategory === cat
                          ? 'bg-[#0D9488] text-white border-[#0F766E] shadow-[0_2px_0_#115E59]'
                          : 'bg-[#FFF9F0] dark:bg-[#0F172A] border-[#E7DEC8] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="qada-text-caption font-black text-[#64748B] dark:text-[#94A3B8] mb-2">
                  عدد الجولات:
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {([3, 5, 7, 10] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        soundManager.play('click');
                        setTotalRounds(cnt);
                      }}
                      className={`min-h-[var(--qada-touch)] rounded-xl qada-text-caption font-black border transition-transform active:scale-95 tabular-nums ${
                        totalRounds === cnt
                          ? 'bg-[#F59E0B] text-[#1E293B] border-[#D97706] shadow-[0_2px_0_#B45309]'
                          : 'bg-[#FFF9F0] dark:bg-[#0F172A] border-[#E7DEC8] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {formatNumber(cnt)} جولات
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={startMatch}
              className="w-full max-w-[270px] min-h-[56px] rounded-2xl bakasa-btn-green text-white text-xl font-black flex items-center justify-center gap-2 transition-transform active:scale-95"
            >
              <Sparkles className="w-5 h-5" />
              <span>ابدأ الزووم!</span>
            </button>
          </div>
        )}

        {/* PHASE 2 & 3: ZOOMING & PICK WINNER */}
        {(phase === 'ZOOMING' || phase === 'PICK_WINNER') && (
          <div className="flex-1 flex flex-col items-center justify-between gap-3 py-1">
            {/* Unboxed Metadata Bar */}
            <div className="w-full max-w-md flex items-center justify-between qada-text-caption sm:text-base font-black text-[#475569] dark:text-[#CBD5E1] px-1">
              <span className="tabular-nums">
                جولة {formatNumber(roundNum)} / {formatNumber(totalRounds)} · {currentItem.category}
              </span>
              <span
                className={`flex items-center gap-1 tabular-nums ${
                  isEarlyBonus
                    ? 'text-[#059669] dark:text-emerald-400'
                    : 'text-[#D97706] dark:text-amber-400'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span ref={timerLabelRef}>
                  {phase === 'ZOOMING'
                    ? `${ZOOM_DURATION_SEC.toFixed(1)} ث · +${formatNumber(potentialPointsUi)} نقط`
                    : `تخمين بـ +${formatNumber(potentialPointsUi)} نقط`}
                </span>
              </span>
            </div>

            {/* Non-blocking Round Score Feedback Pill */}
            {roundScoreToast && (
              <div
                key={roundScoreToast.key}
                className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4"
              >
                <div className="animate-skrew-banner rounded-2xl bg-emerald-600 border-2 border-emerald-200 px-4 py-1.5 text-sm font-black text-white shadow-lg">
                  {roundScoreToast.text}
                </div>
              </div>
            )}

            {/* Smooth Zoom Viewport Card */}
            <div className="w-full max-w-md rounded-[var(--qada-radius-xl)] qada-card p-3 sm:p-4 flex flex-col items-center">
              <div
                className={`relative aspect-square rounded-[var(--qada-radius-lg)] overflow-hidden border-2 border-[#E7DEC8] dark:border-[#334155] bg-[var(--qada-navy-900)] select-none ${
                  phase === 'PICK_WINNER' ? 'animate-qada-reveal-pop' : ''
                }`}
                style={{ width: 'min(88vw, 46dvh, 420px)' }}
              >
                <div
                  key={`${roundNum}-${currentItem.id}`}
                  ref={zoomLayerRef}
                  className="w-full h-full will-change-transform"
                  style={{
                    transformOrigin: '50% 50%',
                    transform:
                      phase === 'PICK_WINNER'
                        ? 'scale(1) translate3d(0%, 0%, 0)'
                        : undefined,
                    transition:
                      phase === 'PICK_WINNER'
                        ? 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)'
                        : 'none',
                  }}
                >
                  {currentItem.image && imageFailedId !== currentItem.id ? (
                    <img
                      src={currentItem.image}
                      alt=""
                      draggable={false}
                      onError={() => setImageFailedId(currentItem.id)}
                      className="w-full h-full object-cover select-none"
                    />
                  ) : (
                    <ZoomIllustration item={currentItem} className="w-full h-full" />
                  )}
                </div>

                {/* Expanding Answer Reveal Burst Ring on Reveal */}
                {phase === 'PICK_WINNER' && (
                  <>
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 animate-qada-reveal-flash" />
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                      {REVEAL_CONFETTI.map((piece, i) => (
                        <span
                          key={i}
                          className="animate-qada-confetti-lite absolute top-0 h-2.5 w-1.5 rounded-sm"
                          style={
                            {
                              left: piece.left,
                              backgroundColor: piece.color,
                              animationDelay: piece.delay,
                              '--confetti-dx': piece.dx,
                              '--confetti-rot': piece.rot,
                            } as React.CSSProperties
                          }
                        />
                      ))}
                    </div>
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="w-40 h-40 rounded-full border-[5px] border-[var(--qada-gold)]/90 animate-answer-burst" />
                    </div>
                  </>
                )}

                {/* Optical Lens Radial Vignette + Reticle Corners (shown while zooming) */}
                {phase === 'ZOOMING' && (
                  <>
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'radial-gradient(circle at center, transparent 58%, rgba(15, 23, 42, 0.28) 100%)',
                      }}
                    />
                    <div className="pointer-events-none absolute inset-3">
                      <div className="absolute top-0 left-0 w-5 h-5 border-t-[3px] border-l-[3px] border-amber-400/85 rounded-tl-lg" />
                      <div className="absolute top-0 right-0 w-5 h-5 border-t-[3px] border-r-[3px] border-amber-400/85 rounded-tr-lg" />
                      <div className="absolute bottom-0 left-0 w-5 h-5 border-b-[3px] border-l-[3px] border-amber-400/85 rounded-bl-lg" />
                      <div className="absolute bottom-0 right-0 w-5 h-5 border-b-[3px] border-r-[3px] border-amber-400/85 rounded-br-lg" />
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full border border-white/45" />
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-amber-300/80" />
                    </div>
                  </>
                )}

                {/* Live Zoom Magnification Corner Readout */}
                <div
                  ref={zoomPctRef}
                  role="status"
                  className="absolute top-3 start-3 rounded-xl bg-[var(--qada-navy-950)]/85 border border-white/15 text-[var(--qada-gold-soft)] px-3 py-1.5 qada-text-caption font-black backdrop-blur-sm shadow"
                >
                  {phase === 'PICK_WINNER' ? '✨ الصورة كاملة' : '🔍 قريبة أوي… تفاصيل بس'}
                </div>
              </div>

              {/* GPU-scaled Progress Strip */}
              <div
                role="progressbar"
                aria-label="تقدم فك الزووم"
                className="w-full h-3 rounded-full bg-[#EAE0D0] dark:bg-[#0F172A] overflow-hidden mt-3"
              >
                <div
                  ref={progressBarRef}
                  className="w-full h-full rounded-full origin-right will-change-transform"
                  style={{
                    backgroundColor: '#10B981',
                    transform: phase === 'PICK_WINNER' ? 'scaleX(0)' : 'scaleX(1)',
                  }}
                />
              </div>

              {phase === 'ZOOMING' && (
                <div className="w-full mt-2.5 flex flex-col gap-2">
                  {/* 3-Stage Progressive Zoom Clue Steps */}
                  <div className="grid grid-cols-3 gap-1.5 qada-text-caption font-black text-center tabular-nums">
                    <div
                      className={`py-1 px-1.5 rounded-lg border transition-colors ${
                        potentialPointsUi === 3
                          ? 'bg-emerald-500 text-white border-emerald-600'
                          : 'bg-[#FFF9F0] dark:bg-[#0F172A] text-[#64748B] dark:text-[#94A3B8] border-[#E7DEC8] dark:border-[#334155]'
                      }`}
                    >
                      تفاصيل · +3
                    </div>
                    <div
                      className={`py-1 px-1.5 rounded-lg border transition-colors ${
                        potentialPointsUi === 2
                          ? 'bg-amber-400 text-slate-950 border-amber-500'
                          : 'bg-[#FFF9F0] dark:bg-[#0F172A] text-[#64748B] dark:text-[#94A3B8] border-[#E7DEC8] dark:border-[#334155]'
                      }`}
                    >
                      ملامح · +2
                    </div>
                    <div
                      className={`py-1 px-1.5 rounded-lg border transition-colors ${
                        potentialPointsUi === 1
                          ? 'bg-rose-500 text-white border-rose-600'
                          : 'bg-[#FFF9F0] dark:bg-[#0F172A] text-[#64748B] dark:text-[#94A3B8] border-[#E7DEC8] dark:border-[#334155]'
                      }`}
                    >
                      كاملة · +1
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 qada-text-caption font-black">
                    <div className="flex items-center gap-2">
                      <span className="text-[#1E293B] dark:text-white tabular-nums">
                        +{formatNumber(potentialPointsUi)}{' '}
                        {potentialPointsUi === 1 ? 'نقطة' : 'نقاط'}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        ·
                      </span>
                      <span className="text-[#64748B] dark:text-[#94A3B8]">
                        {potentialPointsUi === 3
                          ? 'أول 6 ثواني!'
                          : potentialPointsUi === 2
                            ? 'المتوسط (6–12ث)'
                            : 'الفرصة الأخيرة!'}
                      </span>
                    </div>

                    {canUseHintUi ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.play('click');
                          setHintRevealed(true);
                        }}
                        disabled={hintRevealed}
                        className={`min-h-[var(--qada-touch)] px-3.5 rounded-xl qada-text-caption font-black flex items-center gap-1 transition-transform whitespace-nowrap shrink-0 ${
                          hintRevealed
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                            : 'qada-btn-amber text-[#1E293B] active:scale-95'
                        }`}
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        <span>{hintRevealed ? 'تم عرض التلميح' : 'تلميح 💡'}</span>
                      </button>
                    ) : (
                      <span className="qada-text-caption font-bold text-[#94A3B8] tabular-nums">
                        تلميح خلال {formatNumber(hintCountdownUi)}ث
                      </span>
                    )}
                  </div>

                  {hintRevealed && (
                    <div className="w-full rounded-xl bg-[#FFFBEB] dark:bg-amber-950/60 border border-[#FDE68A] dark:border-amber-700/70 px-3 py-2.5 qada-text-caption font-black text-[#92400E] dark:text-amber-200 text-center animate-screen-in">
                      💡 الفئة: {currentItem.category} — {currentItem.hint}
                    </div>
                  )}
                </div>
              )}
            </div>

            {phase === 'ZOOMING' ? (
              <button
                type="button"
                onClick={handlePauseAndReveal}
                className="w-full max-w-md min-h-[62px] rounded-2xl qada-btn-coral text-white text-xl font-black flex items-center justify-center gap-2.5 transition-transform active:scale-[0.97]"
              >
                <Pause className="w-6 h-6 fill-current" />
                <span>عِرفتها! (وقف الزووم) ✋</span>
              </button>
            ) : (
              <div className="w-full max-w-md rounded-3xl qada-card p-4 text-center flex flex-col gap-3 animate-score-pop">
                <div>
                  <div className="qada-text-caption font-black text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center gap-1 mb-0.5">
                    <Eye className="w-3.5 h-3.5" />
                    <span>الصورة الكاملة:</span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-[#1E293B] dark:text-white">
                    {currentItem.name}
                  </h3>
                </div>

                <div className="qada-text-caption font-black text-[#64748B] dark:text-[#94A3B8]">
                  مين جاوب صح؟ (ياخد +{formatNumber(potentialPointsUi)} نقط)
                </div>

                <div className="grid grid-cols-2 gap-2 max-h-[210px] overflow-y-auto">
                  {players.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => awardAndAdvance(p.id)}
                      title={p.name}
                      className="min-h-[var(--qada-touch-lg)] rounded-2xl bg-[#FFF9F0] dark:bg-[#0F172A] border-2 border-[#E7DEC8] dark:border-[#334155] hover:border-[#10B981] px-2.5 py-1.5 flex items-center gap-2 text-right transition-transform active:scale-95"
                    >
                      <PlayerAvatar avatarId={p.avatarId} name={p.name} size="sm" />
                      <span className="qada-text-caption sm:text-base font-black text-[#1E293B] dark:text-white truncate flex-1">
                        {p.name}
                      </span>
                      <Check className="w-4 h-4 text-[#10B981] shrink-0" />
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => awardAndAdvance(null)}
                  className="w-full min-h-[var(--qada-touch)] rounded-2xl qada-glass-pill qada-text-caption sm:text-base font-black text-[#64748B] dark:text-[#CBD5E1] active:scale-[0.98] transition-transform"
                >
                  محدش جاوب صح (0 نقط — اللي بعده)
                </button>
              </div>
            )}
          </div>
        )}

        {/* PHASE 4: LEADERBOARD */}
        {phase === 'LEADERBOARD' && (
          <LeaderboardScreen
            players={players}
            deltas={roundDeltas}
            summaryHeadline="أبطال تحدي الزووم 🔍"
            isTournamentMode={Boolean(onTournamentFinish)}
            onNewRound={resetToSetup}
            onFinishGame={() => {
              if (onTournamentFinish) onTournamentFinish(roundDeltas);
              else onExitToHub();
            }}
          />
        )}
      </main>

      <ConfirmModal
        open={showExitConfirm}
        title="متأكد إنك عايز تخرج من اللعبة؟"
        message="التحدي لسه شغال، لو خرجت دلوقتي نقاط الجولة دي مش هتتحسب."
        confirmLabel="نعم، اخرج"
        cancelLabel="كمل لعب"
        onConfirm={() => {
          stopAnimation();
          setShowExitConfirm(false);
          onExitToHub();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
};
