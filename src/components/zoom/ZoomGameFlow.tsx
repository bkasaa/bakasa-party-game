import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, Eye, Lightbulb, Pause, Sparkles, ZoomIn } from 'lucide-react';
import {
  ZOOM_CATEGORIES,
  ZOOM_ITEMS,
  ZoomCategoryId,
  ZoomItem,
} from '../../data/zoomData';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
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

export const ZoomGameFlow: React.FC<ZoomGameFlowProps> = ({
  players,
  onApplyDeltas,
  onExitToHub,
  onTournamentFinish,
}) => {
  const guard = useTapGuard(320);

  const [phase, setPhase] = useState<ZoomPhase>('READY');
  const [selectedCategory, setSelectedCategory] = useState<'الكل' | ZoomCategoryId>('الكل');
  const [totalRounds, setTotalRounds] = useState<3 | 5 | 7 | 10>(5);

  const [roundNum, setRoundNum] = useState<number>(1);
  const [currentItem, setCurrentItem] = useState<ZoomItem>(ZOOM_ITEMS[0]);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [hintRevealed, setHintRevealed] = useState<boolean>(false);
  const [earnedByPlayer, setEarnedByPlayer] = useState<Record<string, number>>({});
  const [roundDeltas, setRoundDeltas] = useState<RoundDelta[]>([]);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);

  const startTimeRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const lastSecBeepRef = useRef<number>(ZOOM_DURATION_SEC);

  const filteredItems = useMemo(
    () =>
      selectedCategory === 'الكل'
        ? ZOOM_ITEMS
        : ZOOM_ITEMS.filter((it) => it.category === selectedCategory),
    [selectedCategory]
  );

  const isRoundInProgress = phase === 'ZOOMING' || phase === 'PICK_WINNER';
  useNavigationGuard(isRoundInProgress, () => setShowExitConfirm(true));

  const drawNextItem = (): ZoomItem => {
    const bucket = `zoom:${selectedCategory}`;
    const chosenId = pickUnseenItem(
      bucket,
      filteredItems.map((it) => it.id)
    );
    return filteredItems.find((it) => it.id === chosenId) ?? filteredItems[0];
  };

  const stopAnimation = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => {
    if (phase !== 'ZOOMING') {
      stopAnimation();
      return;
    }

    startTimeRef.current = performance.now();
    lastSecBeepRef.current = ZOOM_DURATION_SEC;

    const step = (now: number) => {
      const elapsed = Math.min(ZOOM_DURATION_SEC, (now - startTimeRef.current) / 1000);
      setElapsedSec(elapsed);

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
        soundManager.play('reveal');
        triggerHaptic(35);
        setPhase('PICK_WINNER');
        return;
      }

      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
    return stopAnimation;
  }, [phase, roundNum]);

  const startMatch = guard(() => {
    soundManager.unlock();
    soundManager.play('next');
    const init: Record<string, number> = {};
    players.forEach((p) => {
      init[p.id] = 0;
    });
    setEarnedByPlayer(init);
    setRoundDeltas([]);
    setRoundNum(1);
    setElapsedSec(0);
    setHintRevealed(false);
    setCurrentItem(drawNextItem());
    setPhase('ZOOMING');
  });

  const handlePauseAndReveal = guard(() => {
    if (phase !== 'ZOOMING') return;
    stopAnimation();
    soundManager.play('reveal');
    triggerHaptic(30);
    setPhase('PICK_WINNER');
  });

  const getTierPoints = (elapsed: number) =>
    elapsed <= TIER_3X_END_SEC ? 3 : elapsed <= TIER_2X_END_SEC ? 2 : 1;

  const awardAndAdvance = (winnerId: string | null) => {
    const points = winnerId ? getTierPoints(elapsedSec) : 0;
    const nextEarned = { ...earnedByPlayer };
    if (winnerId) {
      GameFX.play('successChime');
      nextEarned[winnerId] = (nextEarned[winnerId] ?? 0) + points;
    } else {
      soundManager.play('click');
    }
    setEarnedByPlayer(nextEarned);

    if (roundNum < totalRounds) {
      setRoundNum((r) => r + 1);
      setElapsedSec(0);
      setHintRevealed(false);
      setCurrentItem(drawNextItem());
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

  // Compute live zoom scale (5.0 -> 1.0) and smooth slight pan toward center
  const progress = Math.max(0, Math.min(1, elapsedSec / ZOOM_DURATION_SEC));
  // Smooth exponential zoom curve from 5.0x (500%) to 1.0x over 18 seconds
  const zoomScale =
    phase === 'PICK_WINNER' ? 1 : Number((5.0 * Math.pow(1 / 5.0, progress)).toFixed(3));
  const panStrength = phase === 'PICK_WINNER' ? 0 : 1 - progress;
  const driftX = Math.sin(progress * Math.PI * 2.2) * 3.5 * panStrength;
  const driftY = Math.cos(progress * Math.PI * 1.8) * 3.5 * panStrength;
  const targetX = 50 + (currentItem.focalX - 50) * panStrength + driftX;
  const targetY = 50 + (currentItem.focalY - 50) * panStrength + driftY;
  const translateX = 50 - targetX;
  const translateY = 50 - targetY;

  const remainingSec = Math.max(0, ZOOM_DURATION_SEC - elapsedSec);
  const potentialPoints = getTierPoints(elapsedSec);
  const isEarlyBonus = potentialPoints === 3;
  const canUseHint = elapsedSec >= 8;

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar
        title={phase === 'LEADERBOARD' ? 'النتيجة' : 'زووم 🔍'}
        exitVariant={isRoundInProgress ? 'exit' : 'back'}
        exitLabel={isRoundInProgress ? 'خروج' : 'رجوع'}
        onExit={() => {
          if (isRoundInProgress) setShowExitConfirm(true);
          else onExitToHub();
        }}
      />

      <main className="flex-1 w-full max-w-xl mx-auto px-4 pb-8 pt-2 flex flex-col">
        {/* PHASE 1: READY */}
        {phase === 'READY' && (
          <div className="flex-1 flex flex-col items-center justify-center py-3 text-center gap-4">
            <div className="w-full max-w-md rounded-3xl qada-card p-5">
              <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-[#FFFBEB] dark:bg-amber-950/50 border-2 border-[#FDE68A] dark:border-amber-700 flex items-center justify-center text-[#D97706] dark:text-[#FBBF24]">
                <ZoomIn className="w-9 h-9" />
              </div>

              <h2 className="text-2xl font-black text-[#1E293B] dark:text-white mb-2">
                تخمين من الزووم 500%!
              </h2>
              <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed tabular-nums">
                {formatNumber(ZOOM_ITEMS.length)} رسمة مخصصة بتبدأ مقربة 500% على جزء من الصورة وبتتفك
                تدريجياً في {ZOOM_DURATION_SEC} ثانية: ×3 نقاط (أول 6ث) · ×2 نقاط (6-12ث) · ×1 نقطة
                (آخر 6ث)!
              </p>
            </div>

            <div className="w-full max-w-md rounded-3xl qada-card p-4 text-right flex flex-col gap-3.5">
              <div>
                <div className="text-xs font-black text-[#64748B] dark:text-[#94A3B8] mb-2">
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
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-black border transition-all whitespace-nowrap ${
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
                <div className="text-xs font-black text-[#64748B] dark:text-[#94A3B8] mb-2">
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
                      className={`min-h-[40px] rounded-xl text-xs font-black border transition-all tabular-nums ${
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
              className="w-full max-w-[270px] min-h-[56px] rounded-2xl bakasa-btn-green text-white text-xl font-black flex items-center justify-center gap-2 transition-transform"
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
            <div className="w-full max-w-md flex items-center justify-between text-xs sm:text-sm font-black text-[#475569] dark:text-[#CBD5E1] px-1">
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
                {phase === 'ZOOMING'
                  ? `${remainingSec.toFixed(1)} ث · +${formatNumber(potentialPoints)} نقط`
                  : `تخمين بـ +${formatNumber(potentialPoints)} نقط`}
              </span>
            </div>

            {/* Smooth Zoom Viewport Card */}
            <div className="w-full max-w-md rounded-3xl qada-card p-3 sm:p-4 flex flex-col items-center">
              <div className="relative w-full aspect-square max-h-[340px] rounded-2xl overflow-hidden border-2 border-[#E7DEC8] dark:border-[#334155] bg-slate-100 dark:bg-slate-900 select-none">
                <div
                  className="w-full h-full will-change-transform"
                  style={{
                    transformOrigin: '50% 50%',
                    transform: `scale(${zoomScale}) translate(${translateX}%, ${translateY}%)`,
                    transition: phase === 'PICK_WINNER' ? 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
                  }}
                >
                  <ZoomIllustration item={currentItem} className="w-full h-full" />
                </div>

                {/* Magnifying Lens Reticle Corners (shown while zooming) */}
                {phase === 'ZOOMING' && (
                  <div className="pointer-events-none absolute inset-3">
                    <div className="absolute top-0 left-0 w-5 h-5 border-t-[3px] border-l-[3px] border-amber-400/80 rounded-tl-lg" />
                    <div className="absolute top-0 right-0 w-5 h-5 border-t-[3px] border-r-[3px] border-amber-400/80 rounded-tr-lg" />
                    <div className="absolute bottom-0 left-0 w-5 h-5 border-b-[3px] border-l-[3px] border-amber-400/80 rounded-bl-lg" />
                    <div className="absolute bottom-0 right-0 w-5 h-5 border-b-[3px] border-r-[3px] border-amber-400/80 rounded-br-lg" />
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full border border-white/40" />
                  </div>
                )}

                {/* Live Zoom Magnification Corner Readout */}
                <div
                  dir="ltr"
                  className="absolute top-3 left-3 rounded-xl bg-slate-950/80 border border-white/15 text-amber-300 px-2.5 py-1 text-xs font-black tabular-nums backdrop-blur-sm shadow"
                >
                  🔍 {Math.round(zoomScale * 100)}%
                </div>
              </div>

              {/* Progress Strip */}
              <div className="w-full h-2.5 rounded-full bg-[#EAE0D0] dark:bg-[#0F172A] overflow-hidden mt-3">
                <div
                  className={`h-full rounded-full transition-all duration-75 ${
                    isEarlyBonus ? 'bg-[#10B981]' : remainingSec <= 3 ? 'bg-[#E11D48]' : 'bg-[#F59E0B]'
                  }`}
                  style={{ width: `${Math.max(0, 100 - progress * 100)}%` }}
                />
              </div>

              {phase === 'ZOOMING' && (
                <div className="w-full mt-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-black">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-lg tabular-nums ${
                          potentialPoints === 3
                            ? 'bg-emerald-500 text-white'
                            : potentialPoints === 2
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        ×{formatNumber(potentialPoints)} {potentialPoints === 1 ? 'نقطة' : 'نقاط'}
                      </span>
                      <span className="text-[#64748B] dark:text-[#94A3B8]">
                        {potentialPoints === 3
                          ? 'أول 6 ثواني!'
                          : potentialPoints === 2
                            ? 'المتوسط (6–12ث)'
                            : 'الفرصة الأخيرة!'}
                      </span>
                    </div>

                    {canUseHint ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.play('click');
                          setHintRevealed(true);
                        }}
                        disabled={hintRevealed}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-black flex items-center gap-1 transition-all ${
                          hintRevealed
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                            : 'qada-btn-amber text-[#1E293B] active:scale-95'
                        }`}
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        <span>{hintRevealed ? 'تم عرض التلميح' : 'تلميح 💡'}</span>
                      </button>
                    ) : (
                      <span className="text-[11px] font-bold text-[#94A3B8] tabular-nums">
                        تلميح خلال {formatNumber(Math.ceil(8 - elapsedSec))}ث
                      </span>
                    )}
                  </div>

                  {hintRevealed && (
                    <div className="w-full rounded-xl bg-[#FFFBEB] dark:bg-amber-950/60 border border-[#FDE68A] dark:border-amber-700/70 px-3 py-2 text-xs font-black text-[#92400E] dark:text-amber-200 text-center animate-screen-in">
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
                className="w-full max-w-md min-h-[62px] rounded-2xl qada-btn-coral text-white text-xl font-black flex items-center justify-center gap-2.5 transition-transform active:scale-[0.98]"
              >
                <Pause className="w-6 h-6 fill-current" />
                <span>عِرفتها! (وقف الزووم) ✋</span>
              </button>
            ) : (
              <div className="w-full max-w-md rounded-3xl qada-card p-4 text-center flex flex-col gap-3 animate-score-pop">
                <div>
                  <div className="text-xs font-black text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center gap-1 mb-0.5">
                    <Eye className="w-3.5 h-3.5" />
                    <span>الصورة الكاملة:</span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-[#1E293B] dark:text-white">
                    {currentItem.name}
                  </h3>
                </div>

                <div className="text-xs font-black text-[#64748B] dark:text-[#94A3B8]">
                  مين جاوب صح؟ (ياخد +{formatNumber(potentialPoints)} نقط)
                </div>

                <div className="grid grid-cols-2 gap-2 max-h-[210px] overflow-y-auto">
                  {players.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => awardAndAdvance(p.id)}
                      className="min-h-[48px] rounded-2xl bg-[#FFF9F0] dark:bg-[#0F172A] border-2 border-[#E7DEC8] dark:border-[#334155] hover:border-[#10B981] px-2.5 py-1.5 flex items-center gap-2 text-right transition-all active:scale-95"
                    >
                      <PlayerAvatar avatarId={p.avatarId} name={p.name} size="sm" />
                      <span className="text-xs sm:text-sm font-black text-[#1E293B] dark:text-white truncate flex-1">
                        {p.name}
                      </span>
                      <Check className="w-4 h-4 text-[#10B981] shrink-0" />
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => awardAndAdvance(null)}
                  className="w-full min-h-[44px] rounded-2xl qada-glass-pill text-xs sm:text-sm font-black text-[#64748B] dark:text-[#CBD5E1]"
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
            onNewRound={() => setPhase('READY')}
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
          setShowExitConfirm(false);
          onExitToHub();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
};
