import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Bomb, Check, Flame, Lock, RefreshCw, Skull } from 'lucide-react';
import {
  BANNER_COLOR_CLASSES,
  BOMB_PROMPTS,
  BOMB_QUESTION_CATEGORIES,
  CLASSIC_BOMB_CATEGORIES,
  CLASSIC_BOMB_TOPICS,
  WRONG_ANSWER_BOMB_CATEGORIES,
  WRONG_ANSWER_BOMB_PROMPTS,
} from '../../data/gameData';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import { BombPhase, Player, RoundDelta } from '../../types/game';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { recordBombExplosion } from '../../utils/sessionStats';
import { getCustomContent } from '../../utils/customContentStorage';
import { pickUnseenItem } from '../../utils/usedItemsMemory';
import { ActiveTurnBanner } from '../ActiveTurnBanner';
import { CategoryFilterBar } from '../CategoryFilterBar';
import { ConfirmModal } from '../ConfirmModal';
import { LeaderboardScreen } from '../LeaderboardScreen';
import { PlayerAvatar } from '../PlayerAvatar';
import { TopBar } from '../TopBar';

interface BombGameFlowProps {
  mode: 'questions' | 'classic';
  players: Player[];
  onApplyDeltas: (deltas: RoundDelta[]) => void;
  onExitToHub: () => void;
  onTournamentFinish?: (deltas: RoundDelta[]) => void;
}

function lerpColor(t: number): string {
  // Interpolate dark slate (#1e293b) -> crimson (#b91c1c) -> glowing red (#ef4444)
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped < 0.5) {
    const k = clamped * 2;
    const r = Math.round(30 + (185 - 30) * k);
    const g = Math.round(41 + (28 - 41) * k);
    const b = Math.round(59 + (28 - 59) * k);
    return `rgb(${r}, ${g}, ${b})`;
  }
  const k = (clamped - 0.5) * 2;
  const r = Math.round(185 + (239 - 185) * k);
  const g = Math.round(28 + (68 - 28) * k);
  const b = Math.round(28 + (68 - 28) * k);
  return `rgb(${r}, ${g}, ${b})`;
}

