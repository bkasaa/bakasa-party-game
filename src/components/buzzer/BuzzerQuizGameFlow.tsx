import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Eye,
  EyeOff,
  LogOut,
  RefreshCw,
  Sparkles,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import { BUZZER_QUESTIONS, BuzzerQuestion } from '../../data/buzzerQuizData';
import { BANNER_COLOR_CLASSES } from '../../data/gameData';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import { Player, RoundDelta } from '../../types/game';
import { formatNumber } from '../../utils/formatNumber';
import { GameFX } from '../../utils/gameFX';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { pickUnseenItem } from '../../utils/usedItemsMemory';
import { ConfirmModal } from '../ConfirmModal';
import { LeaderboardScreen } from '../LeaderboardScreen';
import { TopBar } from '../TopBar';

interface BuzzerQuizGameFlowProps {
  players: Player[];
  onApplyDeltas: (deltas: RoundDelta[]) => void;
  onExitToHub: () => void;
  onTournamentFinish?: (deltas: RoundDelta[]) => void;
}

type BuzzerPhase = 'READY' | 'ACTIVE_QUESTION' | 'QUESTION_OVER' | 'LEADERBOARD';

const INITIAL_QUESTION_SEC = 15;
const REOPEN_QUESTION_SEC = 5;

export const BuzzerQuizGameFlow: React.FC<BuzzerQuizGameFlowProps> = ({
  players,
  onApplyDeltas,
  onExitToHub,
  onTournamentFinish,
}) => {
  const guard = useTapGuard(300);

  const [phase, setPhase] = useState<BuzzerPhase>('READY');
  const [questionCount, setQuestionCount] = useState<5 | 8 | 12>(8);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    players.slice(0, 8).map((p) => p.id)
  );

  // Keep selectedIds synced with players list while in READY
  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => players.some((p) => p.id === id));
      if (valid.length >= 2) return valid.slice(0, 8);
      return players.slice(0, 8).map((p) => p.id);
    });
  }, [players]);

  const activePlayers = useMemo(() => {
    const picked = players.filter((p) => selectedIds.includes(p.id)).slice(0, 8);
    return picked.length >= 2 ? picked : players.slice(0, 8);
  }, [players, selectedIds]);

  const [questionIdx, setQuestionIdx] = useState<number>(1);
  const [currentQuestion, setCurrentQuestion] = useState<BuzzerQuestion>(BUZZER_QUESTIONS[0]);
  const [timeLeft, setTimeLeft] = useState<number>(INITIAL_QUESTION_SEC);
  const [lockedPlayerId, setLockedPlayerId] = useState<string | null>(null);
  const [wrongPlayerIds, setWrongPlayerIds] = useState<string[]>([]);
  const [showAnswerPeek, setShowAnswerPeek] = useState<boolean>(false);
  const [questionStatusNote, setQuestionStatusNote] = useState<string | null>(null);
  const [earnedByPlayer, setEarnedByPlayer] = useState<Record<string, number>>({});
  const [roundDeltas, setRoundDeltas] = useState<RoundDelta[]>([]);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);

  // Synchronous ref prevents simultaneous multi-touch buzzers from both winning
  const buzzerLockRef = useRef<string | null>(null);
  const wrongIdsRef = useRef<string[]>([]);

  // Remaining milliseconds in the current 1s tick, so pausing (exit dialog,
  // a locked-in answer) resumes mid-second instead of granting a fresh second.
  const tickRemainingMsRef = useRef<number>(1000);
  const tickSecondRef = useRef<number | null>(null);
  const resetTick = () => {
    tickSecondRef.current = null;
    tickRemainingMsRef.current = 1000;
  };

  const isRoundInProgress = phase === 'ACTIVE_QUESTION' || phase === 'QUESTION_OVER';
  useNavigationGuard(isRoundInProgress, () => setShowExitConfirm(true));

  const drawNextQuestion = (): BuzzerQuestion => {
    const chosenId = pickUnseenItem(
      'buzzer_quiz:all',
      BUZZER_QUESTIONS.map((q) => q.id)
    );
    return BUZZER_QUESTIONS.find((q) => q.id === chosenId) ?? BUZZER_QUESTIONS[0];
  };

  // Countdown runs only while nobody is locked in answering and the exit
  // dialog is closed. Pausing preserves the fraction of the current second:
  // cleanup banks the elapsed time, and resuming schedules only what is left,
  // so there is never a second timer or a time jump in either direction.
  useEffect(() => {
    if (phase !== 'ACTIVE_QUESTION' || lockedPlayerId !== null || showExitConfirm) return;

    if (timeLeft <= 0) {
      soundManager.play('explosion');
      triggerHaptic([45, 35, 60]);
      setQuestionStatusNote('خلص الوقت! محدش لحق الإجابة ⏱️');
      setShowAnswerPeek(true);
      setPhase('QUESTION_OVER');
      return;
    }

    if (tickSecondRef.current !== timeLeft) {
      tickSecondRef.current = timeLeft;
      tickRemainingMsRef.current = 1000;
    }

    const startedAt = Date.now();
    const t = window.setTimeout(() => {
      tickSecondRef.current = null;
      tickRemainingMsRef.current = 1000;
      const next = timeLeft - 1;
      setTimeLeft(next);
      if (next > 0 && next <= 3) {
        soundManager.play('tickUrgent');
      }
    }, tickRemainingMsRef.current);

    return () => {
      window.clearTimeout(t);
      tickRemainingMsRef.current = Math.max(
        0,
        tickRemainingMsRef.current - (Date.now() - startedAt)
      );
    };
  }, [phase, lockedPlayerId, timeLeft, showExitConfirm]);

  const toggleSeatPlayer = (id: string) => {
    soundManager.play('click');
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 2) return prev;
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 8) return prev;
      return [...prev, id];
    });
  };

  const startMatch = guard(() => {
    soundManager.unlock();
    soundManager.play('next');
    const init: Record<string, number> = {};
    players.forEach((p) => {
      init[p.id] = 0;
    });
    setEarnedByPlayer(init);
    setRoundDeltas([]);
    setQuestionIdx(1);
    buzzerLockRef.current = null;
    wrongIdsRef.current = [];
    setLockedPlayerId(null);
    setWrongPlayerIds([]);
    setShowAnswerPeek(false);
    setQuestionStatusNote(null);
    setCurrentQuestion(drawNextQuestion());
    resetTick();
    setTimeLeft(INITIAL_QUESTION_SEC);
    setPhase('ACTIVE_QUESTION');
  });

  const handleBuzz = (playerId: string, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (phase !== 'ACTIVE_QUESTION' || showExitConfirm) return;
    if (buzzerLockRef.current !== null) return;
    if (wrongIdsRef.current.includes(playerId)) return;

    // Immediate synchronous lock
    buzzerLockRef.current = playerId;
    setLockedPlayerId(playerId);
    setShowAnswerPeek(false);
    setQuestionStatusNote(null);
    soundManager.unlock();
    GameFX.play('buzzerLock');
  };

  const handleJudgeCorrect = guard(() => {
    if (!lockedPlayerId) return;
    GameFX.play('successChime');
    const winner = activePlayers.find((p) => p.id === lockedPlayerId);
    setEarnedByPlayer((prev) => ({
      ...prev,
      [lockedPlayerId]: (prev[lockedPlayerId] ?? 0) + 2,
    }));
    setQuestionStatusNote(`برافو يا \u2068${winner?.name ?? ''}\u2069! (\u2066+2\u2069 نقط)`);
    setShowAnswerPeek(true);
    buzzerLockRef.current = null;
    setLockedPlayerId(null);
    setPhase('QUESTION_OVER');
  });

  const handleJudgeWrong = guard(() => {
    if (!lockedPlayerId) return;
    GameFX.play('failBuzz');
    const wrongId = lockedPlayerId;
    const nextWrong = [...wrongIdsRef.current, wrongId];
    wrongIdsRef.current = nextWrong;
    setWrongPlayerIds(nextWrong);

    setEarnedByPlayer((prev) => ({
      ...prev,
      [wrongId]: (prev[wrongId] ?? 0) - 1,
    }));

    buzzerLockRef.current = null;
    setLockedPlayerId(null);
    setShowAnswerPeek(false);

    const remainingCount = activePlayers.filter((p) => !nextWrong.includes(p.id)).length;
    if (remainingCount === 0) {
      setQuestionStatusNote('كل اللاعبين حاولوا! الإجابة الصحيحة أهي 👇');
      setShowAnswerPeek(true);
      setPhase('QUESTION_OVER');
      return;
    }

    setQuestionStatusNote('غلط (\u2066-1\u2069)! السؤال مفتوح للباقي لمدة 5 ثواني ⚡');
    resetTick();
    setTimeLeft(REOPEN_QUESTION_SEC);
  });

  const handleSkipQuestion = guard(() => {
    if (phase !== 'ACTIVE_QUESTION') return;
    soundManager.play('whoosh');
    triggerHaptic(15);
    buzzerLockRef.current = null;
    wrongIdsRef.current = [];
    setLockedPlayerId(null);
    setWrongPlayerIds([]);
    setShowAnswerPeek(false);
    setQuestionStatusNote(null);
    let nextQ = drawNextQuestion();
    if (nextQ.id === currentQuestion.id && BUZZER_QUESTIONS.length > 1) {
      nextQ = drawNextQuestion();
    }
    setCurrentQuestion(nextQ);
    resetTick();
    setTimeLeft(INITIAL_QUESTION_SEC);
  });

  const handleNextQuestionOrFinish = guard(() => {
    if (questionIdx < questionCount) {
      soundManager.play('next');
      setQuestionIdx((idx) => idx + 1);
      buzzerLockRef.current = null;
      wrongIdsRef.current = [];
      setLockedPlayerId(null);
      setWrongPlayerIds([]);
      setShowAnswerPeek(false);
      setQuestionStatusNote(null);
      setCurrentQuestion(drawNextQuestion());
      resetTick();
      setTimeLeft(INITIAL_QUESTION_SEC);
      setPhase('ACTIVE_QUESTION');
      return;
    }

    const deltas: RoundDelta[] = players.map((p) => ({
      playerId: p.id,
      delta: earnedByPlayer[p.id] ?? 0,
    }));
    setRoundDeltas(deltas);
    onApplyDeltas(deltas);
    soundManager.play('victory');
    triggerHaptic([35, 35, 70]);
    setPhase('LEADERBOARD');
  });

  // Perimeter distribution for 2..8 players around the phone screen
  const perimeterSeats = useMemo(() => {
    const count = activePlayers.length;
    let topCount = 1;
    let leftCount = 0;
    let rightCount = 0;

    if (count === 2) {
      topCount = 1;
    } else if (count === 3) {
      topCount = 1;
    } else if (count === 4) {
      topCount = 2;
    } else if (count === 5) {
      topCount = 2;
      rightCount = 1;
    } else if (count === 6) {
      topCount = 2;
      rightCount = 1;
      leftCount = 1;
    } else if (count === 7) {
      topCount = 3;
      rightCount = 1;
      leftCount = 1;
    } else {
      topCount = 3;
      rightCount = 1;
      leftCount = 1;
    }

    const top = activePlayers.slice(0, topCount);
    const right = activePlayers.slice(topCount, topCount + rightCount);
    const left = activePlayers.slice(topCount + rightCount, topCount + rightCount + leftCount);
    const bottom = activePlayers.slice(topCount + rightCount + leftCount);

    return { top, right, left, bottom };
  }, [activePlayers]);

  const lockedPlayer = activePlayers.find((p) => p.id === lockedPlayerId) ?? null;

  const renderBuzzerButton = (
    player: Player,
    orientation: 'top' | 'bottom' | 'left' | 'right'
  ) => {
    const style = BANNER_COLOR_CLASSES[player.color];
    const isLockedWinner = lockedPlayerId === player.id;
    const isWrongOut = wrongPlayerIds.includes(player.id);
    const isOtherLocked = lockedPlayerId !== null && !isLockedWinner;
    const score = earnedByPlayer[player.id] ?? 0;

    const isSide = orientation === 'left' || orientation === 'right';
    const disabled = phase !== 'ACTIVE_QUESTION' || isWrongOut || isOtherLocked;

    return (
      <button
        key={player.id}
        type="button"
        disabled={disabled}
        data-no-tactile="true"
        aria-label={`بازر ${player.name}`}
        title={player.name}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => handleBuzz(player.id, e)}
        style={
          {
            touchAction: 'none',
            // Controlled color: the player's color toned toward navy so eight
            // buzzers read as one system, not eight competing banners.
            background: `linear-gradient(160deg, color-mix(in srgb, ${style.hex} 82%, var(--qada-navy-900)) 0%, color-mix(in srgb, ${style.hex} 62%, var(--qada-navy-950)) 100%)`,
            boxShadow: `0 5px 0 color-mix(in srgb, ${style.hex} 45%, var(--qada-navy-950)), inset 0 1px 0 rgba(255,255,255,0.28)`,
          } as React.CSSProperties
        }
        className={`qada-buzzer relative select-none overflow-visible rounded-[var(--qada-radius-lg)] border-2 border-white/25 text-white font-black flex items-center justify-center ${
          isSide
            ? 'w-[var(--qada-buzzer-min)] sm:w-20 flex-1 min-h-[120px] px-1 py-2'
            : 'w-full min-h-[76px] sm:min-h-[88px] px-2 py-1.5'
        } ${
          isLockedWinner
            ? 'ring-4 ring-[var(--qada-gold)] scale-[1.01] brightness-110 z-10'
            : isWrongOut
              ? 'opacity-30 grayscale'
              : isOtherLocked
                ? 'opacity-45'
                : phase === 'ACTIVE_QUESTION'
                  ? ''
                  : 'opacity-75'
        }`}
      >
        <div
          className={`flex flex-col items-center justify-center gap-0.5 leading-tight ${
            isSide ? '' : 'w-full min-w-0'
          } ${
            orientation === 'top'
              ? 'rotate-180'
              : orientation === 'right'
                ? '-rotate-90 whitespace-nowrap'
                : orientation === 'left'
                  ? 'rotate-90 whitespace-nowrap'
                  : ''
          }`}
        >
          <span
            dir="auto"
            className={`truncate text-center qada-text-caption sm:text-base font-black ${
              isSide ? 'max-w-[90px]' : 'w-full max-w-full'
            }`}
          >
            {player.name}
          </span>
          {/* On side seats the status pill replaces the score line, so the
              rotated column never outgrows the narrow side button. */}
          {!(isSide && (isLockedWinner || isWrongOut)) && (
            <span className="whitespace-nowrap qada-text-caption font-extrabold opacity-90">
              <span dir="ltr" className="tabular-nums">
                {score >= 0 ? `+${formatNumber(score)}` : formatNumber(score)}
              </span>{' '}
              نقطة
            </span>
          )}
          {/* Fixed-height status slot on top/bottom seats: the «داس الأول!»
              pill always has room, so it is never clipped at the screen
              edge and the button never jumps in height when it appears. */}
          <span
            className={`flex w-full items-center justify-center ${isSide ? '' : 'h-[24px]'}`}
          >
            {isLockedWinner && (
              <span className="max-w-full truncate whitespace-nowrap rounded-full bg-black/35 px-2.5 py-0.5 qada-text-caption font-black leading-tight text-[var(--qada-gold-soft)]">
                داس الأول! ⚡
              </span>
            )}
            {isWrongOut && (
              <span className="max-w-full truncate whitespace-nowrap rounded-full bg-black/35 px-2.5 py-0.5 qada-text-caption font-black leading-tight">
                محظور
              </span>
            )}
          </span>
        </div>
      </button>
    );
  };

  if (isRoundInProgress) {
    return (
      <div
        dir="rtl"
        onContextMenu={(e) => e.preventDefault()}
        className="qada-safe-frame h-[100dvh] w-full overflow-hidden flex flex-col justify-between gap-1.5 sm:gap-2 select-none"
        style={{ touchAction: 'none' }}
      >
        {/* Minimal Safe Top Strip */}
        <div className="flex items-center justify-between gap-2 px-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="min-h-[var(--qada-touch)] px-3 rounded-xl qada-glass-pill qada-text-caption font-black text-[#E11D48] dark:text-rose-300 flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>خروج</span>
          </button>

          <div className="qada-text-caption sm:text-base font-black text-[#475569] dark:text-[#CBD5E1] tabular-nums truncate">
            سؤال{' '}
            <span dir="ltr" className="tabular-nums">
              {formatNumber(questionIdx)} / {formatNumber(questionCount)}
            </span>{' '}
            · {currentQuestion.category}
          </div>

          <div
            className={`min-h-[var(--qada-touch)] px-3 rounded-xl bg-white/85 dark:bg-[#0F172A]/85 border border-[#E7DEC8] dark:border-[#334155] qada-text-caption font-black tabular-nums flex items-center gap-1 shrink-0 ${
              timeLeft <= 3 && lockedPlayerId === null
                ? 'text-[#E11D48] animate-timer-urgent'
                : 'text-[#059669] dark:text-emerald-400'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{formatNumber(timeLeft)} ث</span>
          </div>
        </div>

        {/* TOP EDGE BUZZERS (Rotated 180deg for opposite table players) */}
        <div
          className="grid gap-1.5 sm:gap-2 shrink-0"
          style={{
            gridTemplateColumns: `repeat(${perimeterSeats.top.length}, minmax(0, 1fr))`,
          }}
        >
          {perimeterSeats.top.map((p) => renderBuzzerButton(p, 'top'))}
        </div>

        {/* MIDDLE ROW: Optional Left/Right Buzzers + Strictly Upright Center Question Card */}
        <div className="flex-1 min-h-0 flex items-stretch gap-1.5 sm:gap-2">
          {perimeterSeats.right.length > 0 && (
            <div className="flex flex-col gap-1.5 shrink-0">
              {perimeterSeats.right.map((p) => renderBuzzerButton(p, 'right'))}
            </div>
          )}

          {/* Center Question Card: a rotated copy of the question/status
              for the upside-down top side, plus the upright copy with the
              judging controls for the bottom side. */}
          <div
            key={`${questionIdx}-${currentQuestion.id}`}
            dir="rtl"
            className="flex-1 min-w-0 min-h-0 rounded-3xl qada-card p-2.5 sm:p-4 flex flex-col gap-2 sm:gap-2.5 overflow-hidden animate-card-enter"
          >
            {/* Top-side copy, rotated 180deg so opposite players can read
                the question, category, timer and status. Decorative
                duplicate for assistive tech, hence aria-hidden. */}
            <div
              aria-hidden="true"
              className="w-full shrink-0 rotate-180 rounded-2xl border border-dashed border-[#E7DEC8] dark:border-[#334155] bg-white/50 dark:bg-[#0F172A]/50 px-3 py-2 [@media(max-height:560px)]:py-1 flex flex-col items-center gap-1 text-center"
            >
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 qada-text-caption font-black text-[#64748B] dark:text-[#94A3B8] tabular-nums [@media(max-height:560px)]:hidden">
                <span>{currentQuestion.category}</span>
                <span aria-hidden="true">·</span>
                <span>
                  سؤال{' '}
                  <span dir="ltr">
                    {formatNumber(questionIdx)} / {formatNumber(questionCount)}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    timeLeft <= 3 && lockedPlayerId === null
                      ? 'text-[#E11D48]'
                      : 'text-[#059669] dark:text-emerald-400'
                  }
                >
                  {formatNumber(timeLeft)} ث
                </span>
              </div>
              <p className="w-full break-words text-lg sm:text-2xl [@media(max-height:560px)]:text-base font-black leading-snug text-[#1E293B] dark:text-white">
                {currentQuestion.question}
              </p>
              {questionStatusNote && (
                <div className="qada-text-caption sm:text-base font-black leading-snug text-[#D97706] dark:text-[#FBBF24]">
                  {questionStatusNote}
                </div>
              )}
              {phase === 'ACTIVE_QUESTION' && lockedPlayer && (
                <div className="max-w-full truncate qada-text-caption sm:text-base font-black text-[#1E293B] dark:text-white">
                  <bdi>{lockedPlayer.name}</bdi> لحق الزرار الأول!
                </div>
              )}
              {phase === 'QUESTION_OVER' && (
                <div className="qada-text-caption sm:text-base font-black leading-snug text-[#047857] dark:text-emerald-300">
                  الإجابة الصحيحة: {currentQuestion.answer}
                </div>
              )}
            </div>

            {/* Upright copy + controls for the bottom side. Scrolls on its
                own if a long question plus controls outgrow the card, so
                nothing ever overlaps the buzzers. */}
            <div className="flex-1 min-h-0 w-full overflow-y-auto">
              <div className="flex min-h-full w-full flex-col items-center justify-center gap-2.5 sm:gap-3 text-center">
                {questionStatusNote && (
                  <div className="qada-text-caption sm:text-base font-black text-[#D97706] dark:text-[#FBBF24] leading-snug">
                    {questionStatusNote}
                  </div>
                )}

                <h2 className="text-xl sm:text-3xl md:text-4xl font-black text-[#1E293B] dark:text-white leading-snug break-words w-full">
                  {currentQuestion.question}
                </h2>

                {/* Locked Player Judging Controls */}
                {phase === 'ACTIVE_QUESTION' && lockedPlayer && (
                  <div className="w-full max-w-sm flex flex-col gap-2 pt-0.5 animate-hit-flash">
                    <div
                      style={{ borderColor: BANNER_COLOR_CLASSES[lockedPlayer.color].hex }}
                      className="mx-auto inline-flex max-w-full items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border-2 bg-white/80 dark:bg-[#0F172A]/80 qada-text-caption sm:text-base font-black text-[#1E293B] dark:text-white shadow-sm"
                    >
                      <Zap className="w-4 h-4 text-[#F59E0B] fill-current shrink-0" />
                      <span className="min-w-0 truncate">
                        <bdi>{lockedPlayer.name}</bdi> لحق الزرار الأول!
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        soundManager.play('click');
                        setShowAnswerPeek((v) => !v);
                      }}
                      className="mx-auto max-w-full min-h-[var(--qada-touch)] px-3.5 rounded-xl qada-glass-pill qada-text-caption font-black text-[#475569] dark:text-[#CBD5E1] flex items-center gap-1.5 active:scale-95 transition-transform"
                    >
                      {showAnswerPeek ? <EyeOff className="w-4 h-4 shrink-0" /> : <Eye className="w-4 h-4 shrink-0" />}
                      <span className="min-w-0 break-words leading-snug">
                        {showAnswerPeek ? currentQuestion.answer : 'اعرض الإجابة للتحقق'}
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleJudgeCorrect}
                        className="min-h-[var(--qada-touch-lg)] px-2 rounded-2xl bakasa-btn-green text-white qada-text-caption sm:text-base font-black flex items-center justify-center gap-1 active:scale-95 transition-transform"
                      >
                        <Check className="w-4 h-4 shrink-0" />
                        <span>صح <span dir="ltr">(+2)</span></span>
                      </button>
                      <button
                        type="button"
                        onClick={handleJudgeWrong}
                        className="min-h-[var(--qada-touch-lg)] px-2 rounded-2xl bakasa-btn-red text-white qada-text-caption sm:text-base font-black flex items-center justify-center gap-1 active:scale-95 transition-transform"
                      >
                        <XCircle className="w-4 h-4 shrink-0" />
                        <span>غلط <span dir="ltr">(-1)</span></span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Open Waiting Indicator + Instant Question Skip */}
                {phase === 'ACTIVE_QUESTION' && !lockedPlayer && (
                  <div className="flex flex-col items-center gap-2">
                    <div className="qada-text-caption sm:text-base font-bold text-[#64748B] dark:text-[#94A3B8]">
                      أسرع واحد يدوس على لونه يجاوب فوراً!
                    </div>
                    <button
                      type="button"
                      onClick={handleSkipQuestion}
                      className="min-h-[var(--qada-touch)] px-4 rounded-xl qada-glass-pill qada-text-caption sm:text-base font-black text-[#475569] dark:text-[#E2E8F0] active:scale-95 flex items-center justify-center gap-1.5 transition-transform"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
                      <span>تغيير السؤال 🔄</span>
                    </button>
                  </div>
                )}

                {/* Question Over (Answer Reveal + Advance) */}
                {phase === 'QUESTION_OVER' && (
                  <div className="relative w-full max-w-sm flex flex-col gap-2.5 pt-0.5 animate-score-pop">
                    {questionStatusNote?.includes('+2') && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-2 rounded-3xl border-4 border-emerald-400/75 animate-answer-burst"
                      />
                    )}
                    <div className="rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#6EE7B7] dark:border-emerald-700 px-3 py-2">
                      <div className="qada-text-caption font-black text-[#047857] dark:text-emerald-300">
                        الإجابة الصحيحة:
                      </div>
                      <div className="text-base sm:text-lg font-black text-[#065F46] dark:text-white leading-snug">
                        {currentQuestion.answer}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleNextQuestionOrFinish}
                      className="w-full min-h-[var(--qada-touch-lg)] rounded-2xl bakasa-btn-green text-white text-base sm:text-lg font-black active:scale-[0.98] transition-transform"
                    >
                      {questionIdx < questionCount ? 'السؤال اللي بعده' : 'عرض النتيجة النهائية'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {perimeterSeats.left.length > 0 && (
            <div className="flex flex-col gap-1.5 shrink-0">
              {perimeterSeats.left.map((p) => renderBuzzerButton(p, 'left'))}
            </div>
          )}
        </div>

        {/* BOTTOM EDGE BUZZERS */}
        <div
          className="grid gap-1.5 sm:gap-2 shrink-0"
          style={{
            gridTemplateColumns: `repeat(${perimeterSeats.bottom.length}, minmax(0, 1fr))`,
          }}
        >
          {perimeterSeats.bottom.map((p) => renderBuzzerButton(p, 'bottom'))}
        </div>

        <ConfirmModal
          open={showExitConfirm}
          title="متأكد إنك عايز تخرج من اللعبة؟"
          message="التحدي لسه شغال، لو خرجت دلوقتي نقاط الجولة مش هتتحسب."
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
  }

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <TopBar
        title={phase === 'LEADERBOARD' ? 'النتيجة' : 'تحدي الأسئلة ⚡'}
        exitVariant="back"
        exitLabel="رجوع"
        onExit={onExitToHub}
      />

      <main className="flex-1 w-full max-w-xl mx-auto qada-safe-x qada-safe-bottom pt-2 flex flex-col">
        {phase === 'READY' && (
          <div className="flex-1 flex flex-col items-center justify-center py-3 text-center gap-4">
            <div className="w-full max-w-md rounded-3xl qada-card p-5">
              <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-[#FFF1F2] dark:bg-rose-950/60 border-2 border-[#FECDD3] dark:border-rose-700 flex items-center justify-center text-[#E11D48] dark:text-rose-400">
                <Zap className="w-9 h-9 fill-current" />
              </div>

              <h2 className="text-2xl font-black text-[#1E293B] dark:text-white mb-2">
                أسرع إيد على الترابيزة!
              </h2>
              <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed tabular-nums">
                {formatNumber(BUZZER_QUESTIONS.length)} سؤال وفزورة سريعة! كل لاعب يثبّت صباعه جنب
                زراره على أطراف الشاشة. الصح <span dir="ltr">+2</span> نقط، والغلط{' '}
                <span dir="ltr">-1</span> والسؤال يتفتح 5 ثواني للباقي!
              </p>
            </div>

            <div className="w-full max-w-md rounded-3xl qada-card p-4 text-right flex flex-col gap-3.5">
              <div>
                <div className="qada-text-caption font-black text-[#64748B] dark:text-[#94A3B8] mb-2">
                  عدد الأسئلة:
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([5, 8, 12] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        soundManager.play('click');
                        setQuestionCount(cnt);
                      }}
                      className={`min-h-[var(--qada-touch)] rounded-xl qada-text-caption font-black border transition-all tabular-nums ${
                        questionCount === cnt
                          ? 'bg-[#E11D48] text-white border-[#BE123C] shadow-[0_2px_0_#9F1239]'
                          : 'bg-[#FFF9F0] dark:bg-[#0F172A] border-[#E7DEC8] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {formatNumber(cnt)} أسئلة
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="qada-text-caption font-black text-[#64748B] dark:text-[#94A3B8] mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    <span>اللاعبين على الشاشة <span dir="ltr">(2–8)</span>:</span>
                  </span>
                  <span dir="ltr" className="tabular-nums">
                    {formatNumber(activePlayers.length)} / 8
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {players.map((p) => {
                    const active = selectedIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleSeatPlayer(p.id)}
                        className={`min-h-[var(--qada-touch)] px-3.5 rounded-xl qada-text-caption font-black border transition-all ${
                          active
                            ? 'bg-[#0D9488] text-white border-[#0F766E]'
                            : 'bg-[#FFF9F0] dark:bg-[#0F172A] border-[#E7DEC8] dark:border-[#334155] text-[#64748B] dark:text-[#94A3B8]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={startMatch}
              className="w-full max-w-[270px] min-h-[56px] rounded-2xl bakasa-btn-green text-white text-xl font-black flex items-center justify-center gap-2 transition-transform"
            >
              <Sparkles className="w-5 h-5" />
              <span>ابدأ تحدي الأسئلة!</span>
            </button>
          </div>
        )}

        {phase === 'LEADERBOARD' && (
          <LeaderboardScreen
            players={players}
            deltas={roundDeltas}
            summaryHeadline="أبطال تحدي الأسئلة ⚡"
            isTournamentMode={Boolean(onTournamentFinish)}
            onNewRound={() => setPhase('READY')}
            onFinishGame={() => {
              if (onTournamentFinish) onTournamentFinish(roundDeltas);
              else onExitToHub();
            }}
          />
        )}
      </main>
    </div>
  );
};