export const BombGameFlow: React.FC<BombGameFlowProps> = ({
  mode,
  players,
  onApplyDeltas,
  onExitToHub,
  onTournamentFinish,
}) => {
  const guard = useTapGuard(400);
  const [wrongAnswerMode, setWrongAnswerMode] = useState<boolean>(false);
  const [explodedReason, setExplodedReason] = useState<'timer' | 'right_answer'>('timer');
  const [suggestedLoserId, setSuggestedLoserId] = useState<string | null>(null);

  const isClassic = mode === 'classic' && !wrongAnswerMode;
  const gameTitle = wrongAnswerMode
    ? 'القنبلة — جاوب غلط'
    : isClassic
      ? 'القنبلة'
      : 'أسئلة القنبلة';

  const categoryBank = useMemo(() => {
    if (wrongAnswerMode) {
      return WRONG_ANSWER_BOMB_CATEGORIES;
    }
    const base = isClassic ? CLASSIC_BOMB_CATEGORIES : BOMB_QUESTION_CATEGORIES;
    const custom = getCustomContent();
    const customList = isClassic ? custom.words : custom.questions;
    if (customList.length === 0) return base;
    const customCat = {
      id: isClassic ? '__custom_bomb_words__' : '__custom_bomb_questions__',
      name: isClassic ? 'كلماتك الخاصة ✍️' : 'أسئلتك الخاصة ✍️',
      items: customList,
    };
    if (custom.mode === 'custom_only') return [customCat];
    return [customCat, ...base];
  }, [isClassic, wrongAnswerMode]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [phase, setPhase] = useState<BombPhase>('READY');
  const [currentPrompt, setCurrentPrompt] = useState<string>(() => {
    if (!isClassic) return '';
    const custom = getCustomContent();
    const initialPool =
      custom.mode === 'custom_only' && custom.words.length > 0
        ? custom.words
        : [...custom.words, ...CLASSIC_BOMB_TOPICS];
    return pickUnseenItem('bomb_classic:all', initialPool);
  });
  const [urgencyLevel, setUrgencyLevel] = useState<'idle' | 'medium' | 'urgent'>('idle');
  const [bombProgress, setBombProgress] = useState<number>(0);
  const [explodingFlash, setExplodingFlash] = useState<boolean>(false);
  const [currentHolderIdx, setCurrentHolderIdx] = useState<number>(0);
  const [roundDeltas, setRoundDeltas] = useState<RoundDelta[]>([]);
  const [loserName, setLoserName] = useState<string>('');
  const [passFlash, setPassFlash] = useState<boolean>(false);
  const [shaking, setShaking] = useState<boolean>(false);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);

  const startTimeRef = useRef<number>(0);
  const durationRef = useRef<number>(60000);
  const tickTimeoutRef = useRef<number | null>(null);
  const explodeTimeoutRef = useRef<number | null>(null);
  const blastDelayTimeoutRef = useRef<number | null>(null);
  const urgencyRafRef = useRef<number | null>(null);
  const shakeTimeoutRef = useRef<number | null>(null);
  const passFlashTimeoutRef = useRef<number | null>(null);
  const lastProgressStepRef = useRef<number>(-1);

  const isRoundInProgress = phase === 'ACTIVE';

  useNavigationGuard(isRoundInProgress, () => {
    setShowExitConfirm(true);
  });

  const clearBombTimers = useCallback(() => {
    if (tickTimeoutRef.current !== null) {
      window.clearTimeout(tickTimeoutRef.current);
      tickTimeoutRef.current = null;
    }
    if (explodeTimeoutRef.current !== null) {
      window.clearTimeout(explodeTimeoutRef.current);
      explodeTimeoutRef.current = null;
    }
    if (blastDelayTimeoutRef.current !== null) {
      window.clearTimeout(blastDelayTimeoutRef.current);
      blastDelayTimeoutRef.current = null;
    }
    if (shakeTimeoutRef.current !== null) {
      window.clearTimeout(shakeTimeoutRef.current);
      shakeTimeoutRef.current = null;
    }
    if (passFlashTimeoutRef.current !== null) {
      window.clearTimeout(passFlashTimeoutRef.current);
      passFlashTimeoutRef.current = null;
    }
    if (urgencyRafRef.current !== null) {
      window.cancelAnimationFrame(urgencyRafRef.current);
      urgencyRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearBombTimers();
  }, [clearBombTimers]);

  const activeCategories = useMemo(
    () =>
      selectedCategoryIds.length === 0
        ? categoryBank
        : categoryBank.filter((cat) => selectedCategoryIds.includes(cat.id)),
    [categoryBank, selectedCategoryIds]
  );

  const pooledItems = useMemo(
    () => Array.from(new Set(activeCategories.flatMap((cat) => cat.items))),
    [activeCategories]
  );

  const bucketKey = useMemo(
    () =>
      `${wrongAnswerMode ? 'bomb_wrong' : isClassic ? 'bomb_classic' : 'bomb_questions'}:${
        selectedCategoryIds.length === 0 ? 'all' : [...selectedCategoryIds].sort().join(',')
      }`,
    [isClassic, selectedCategoryIds, wrongAnswerMode]
  );

  const advancePrompt = useCallback(() => {
    const fallback = wrongAnswerMode
      ? WRONG_ANSWER_BOMB_PROMPTS
      : isClassic
        ? CLASSIC_BOMB_TOPICS
        : BOMB_PROMPTS;
    const source = pooledItems.length > 0 ? pooledItems : fallback;
    setCurrentPrompt(pickUnseenItem(bucketKey, source));
  }, [bucketKey, isClassic, pooledItems, wrongAnswerMode]);

  const handleCategoryFilterChange = useCallback(
    (nextIds: string[]) => {
      setSelectedCategoryIds(nextIds);
      if (isClassic) {
        const nextCats =
          nextIds.length === 0
            ? categoryBank
            : categoryBank.filter((cat) => nextIds.includes(cat.id));
        const nextPool = Array.from(new Set(nextCats.flatMap((cat) => cat.items)));
        const nextBucket = `bomb_classic:${
          nextIds.length === 0 ? 'all' : [...nextIds].sort().join(',')
        }`;
        const source = nextPool.length > 0 ? nextPool : CLASSIC_BOMB_TOPICS;
        setCurrentPrompt(pickUnseenItem(nextBucket, source));
      }
    },
    [categoryBank, isClassic]
  );

  const handleToggleWrongAnswerMode = (enableWrong: boolean) => {
    if (wrongAnswerMode === enableWrong) return;
    soundManager.play('click');
    setWrongAnswerMode(enableWrong);
    setSelectedCategoryIds([]);
    if (!enableWrong && mode === 'classic') {
      const custom = getCustomContent();
      const pool =
        custom.mode === 'custom_only' && custom.words.length > 0
          ? custom.words
          : [...custom.words, ...CLASSIC_BOMB_TOPICS];
      setCurrentPrompt(pickUnseenItem('bomb_classic:all', pool));
    }
  };

  const triggerBlastTransition = useCallback(
    (reason: 'timer' | 'right_answer', delayMs: number, holderId: string | null) => {
      clearBombTimers();
      soundManager.play('explosion');
      triggerHaptic(180);
      setBombProgress(1);
      setExplodedReason(reason);
      setSuggestedLoserId(holderId);
      setShaking(true);
      setExplodingFlash(true);
      shakeTimeoutRef.current = window.setTimeout(() => {
        shakeTimeoutRef.current = null;
        setShaking(false);
      }, 600);
      blastDelayTimeoutRef.current = window.setTimeout(() => {
        blastDelayTimeoutRef.current = null;
        setExplodingFlash(false);
        setPhase('EXPLODED');
      }, delayMs);
    },
    [clearBombTimers]
  );

  const startBombRound = guard(() => {
    soundManager.unlock();
    clearBombTimers();

    const hiddenSeconds = Math.floor(Math.random() * (180 - 30 + 1)) + 30;
    const hiddenMs = hiddenSeconds * 1000;
    durationRef.current = hiddenMs;
    startTimeRef.current = performance.now();
    lastProgressStepRef.current = 0;

    if (!isClassic) {
      advancePrompt();
    }

    setUrgencyLevel('idle');
    setBombProgress(0);
    setExplodingFlash(false);
    setExplodedReason('timer');
    setSuggestedLoserId(null);
    setCurrentHolderIdx(0);
    setRoundDeltas([]);
    setLoserName('');
    setPhase('ACTIVE');

    explodeTimeoutRef.current = window.setTimeout(() => {
      triggerBlastTransition('timer', 3000, null);
    }, hiddenMs);

    const scheduleNextTick = () => {
      const elapsed = performance.now() - startTimeRef.current;
      const progress = Math.min(1, elapsed / durationRef.current);
      if (progress >= 0.995) return;

      soundManager.play(progress > 0.78 ? 'tickUrgent' : 'tick', progress);

      const nextInterval = Math.max(140, 950 - Math.pow(progress, 1.4) * 810);
      tickTimeoutRef.current = window.setTimeout(scheduleNextTick, nextInterval);
    };

    tickTimeoutRef.current = window.setTimeout(scheduleNextTick, 450);

    const updateVisualUrgency = () => {
      const elapsed = performance.now() - startTimeRef.current;
      const progress = Math.min(1, elapsed / durationRef.current);
      if (progress >= 1) return;

      const step = Math.floor(progress * 25);
      if (step !== lastProgressStepRef.current) {
        lastProgressStepRef.current = step;
        setBombProgress(progress);
      }

      if (progress > 0.75) {
        setUrgencyLevel('urgent');
      } else if (progress > 0.45) {
        setUrgencyLevel('medium');
      } else {
        setUrgencyLevel('idle');
      }
      urgencyRafRef.current = window.requestAnimationFrame(updateVisualUrgency);
    };
    urgencyRafRef.current = window.requestAnimationFrame(updateVisualUrgency);
  });

  const handlePassedBomb = guard(() => {
    soundManager.play('next');
    advancePrompt();
    if (players.length > 0) {
      setCurrentHolderIdx((prev) => (prev + 1) % players.length);
    }
    setPassFlash(true);
    if (passFlashTimeoutRef.current !== null) {
      window.clearTimeout(passFlashTimeoutRef.current);
    }
    passFlashTimeoutRef.current = window.setTimeout(() => {
      passFlashTimeoutRef.current = null;
      setPassFlash(false);
    }, 180);
  });

  const handleWrongModeCaughtRight = guard(() => {
    if (phase !== 'ACTIVE' || !wrongAnswerMode) return;
    const currentHolder =
      players.length > 0 ? players[currentHolderIdx % players.length] : null;
    triggerBlastTransition('right_answer', 1400, currentHolder?.id ?? null);
  });

  const handleAdvanceClassicHolder = () => {
    if (players.length === 0) return;
    soundManager.play('click');
    setCurrentHolderIdx((prev) => (prev + 1) % players.length);
    setPassFlash(true);
    if (passFlashTimeoutRef.current !== null) {
      window.clearTimeout(passFlashTimeoutRef.current);
    }
    passFlashTimeoutRef.current = window.setTimeout(() => {
      passFlashTimeoutRef.current = null;
      setPassFlash(false);
    }, 150);
  };

  const handleSelectLoser = guard((loser: Player) => {
    soundManager.play('defeat');
    triggerHaptic(30);
    recordBombExplosion(loser.id);
    const deltas: RoundDelta[] = players.map((p) => ({
      playerId: p.id,
      delta: p.id === loser.id ? -100 : 0,
    }));
    setRoundDeltas(deltas);
    setLoserName(loser.name);
    onApplyDeltas(deltas);
    setPhase('LEADERBOARD');
  });

  const handleHeaderExit = () => {
    if (isRoundInProgress) {
      setShowExitConfirm(true);
    } else {
      clearBombTimers();
      onExitToHub();
    }
  };

  const handleNewRound = () => {
    if (isClassic) {
      advancePrompt();
      setUrgencyLevel('idle');
      setBombProgress(0);
      setPhase('READY');
    } else {
      startBombRound();
    }
  };

  const displayPrompt =
    currentPrompt ||
    (wrongAnswerMode
      ? WRONG_ANSWER_BOMB_PROMPTS[0]
      : isClassic
        ? CLASSIC_BOMB_TOPICS[0]
        : BOMB_PROMPTS[0]);

  const bombBodyColor = lerpColor(Math.pow(bombProgress, 1.15));
  const bombScale = 1 + bombProgress * 0.14;
  // Spark tip moves closer along the fuse curve as bombProgress approaches 1
  const sparkX = 172 - bombProgress * 44;
  const sparkY = 34 + Math.sin(bombProgress * Math.PI) * 14 + bombProgress * 16;

  return (
    <div
      className={`relative min-h-screen flex flex-col overflow-hidden ${
        shaking ? 'animate-screen-shake' : ''
      }`}
    >
      {phase === 'ACTIVE' && urgencyLevel === 'urgent' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 shadow-[inset_0_0_95px_34px_rgba(239,68,68,0.82)] animate-danger-vignette"
        />
      )}

      {/* Full-Screen Radial Blast Overlay */}
      {explodingFlash && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-rose-600/60"
        >
          <div className="w-[340px] h-[340px] rounded-full bg-gradient-to-br from-amber-300 via-orange-500 to-rose-600 animate-blast-expand shadow-[0_0_95px_45px_rgba(249,115,22,0.85)]" />
          <div className="absolute text-4xl sm:text-6xl font-black text-white text-center px-4 drop-shadow-[0_6px_14px_rgba(0,0,0,0.7)] animate-boom-text-3s">
            {explodedReason === 'right_answer' ? 'قال الإجابة الصح! 💥' : 'بوووم! 💥'}
          </div>
        </div>
      )}

      <TopBar
        title={phase === 'LEADERBOARD' ? 'النتيجة' : gameTitle}
        exitVariant={isRoundInProgress ? 'exit' : 'back'}
        exitLabel={isRoundInProgress ? 'خروج' : 'رجوع'}
        onExit={handleHeaderExit}
      />

      <main className="relative z-20 flex-1 w-full max-w-xl mx-auto px-4 pb-8 pt-2 flex flex-col">
        {/* PHASE 1: READY */}
        {phase === 'READY' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-3">
            {/* Mode Switcher Bar at top of setup */}
            <div className="w-full max-w-md mb-4 p-1.5 rounded-2xl bg-[#F5EBDC] dark:bg-[#0F172A] border-2 border-[#E7DEC8] dark:border-[#334155] grid grid-cols-2 gap-1.5 shadow-sm">
              <button
                type="button"
                onClick={() => handleToggleWrongAnswerMode(false)}
                className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all ${
                  !wrongAnswerMode
                    ? 'bg-white dark:bg-[#1E293B] text-[#1E293B] dark:text-white border-2 border-[#F59E0B] shadow-sm'
                    : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white'
                }`}
              >
                <Bomb className="w-4 h-4 text-[#EA7A18]" />
                <span>{mode === 'classic' ? 'الوضع الكلاسيكي' : 'أسئلة عادية'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleWrongAnswerMode(true)}
                className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all ${
                  wrongAnswerMode
                    ? 'bg-gradient-to-r from-[#E11D48] to-[#F59E0B] text-white shadow-[0_3px_0_#9F1239] border border-rose-300/60'
                    : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#E11D48] dark:hover:text-amber-300'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
                <span>جاوب غلط ⚠️</span>
              </button>
            </div>

            <div
              className={`w-28 h-28 sm:w-32 sm:h-32 mb-4 rounded-3xl border-4 border-white dark:border-[#334155] shadow-lg flex items-center justify-center ${
                wrongAnswerMode
                  ? 'bg-gradient-to-br from-[#E11D48] via-[#F97316] to-[#F59E0B]'
                  : 'bg-gradient-to-br from-[#FF6B4A] to-[#F59E0B]'
              }`}
            >
              {wrongAnswerMode ? (
                <AlertTriangle className="w-14 h-14 text-white animate-bomb-idle" />
              ) : isClassic ? (
                <Bomb className="w-16 h-16 text-white animate-bomb-idle" />
              ) : (
                <Flame className="w-16 h-16 text-white animate-bomb-idle" />
              )}
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-[#1E293B] dark:text-white mb-2">
              {gameTitle}
            </h2>

            {wrongAnswerMode ? (
              <div className="w-full max-w-md rounded-2xl bg-gradient-to-br from-[#FFF1F2] to-[#FFFBEB] dark:from-rose-950/75 dark:to-amber-950/60 border-2 border-[#FB7185] dark:border-rose-700 px-4 py-3.5 mb-5 text-center shadow-sm">
                <div className="text-xs sm:text-sm font-black text-[#BE123C] dark:text-amber-300 mb-1 flex items-center justify-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>قاعدة معكوسة — ممنوع الإجابة الصح!</span>
                </div>
                <p className="text-xs sm:text-sm font-bold text-[#475569] dark:text-rose-100 leading-relaxed">
                  أول ما السؤال يظهر، لازم تقول <span className="font-black text-[#BE123C] dark:text-amber-300">إجابة غلط تماماً</span> بسرعة وتباصي! لو قولت الإجابة الصح، اتهتهت، أو التايمر خلص — القنبلة بتفرقع فيك فوراً!
                </p>
              </div>
            ) : isClassic ? (
              <>
                <p className="text-sm sm:text-base font-bold text-[#64748B] dark:text-[#94A3B8] max-w-sm leading-relaxed mb-5">
                  الموضوع ده هيفضل ثابت طول الدور — مرّروا التليفون بسرعة وكل واحد يقول إجابة
                  تنفع في الموضوع قبل ما القنبلة تنفجر!
                </p>

                <div className="w-full max-w-md rounded-3xl qada-card p-6 mb-4">
                  <div className="text-xs font-extrabold text-[#EA7A18] dark:text-amber-400 mb-2">موضوع الجولة:</div>
                  <p className="text-2xl sm:text-3xl font-black text-[#1E293B] dark:text-white leading-snug">
                    {displayPrompt}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={guard(() => {
                    soundManager.play('click');
                    advancePrompt();
                  })}
                  className="mb-5 min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#1E293B] hover:bg-[#FFF5E8] dark:hover:bg-[#334155] border-2 border-[#E7DEC8] dark:border-[#334155] text-xs sm:text-sm font-black text-[#1E293B] dark:text-white flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className="w-4 h-4 text-[#FF6B4A]" />
                  <span>تغيير الموضوع</span>
                </button>
              </>
            ) : (
              <p className="text-base font-bold text-[#64748B] dark:text-[#94A3B8] max-w-sm leading-relaxed mb-5">
                هيظهر لك سؤال سريع — جاوب بصوت عالي واضغط{' '}
                <span className="text-[#059669] dark:text-emerald-400 font-black">&quot;جاوبت - اللي بعده!&quot;</span>{' '}
                عشان يتغير السؤال ويمرر الموبايل بسرعة! الوقت مخفي بين 30 ثانية و3 دقايق.
              </p>
            )}

            <div className="w-full max-w-md mb-6">
              <CategoryFilterBar
                categories={categoryBank.map((c) => ({
                  id: c.id,
                  name: c.name,
                  count: c.items.length,
                }))}
                selectedIds={selectedCategoryIds}
                onChange={handleCategoryFilterChange}
                totalAvailable={pooledItems.length}
                unitLabel={isClassic ? 'موضوع' : 'سؤال'}
                accentColor={isClassic && !wrongAnswerMode ? 'amber' : 'coral'}
              />
            </div>

            <button
              type="button"
              onClick={startBombRound}
              className={`w-full max-w-[270px] min-h-[58px] rounded-2xl text-white text-xl font-black tracking-wide transition-transform ${
                wrongAnswerMode
                  ? 'bg-gradient-to-r from-[#E11D48] to-[#F59E0B] shadow-[0_5px_0_#9F1239] active:translate-y-0.5'
                  : 'bakasa-btn-green'
              }`}
            >
              {wrongAnswerMode
                ? 'ابدأ تحدي جاوب غلط!'
                : isClassic
                  ? 'ابدأ'
                  : 'ابدأ القنبلة!'}
            </button>
          </div>
        )}

        {/* PHASE 2: ACTIVE GAMEPLAY WITH ANIMATED CHARACTER BOMB */}
        {phase === 'ACTIVE' && (
          <div className="flex-1 flex flex-col items-center justify-between py-2">
            {players.length > 0 && (
              <ActiveTurnBanner
                label="الموبايل دلوقتي مع:"
                player={players[currentHolderIdx % players.length]}
                badgeText={
                  players.length > 1
                    ? `اللي بعده: ${players[(currentHolderIdx + 1) % players.length]?.name}`
                    : undefined
                }
                accent={urgencyLevel === 'urgent' ? 'rose' : 'amber'}
              />
            )}
            <div className="flex-1 flex flex-col items-center justify-center w-full py-2">
              <div
                style={{
                  transform: `scale(${bombScale})${
                    bombProgress > 0.62
                      ? ` translate3d(${(Math.sin(bombProgress * 95) * 2.5).toFixed(1)}px, ${(
                          Math.cos(bombProgress * 120) * 1.8
                        ).toFixed(1)}px, 0)`
                      : ''
                  }`,
                  transition: 'transform 0.16s ease-out',
                }}
                className="relative mb-2"
              >
                {/* Escalating tension radial glow + urgent danger ring */}
                <div
                  aria-hidden="true"
                  style={{
                    opacity: Number((0.14 + bombProgress * 0.68).toFixed(2)),
                    background:
                      urgencyLevel === 'urgent'
                        ? 'radial-gradient(circle, rgba(239,68,68,0.58) 0%, rgba(249,115,22,0.18) 55%, rgba(0,0,0,0) 75%)'
                        : 'radial-gradient(circle, rgba(245,158,11,0.45) 0%, rgba(245,158,11,0.08) 55%, rgba(0,0,0,0) 75%)',
                  }}
                  className="pointer-events-none absolute -inset-6 rounded-full"
                />
                {bombProgress > 0.45 && (
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-2 rounded-full border-4 ${
                      urgencyLevel === 'urgent' ? 'border-rose-500/80' : 'border-amber-400/65'
                    } animate-bomb-tension`}
                  />
                )}
                <div
                  className={`relative w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center ${
                    urgencyLevel === 'urgent'
                      ? 'animate-bomb-urgent'
                      : urgencyLevel === 'medium'
                        ? 'animate-bomb-medium'
                        : 'animate-bomb-idle'
                  }`}
                >
                  <svg
                    viewBox="0 0 200 200"
                    className="w-full h-full drop-shadow-[0_14px_22px_rgba(30,41,59,0.28)]"
                    aria-hidden="true"
                  >
                    {/* Fuse Cap */}
                    <rect x="82" y="42" width="32" height="18" rx="5" fill="#475569" />
                    <path
                      d="M126 52 Q148 22 172 34"
                      stroke="#78350F"
                      strokeWidth="7"
                      strokeLinecap="round"
                      fill="none"
                      opacity="0.35"
                    />
                    {/* Active Burning Fuse */}
                    <path
                      d={`M102 46 Q128 38 ${sparkX} ${sparkY}`}
                      stroke="#D97706"
                      strokeWidth="6.5"
                      strokeLinecap="round"
                      fill="none"
                    />
                    {/* Glowing Spark Tip */}
                    <circle
                      cx={sparkX}
                      cy={sparkY}
                      r={urgencyLevel === 'urgent' ? 14 : 10}
                      fill={urgencyLevel === 'urgent' ? '#EF4444' : '#FBBF24'}
                      opacity="0.9"
                    />
                    <circle cx={sparkX} cy={sparkY} r="5.5" fill="#FFFFFF" />

                    {/* Bomb Sphere shifting color with progress */}
                    <circle
                      cx="96"
                      cy="118"
                      r="64"
                      fill={bombBodyColor}
                      stroke={urgencyLevel === 'urgent' ? '#FCA5A5' : '#334155'}
                      strokeWidth={urgencyLevel === 'urgent' ? '4' : '3'}
                    />
                    {/* Specular Highlight */}
                    <ellipse
                      cx="70"
                      cy="90"
                      rx="18"
                      ry="10"
                      transform="rotate(-28 70 90)"
                      fill="#FFFFFF"
                      opacity="0.18"
                    />

                    {/* Sweat drops appearing as bomb heats up */}
                    {bombProgress > 0.32 && (
                      <g className="animate-sweat-drop">
                        <path
                          d="M48 92 C44 99, 44 104, 48 106 C52 104, 52 99, 48 92 Z"
                          fill="#38BDF8"
                        />
                      </g>
                    )}
                    {bombProgress > 0.62 && (
                      <g className="animate-sweat-drop" style={{ animationDelay: '0.35s' }}>
                        <path
                          d="M144 96 C140 103, 140 108, 144 110 C148 108, 148 103, 144 96 Z"
                          fill="#38BDF8"
                        />
                      </g>
                    )}

                    {/* Character Face (calm/nervous -> angry/panicking) */}
                    {/* Eyes */}
                    <ellipse cx="77" cy="112" rx="8.5" ry={bombProgress > 0.72 ? '10' : '8.5'} fill="#FFFFFF" />
                    <ellipse cx="115" cy="112" rx="8.5" ry={bombProgress > 0.72 ? '10' : '8.5'} fill="#FFFFFF" />
                    <circle cx="78" cy="113" r={bombProgress > 0.72 ? '3.5' : '4.5'} fill="#0F172A" />
                    <circle cx="114" cy="113" r={bombProgress > 0.72 ? '3.5' : '4.5'} fill="#0F172A" />

                    {/* Eyebrows shifting from worried to furious V-shape */}
                    {bombProgress > 0.48 ? (
                      <>
                        <line x1="65" y1="96" x2="86" y2="103" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
                        <line x1="127" y1="96" x2="106" y2="103" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
                      </>
                    ) : (
                      <>
                        <line x1="66" y1="100" x2="85" y2="97" stroke="#CBD5E1" strokeWidth="3.5" strokeLinecap="round" />
                        <line x1="126" y1="100" x2="107" y2="97" stroke="#CBD5E1" strokeWidth="3.5" strokeLinecap="round" />
                      </>
                    )}

                    {/* Mouth: nervous wavy -> open panicked grimace */}
                    {bombProgress > 0.72 ? (
                      <path
                        d="M78 139 L85 133 L92 140 L100 133 L107 140 L114 134"
                        stroke="#FDE047"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                      />
                    ) : bombProgress > 0.38 ? (
                      <path
                        d="M80 137 Q88 131 96 137 Q104 143 112 137"
                        stroke="#FFFFFF"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        fill="none"
                      />
                    ) : (
                      <line
                        x1="82"
                        y1="137"
                        x2="110"
                        y2="137"
                        stroke="#E2E8F0"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                      />
                    )}
                  </svg>
                </div>
              </div>

              {/* Wrong-Answer Mode Rule Warning Banner */}
              {wrongAnswerMode && (
                <div
                  className={`w-full max-w-md mb-2.5 rounded-2xl bg-gradient-to-r from-[#E11D48] to-[#F59E0B] text-white px-3.5 py-2 text-center shadow-md border border-amber-200/70 ${
                    urgencyLevel === 'urgent' ? 'animate-timer-urgent' : ''
                  }`}
                >
                  <div className="text-xs sm:text-sm font-black flex items-center justify-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>⚠️ ممنوع الإجابة الصح! قول أي إجابة غلط بسرعة وباصي!</span>
                  </div>
                </div>
              )}

              {/* Prompt / Locked Topic Card */}
              <div
                className={`w-full max-w-md rounded-3xl border-2 border-b-[6px] p-5 sm:p-6 text-center shadow-lg transition-colors duration-150 ${
                  passFlash
                    ? 'bg-[#ECFDF5] dark:bg-emerald-950/80 border-[#10B981] border-b-[#059669]'
                    : wrongAnswerMode
                      ? 'bg-white dark:bg-[#1E293B] border-[#F43F5E] border-b-[#BE123C]'
                      : isClassic
                        ? 'bg-white dark:bg-[#1E293B] border-[#F59E0B] border-b-[#D97706]'
                        : 'bg-white dark:bg-[#1E293B] border-[#E7DEC8] dark:border-[#334155] border-b-[#D5C7B2] dark:border-b-[#0B1120]'
                }`}
              >
                <div className="text-xs font-extrabold text-[#D94E30] dark:text-[#FB7185] mb-2 flex items-center justify-center gap-1.5">
                  {wrongAnswerMode ? (
                    <>
                      <AlertTriangle className="w-4 h-4 text-[#E11D48]" />
                      <span className="text-[#BE123C] dark:text-amber-300">
                        اعكس مخك — قول حاجة غلط فوراً!
                      </span>
                    </>
                  ) : isClassic ? (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>الموضوع الثابت — مرّر التليفون بسرعة!</span>
                    </>
                  ) : (
                    <>
                      <Flame className="w-4 h-4" />
                      <span>جاوب بسرعة وباصي الموبايل</span>
                    </>
                  )}
                </div>
                <p
                  key={displayPrompt}
                  className="text-2xl sm:text-3xl font-black text-[#1E293B] dark:text-white leading-snug animate-card-enter"
                >
                  {displayPrompt}
                </p>
              </div>

              {!isClassic && (
                <button
                  type="button"
                  onClick={guard(() => {
                    soundManager.play('click');
                    advancePrompt();
                  })}
                  className="mt-2.5 min-h-[40px] px-4 rounded-xl bg-white dark:bg-[#1E293B] hover:bg-[#FFF5E8] dark:hover:bg-[#334155] border-2 border-[#E7DEC8] dark:border-[#334155] text-xs font-black text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-white flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#FF6B4A]" />
                  <span>تغيير السؤال</span>
                </button>
              )}
            </div>

            {wrongAnswerMode ? (
              <div className="w-full max-w-md pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handlePassedBomb}
                  className="w-full min-h-[64px] rounded-2xl bakasa-btn-green text-white text-lg sm:text-xl font-black flex items-center justify-center gap-2 transition-transform active:scale-95"
                >
                  <Check className="w-6 h-6 shrink-0" />
                  <span>إجابة غلط (مرّر)</span>
                </button>
                <button
                  type="button"
                  onClick={handleWrongModeCaughtRight}
                  className="w-full min-h-[64px] rounded-2xl bakasa-btn-red text-white text-lg sm:text-xl font-black flex items-center justify-center gap-2 transition-transform active:scale-95"
                >
                  <Skull className="w-5 h-5 shrink-0" />
                  <span>قال صح / فرقعت! 💥</span>
                </button>
              </div>
            ) : !isClassic ? (
              <div className="w-full max-w-md pt-3">
                <button
                  type="button"
                  onClick={handlePassedBomb}
                  className="w-full min-h-[68px] rounded-2xl bakasa-btn-green text-white text-2xl font-black tracking-wide transition-transform"
                >
                  جاوبت - اللي بعده!
                </button>
              </div>
            ) : (
              <div className="w-full max-w-md pt-3 flex flex-col gap-2 text-center">
                <button
                  type="button"
                  onClick={handleAdvanceClassicHolder}
                  className="w-full min-h-[58px] rounded-2xl bakasa-btn-green text-white text-xl font-black tracking-wide transition-transform"
                >
                  قلت إجابة — باصي للي بعده!
                </button>
                <div className="text-xs font-extrabold text-[#B45309] dark:text-amber-300">
                  كل لاعب يقول إجابة ويدي الموبايل للي جنبه فوراً!
                </div>
              </div>
            )}
          </div>
        )}

        {/* PHASE 3: EXPLODED - SELECT HOLDER */}
        {phase === 'EXPLODED' && (
          <div className="flex-1 flex flex-col items-center py-4">
            <div className="w-full max-w-md rounded-3xl bg-[#FFF1F2] dark:bg-rose-950/75 border-2 border-[#F43F5E] border-b-[6px] border-b-[#BE123C] p-5 text-center shadow-lg mb-5 animate-splash-pop">
              <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-[#FFE4E6] dark:bg-rose-900/70 border-2 border-[#FDA4AF] dark:border-rose-700 flex items-center justify-center text-[#E11D48] dark:text-rose-200">
                <Skull className="w-9 h-9" />
              </div>
              <h2 className="text-3xl font-black text-[#BE123C] dark:text-rose-200 mb-1">
                {explodedReason === 'right_answer' ? 'اتقفش بالإجابة الصح! 💥' : 'بوووم! انفجرت!'}
              </h2>
              <p className="text-sm sm:text-base font-bold text-[#475569] dark:text-rose-100 tabular-nums">
                {explodedReason === 'right_answer'
                  ? 'أكد على اللاعب اللي قال الإجابة الصح أو اتأخر (يتخصم منه 100 نقطة):'
                  : 'التليفون كان في إيد مين لما انفجرت؟ (يتخصم منه 100 نقطة)'}
              </p>
            </div>

            <div className="w-full max-w-md flex flex-col gap-3.5">
              {players.map((player) => {
                const style = BANNER_COLOR_CLASSES[player.color];
                const isSuggested = suggestedLoserId === player.id;
                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => handleSelectLoser(player)}
                    className={`w-full min-h-[64px] rounded-2xl ${style.bg} ${style.shadow} border ${style.border} px-4 py-2 flex items-center justify-between gap-3 text-right transition-transform active:scale-95 hover:brightness-105 ${
                      isSuggested ? 'ring-4 ring-amber-300 dark:ring-amber-400' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerAvatar avatarId={player.avatarId} name={player.name} size="md" />
                      <div className="min-w-0">
                        <span className="text-lg font-black text-white truncate block">
                          {player.name}
                        </span>
                        {isSuggested && (
                          <span className="text-[11px] font-black text-amber-100">
                            كان ماسك الموبايل دلوقتي 👆
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-xl bg-white/95 px-3 py-1 text-xs font-black text-[#BE123C] tabular-nums shadow-sm">
                      -100 نقطة
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* PHASE 4: LEADERBOARD */}
        {phase === 'LEADERBOARD' && (
          <LeaderboardScreen
            players={players}
            deltas={roundDeltas}
            summaryHeadline={`القنبلة انفجرت في ${loserName} (-100 نقطة)`}
            isTournamentMode={Boolean(onTournamentFinish)}
            onNewRound={handleNewRound}
            onFinishGame={() => {
              clearBombTimers();
              if (onTournamentFinish) {
                onTournamentFinish(roundDeltas);
              } else {
                onExitToHub();
              }
            }}
          />
        )}
      </main>

      <ConfirmModal
        open={showExitConfirm}
        title="هل أنت متأكد من الخروج؟"
        message="القنبلة لسه شغالة، لو خرجت دلوقتي الدور الحالي هيتلغي."
        onConfirm={() => {
          clearBombTimers();
          setShowExitConfirm(false);
          onExitToHub();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
};
