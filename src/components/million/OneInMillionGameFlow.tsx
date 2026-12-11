import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Eye,
  Flame,
  Lock,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  ONE_IN_MILLION_PROMPTS,
  OneInMillionPrompt,
  OneInMillionRankedAnswer,
  RARITY_TIER_META,
  matchOneInMillionAnswer,
  normalizeArabicAnswer,
} from '../../data/oneInMillionData';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import { Player, RoundDelta } from '../../types/game';
import { formatNumber } from '../../utils/formatNumber';
import { GameFX } from '../../utils/gameFX';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { pickUnseenItem } from '../../utils/usedItemsMemory';
import { ActiveTurnBanner } from '../ActiveTurnBanner';
import { ConfirmModal } from '../ConfirmModal';
import { LeaderboardScreen } from '../LeaderboardScreen';
import { PlayerAvatar } from '../PlayerAvatar';
import { SubtleConfettiBurst } from '../SubtleConfettiBurst';
import { TopBar } from '../TopBar';

interface OneInMillionGameFlowProps {
  players: Player[];
  onApplyDeltas: (deltas: RoundDelta[]) => void;
  onExitToHub: () => void;
  onTournamentFinish?: (deltas: RoundDelta[]) => void;
}

type MillionPhase = 'READY' | 'PASS_PLAYER' | 'INPUT_ANSWER' | 'LIVE_QUICK' | 'REVEAL_ANSWERS' | 'LEADERBOARD';

interface SubmittedAnswer {
  playerId: string;
  rawText: string;
  normalized: string;
  matched: OneInMillionRankedAnswer | null;
  groupOverride: 'pending' | 'accepted_rare' | 'rejected';
}

const INPUT_SECONDS = 12;

export const OneInMillionGameFlow: React.FC<OneInMillionGameFlowProps> = ({
  players,
  onApplyDeltas,
  onExitToHub,
  onTournamentFinish,
}) => {
  const guard = useTapGuard(300);

  const [phase, setPhase] = useState<MillionPhase>('READY');
  const [playMode, setPlayMode] = useState<'quick_live' | 'secret_pass'>('quick_live');
  const [totalRounds, setTotalRounds] = useState<3 | 5 | 7>(3);
  const [roundNum, setRoundNum] = useState<number>(1);
  const [currentPrompt, setCurrentPrompt] = useState<OneInMillionPrompt>(ONE_IN_MILLION_PROMPTS[0]);
  const [playerIdx, setPlayerIdx] = useState<number>(0);
  const [draftAnswer, setDraftAnswer] = useState<string>('');
  const [timeLeft, setTimeLeft] = useState<number>(INPUT_SECONDS);
  const [submissions, setSubmissions] = useState<SubmittedAnswer[]>([]);
  const [quickScores, setQuickScores] = useState<Record<string, number>>({});
  const [quickShowList, setQuickShowList] = useState<boolean>(false);
  const [revealedCount, setRevealedCount] = useState<number>(0);
  const [meterDisplayPct, setMeterDisplayPct] = useState<number>(100);
  const [jackpotBurst, setJackpotBurst] = useState<boolean>(false);
  const [earnedByPlayer, setEarnedByPlayer] = useState<Record<string, number>>({});
  const [roundDeltas, setRoundDeltas] = useState<RoundDelta[]>([]);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const draftRef = useRef<string>('');
  const committedTurnRef = useRef<boolean>(false);

  const isRoundInProgress =
    phase === 'PASS_PLAYER' || phase === 'INPUT_ANSWER' || phase === 'LIVE_QUICK' || phase === 'REVEAL_ANSWERS';
  useNavigationGuard(isRoundInProgress, () => setShowExitConfirm(true));

  const drawNextPrompt = (): OneInMillionPrompt => {
    const chosenId = pickUnseenItem(
      'one_in_million:v3_rarity',
      ONE_IN_MILLION_PROMPTS.map((p) => p.id)
    );
    return ONE_IN_MILLION_PROMPTS.find((p) => p.id === chosenId) ?? ONE_IN_MILLION_PROMPTS[0];
  };

  useEffect(() => {
    draftRef.current = draftAnswer;
  }, [draftAnswer]);

  const lockCurrentPlayerAnswer = (rawOverride?: string) => {
    if (committedTurnRef.current) return;
    committedTurnRef.current = true;
    const activePlayer = players[playerIdx];
    if (!activePlayer) return;

    const raw = (rawOverride ?? draftRef.current).trim();
    const normalized = normalizeArabicAnswer(raw);
    const matched = raw ? matchOneInMillionAnswer(currentPrompt, raw) : null;

    const nextSubmissions: SubmittedAnswer[] = [
      ...submissions,
      {
        playerId: activePlayer.id,
        rawText: raw,
        normalized,
        matched,
        groupOverride: 'pending',
      },
    ];
    setSubmissions(nextSubmissions);

    if (playerIdx + 1 < players.length) {
      soundManager.play('next');
      setPlayerIdx((idx) => idx + 1);
      setDraftAnswer('');
      setPhase('PASS_PLAYER');
    } else {
      soundManager.play('reveal');
      triggerHaptic([30, 35]);
      setRevealedCount(0);
      setMeterDisplayPct(100);
      setJackpotBurst(false);
      setPhase('REVEAL_ANSWERS');
    }
  };

  useEffect(() => {
    if (phase !== 'INPUT_ANSWER') return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(focusTimer);
  }, [phase, playerIdx]);

  // 12-second timer per player during INPUT_ANSWER
  useEffect(() => {
    if (phase !== 'INPUT_ANSWER') return;
    if (timeLeft <= 0) {
      GameFX.play('failBuzz');
      lockCurrentPlayerAnswer(draftRef.current);
      return;
    }

    const t = window.setTimeout(() => {
      const next = timeLeft - 1;
      setTimeLeft(next);
      if (next > 0 && next <= 3) {
        GameFX.playUrgentTick(next, 3);
      }
    }, 1000);

    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, timeLeft]);

  // Animate Rarity Meter drop whenever a new player answer is revealed
  const revealNextSubmission = () => {
    if (revealedCount >= submissions.length) return;
    const nextIdx = revealedCount;
    const nextSub = submissions[nextIdx];
    setRevealedCount(nextIdx + 1);

    if (!nextSub || !nextSub.normalized) {
      setMeterDisplayPct(100);
      GameFX.play('failBuzz');
      return;
    }

    if (nextSub.matched) {
      const targetPct = nextSub.matched.rarityPct;
      setMeterDisplayPct(100);
      window.setTimeout(() => {
        setMeterDisplayPct(targetPct);
      }, 60);

      if (nextSub.matched.tier === 'jackpot') {
        setJackpotBurst(true);
        GameFX.play('victoryFanfare');
      } else if (nextSub.matched.tier === 'rare') {
        setJackpotBurst(false);
        GameFX.play('successChime');
      } else {
        setJackpotBurst(false);
        soundManager.play('pop');
      }
    } else {
      // Unlisted answer drops visually to 15% pending group judgment
      setMeterDisplayPct(100);
      window.setTimeout(() => setMeterDisplayPct(15), 60);
      setJackpotBurst(false);
      soundManager.play('reveal');
    }
  };

  const revealAllSubmissions = () => {
    setRevealedCount(submissions.length);
    const hasJackpot = evaluatedSubmissions.some((s) => s.matched?.tier === 'jackpot');
    setJackpotBurst(hasJackpot);
    GameFX.play(hasJackpot ? 'victoryFanfare' : 'successChime');
  };

  // Auto-reveal first submission on entering REVEAL_ANSWERS
  useEffect(() => {
    if (phase === 'REVEAL_ANSWERS' && revealedCount === 0 && submissions.length > 0) {
      const t = window.setTimeout(() => {
        revealNextSubmission();
      }, 240);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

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
    setPlayerIdx(0);
    setSubmissions([]);
    setQuickScores({});
    setQuickShowList(false);
    setDraftAnswer('');
    setJackpotBurst(false);
    setCurrentPrompt(drawNextPrompt());
    setPhase(playMode === 'quick_live' ? 'LIVE_QUICK' : 'PASS_PLAYER');
  });

  const openPlayerTurn = guard(() => {
    soundManager.play('reveal');
    committedTurnRef.current = false;
    setDraftAnswer('');
    setTimeLeft(INPUT_SECONDS);
    setPhase('INPUT_ANSWER');
  });

  const setSubmissionOverride = (
    targetPlayerId: string,
    override: 'pending' | 'accepted_rare' | 'rejected'
  ) => {
    if (override === 'accepted_rare') {
      GameFX.play('successChime');
    } else if (override === 'rejected') {
      GameFX.play('failBuzz');
    } else {
      soundManager.play('click');
    }
    setSubmissions((prev) =>
      prev.map((s) => (s.playerId === targetPlayerId ? { ...s, groupOverride: override } : s))
    );
  };

  const evaluatedSubmissions = useMemo(() => {
    return submissions.map((s) => {
      if (!s.normalized) {
        return { ...s, points: 0, statusLabel: 'لم يكتب إجابة', rarityPct: 100 };
      }
      if (s.groupOverride === 'rejected') {
        return { ...s, points: 0, statusLabel: 'إجابة غلط (0)', rarityPct: 100 };
      }
      if (s.matched) {
        const meta = RARITY_TIER_META[s.matched.tier];
        return {
          ...s,
          points: meta.points,
          statusLabel: meta.label,
          rarityPct: s.matched.rarityPct,
        };
      }
      if (s.groupOverride === 'accepted_rare') {
        return { ...s, points: 7, statusLabel: 'صح ونادرة (+7)', rarityPct: 12 };
      }
      return { ...s, points: 0, statusLabel: 'بره القايمة — حكم الشلة؟', rarityPct: 15 };
    });
  }, [submissions]);

  const confirmQuickRoundAndContinue = guard(() => {
    const updatedEarned = { ...earnedByPlayer };
    players.forEach((p) => {
      updatedEarned[p.id] = (updatedEarned[p.id] ?? 0) + (quickScores[p.id] ?? 0);
    });
    setEarnedByPlayer(updatedEarned);

    if (roundNum < totalRounds) {
      soundManager.play('next');
      setRoundNum((r) => r + 1);
      setQuickScores({});
      setQuickShowList(false);
      setJackpotBurst(false);
      setCurrentPrompt(drawNextPrompt());
      return;
    }

    const deltas: RoundDelta[] = players.map((p) => ({
      playerId: p.id,
      delta: updatedEarned[p.id] ?? 0,
    }));
    setRoundDeltas(deltas);
    onApplyDeltas(deltas);
    GameFX.play('victoryFanfare');
    setPhase('LEADERBOARD');
  });

  const confirmRoundAndContinue = guard(() => {
    const updatedEarned = { ...earnedByPlayer };
    evaluatedSubmissions.forEach((ev) => {
      updatedEarned[ev.playerId] = (updatedEarned[ev.playerId] ?? 0) + ev.points;
    });
    setEarnedByPlayer(updatedEarned);

    if (roundNum < totalRounds) {
      soundManager.play('next');
      setRoundNum((r) => r + 1);
      setPlayerIdx(0);
      setSubmissions([]);
      setDraftAnswer('');
      setJackpotBurst(false);
      setCurrentPrompt(drawNextPrompt());
      setPhase('PASS_PLAYER');
      return;
    }

    const deltas: RoundDelta[] = players.map((p) => ({
      playerId: p.id,
      delta: updatedEarned[p.id] ?? 0,
    }));
    setRoundDeltas(deltas);
    onApplyDeltas(deltas);
    GameFX.play('victoryFanfare');
    setPhase('LEADERBOARD');
  });

  const activePlayer = players[playerIdx];
  const allRevealed = revealedCount >= submissions.length;
  const spotlightSub = revealedCount > 0 ? evaluatedSubmissions[revealedCount - 1] : null;
  const spotlightPlayer = spotlightSub
    ? players.find((p) => p.id === spotlightSub.playerId)
    : null;
  const jackpotAnswers = useMemo(
    () => currentPrompt.answers.filter((a) => a.tier === 'jackpot'),
    [currentPrompt]
  );

  return (
    <div className="min-h-screen flex flex-col">
      {jackpotBurst && <SubtleConfettiBurst active />}

      <TopBar
        title={phase === 'LEADERBOARD' ? 'النتيجة' : '١ في المليون ✨'}
        exitVariant={isRoundInProgress ? 'exit' : 'back'}
        exitLabel={isRoundInProgress ? 'خروج' : 'رجوع'}
        onExit={() => {
          if (isRoundInProgress) setShowExitConfirm(true);
          else onExitToHub();
        }}
      />

      <main className="flex-1 w-full max-w-xl mx-auto px-4 pb-10 pt-2 flex flex-col">
        {/* PHASE 1: READY */}
        {phase === 'READY' && (
          <div className="flex-1 flex flex-col items-center justify-center py-4 text-center gap-4">
            <div className="w-full max-w-md rounded-3xl qada-card p-6">
              <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-[#EEF2FF] dark:bg-indigo-950/60 border-2 border-[#C7D2FE] dark:border-indigo-700 flex items-center justify-center text-[#4F46E5] dark:text-indigo-300 text-2xl font-black">
                1M
              </div>

              <h2 className="text-2xl font-black text-[#1E293B] dark:text-white mb-2">
                دور على الإجابة الأندر! 🔥
              </h2>
              <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed tabular-nums mb-3">
                {formatNumber(ONE_IN_MILLION_PROMPTS.length)} موضوع متدرج النُدرة! معاك {INPUT_SECONDS}{' '}
                ثانية تكتب إجابة ذكية، وكل ما إجابتك كانت أندر تاخد نقط أكتر:
              </p>

              <div className="grid grid-cols-2 gap-1.5 text-xs font-black">
                <div className="rounded-xl bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 text-slate-700 dark:text-slate-200">
                  مشهورة · +1 نقطة
                </div>
                <div className="rounded-xl bg-sky-100 dark:bg-sky-950/60 px-2.5 py-1.5 text-sky-800 dark:text-sky-200">
                  متوسطة · +3 نقط
                </div>
                <div className="rounded-xl bg-violet-100 dark:bg-violet-950/60 px-2.5 py-1.5 text-violet-800 dark:text-violet-200">
                  نادرة · +5 نقط
                </div>
                <div className="rounded-xl bg-amber-400 px-2.5 py-1.5 text-slate-950">
                  ١ في المليون · +10 نقط!
                </div>
              </div>
            </div>

            <div className="w-full max-w-md rounded-3xl qada-card p-4 text-right flex flex-col gap-3">
              <div>
                <div className="text-xs font-black text-[#64748B] dark:text-[#94A3B8] mb-2">
                  طريقة اللعب:
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.play('click');
                      setPlayMode('quick_live');
                    }}
                    className={`min-h-[44px] rounded-xl px-2 text-xs font-black border transition-all ${
                      playMode === 'quick_live'
                        ? 'qada-btn-teal text-white border-transparent'
                        : 'bg-[#FFF9F0] dark:bg-[#0F172A] border-[#E7DEC8] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1]'
                    }`}
                  >
                    ⚡ سريع جماعي (شفهي)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.play('click');
                      setPlayMode('secret_pass');
                    }}
                    className={`min-h-[44px] rounded-xl px-2 text-xs font-black border transition-all ${
                      playMode === 'secret_pass'
                        ? 'bg-[#4F46E5] text-white border-[#3730A3] shadow-[0_2px_0_#312E81]'
                        : 'bg-[#FFF9F0] dark:bg-[#0F172A] border-[#E7DEC8] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1]'
                    }`}
                  >
                    🔒 كتابة سرّية بالموبايل
                  </button>
                </div>
              </div>

              <div>
                <div className="text-xs font-black text-[#64748B] dark:text-[#94A3B8] mb-2">
                  عدد الجولات:
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([3, 5, 7] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        soundManager.play('click');
                        setTotalRounds(cnt);
                      }}
                      className={`min-h-[42px] rounded-xl text-xs font-black border transition-all tabular-nums ${
                        totalRounds === cnt
                          ? 'bg-[#4F46E5] text-white border-[#3730A3] shadow-[0_2px_0_#312E81]'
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
              <span>ابدأ التحدي!</span>
            </button>
          </div>
        )}

        {/* PHASE 2A: LIVE QUICK GROUP SCORING (FAST MODE) */}
        {phase === 'LIVE_QUICK' && (
          <div className="flex-1 flex flex-col items-center py-2 gap-3">
            <div className="w-full max-w-md rounded-3xl qada-card p-5 text-center">
              <div className="flex items-center justify-between text-xs font-black text-[#4F46E5] dark:text-indigo-300 mb-2 tabular-nums">
                <span>جولة {formatNumber(roundNum)} / {formatNumber(totalRounds)}</span>
                <span>{currentPrompt.category}</span>
              </div>
              <h2 className="text-2xl font-black text-[#1E293B] dark:text-white leading-snug mb-3">
                {currentPrompt.text}
              </h2>
              <button
                type="button"
                onClick={() => {
                  soundManager.play('reveal');
                  setQuickShowList((prev) => !prev);
                }}
                className="w-full min-h-[42px] rounded-2xl bg-[#EEF2FF] dark:bg-indigo-950/60 border border-[#C7D2FE] dark:border-indigo-700 text-[#4F46E5] dark:text-indigo-300 text-xs font-black flex items-center justify-center gap-1.5"
              >
                <Eye className="w-4 h-4" />
                <span>{quickShowList ? 'إخفاء قايمة النُدرة' : 'اعرض قايمة الإجابات ومستوى النُدرة 📊'}</span>
              </button>

              {quickShowList && (
                <div className="mt-3 pt-3 border-t border-[#E7DEC8]/60 dark:border-[#334155] flex flex-wrap gap-1.5 justify-center text-right animate-screen-in">
                  {currentPrompt.answers.map((ans) => {
                    const meta = RARITY_TIER_META[ans.tier];
                    return (
                      <span
                        key={ans.text}
                        className={`rounded-lg px-2 py-1 text-[11px] font-black tabular-nums ${meta.badgeBg}`}
                      >
                        {ans.text} (+{formatNumber(meta.points)})
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="w-full max-w-md flex flex-col gap-2">
              {players.map((p) => {
                const selectedPts = quickScores[p.id] ?? 0;
                const tierButtons = [
                  { pts: 0, label: '0', activeClass: 'bg-slate-600 text-white border-slate-700' },
                  { pts: 1, label: '+1', activeClass: 'bg-slate-500 text-white border-slate-600' },
                  { pts: 3, label: '+3', activeClass: 'bg-sky-500 text-white border-sky-600' },
                  { pts: 5, label: '+5', activeClass: 'bg-violet-600 text-white border-violet-700' },
                  { pts: 10, label: '+10 🔥', activeClass: 'bg-amber-400 text-slate-950 border-amber-500' },
                ];
                return (
                  <div key={p.id} className="rounded-2xl qada-card p-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <PlayerAvatar avatarId={p.avatarId} name={p.name} size="sm" />
                      <span className="text-sm font-black text-[#1E293B] dark:text-white truncate">
                        {p.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {tierButtons.map((btn) => (
                        <button
                          key={btn.pts}
                          type="button"
                          onClick={() => {
                            if (btn.pts === 10) {
                              setJackpotBurst(true);
                              GameFX.play('victoryFanfare');
                            } else if (btn.pts > 0) {
                              GameFX.play('successChime');
                            } else {
                              soundManager.play('click');
                            }
                            setQuickScores((prev) => ({ ...prev, [p.id]: btn.pts }));
                          }}
                          className={`min-h-[34px] px-2 rounded-xl text-[11px] font-black border tabular-nums transition-all ${
                            selectedPts === btn.pts
                              ? btn.activeClass
                              : 'bg-[#FFF9F0] dark:bg-[#0F172A] border-[#E7DEC8] dark:border-[#334155] text-[#64748B] dark:text-[#94A3B8]'
                          }`}
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={confirmQuickRoundAndContinue}
              className="w-full max-w-[280px] min-h-[56px] rounded-2xl bakasa-btn-green text-white text-xl font-black flex items-center justify-center gap-2 transition-transform"
            >
              <Trophy className="w-5 h-5" />
              <span>
                {roundNum < totalRounds ? 'اعتماد النقط والجولة الجاية' : 'اعتماد النتيجة النهائية'}
              </span>
            </button>
          </div>
        )}

        {/* PHASE 2B: PASS PHONE */}
        {phase === 'PASS_PLAYER' && activePlayer && (
          <div className="flex-1 flex flex-col items-center justify-center py-4 text-center">
            <ActiveTurnBanner
              label="الدور على:"
              player={activePlayer}
              badgeText={`جولة ${formatNumber(roundNum)}/${formatNumber(totalRounds)} · لاعب ${formatNumber(playerIdx + 1)}/${formatNumber(players.length)}`}
              accent="teal"
            />

            <div className="w-full max-w-md rounded-3xl qada-card px-6 py-9 mb-6">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[#F0FDFA] dark:bg-[#0F172A] border-2 border-[#99F6E4] dark:border-[#334155] flex items-center justify-center">
                <PlayerAvatar avatarId={activePlayer.avatarId} name={activePlayer.name} size="md" />
              </div>

              <h2 className="text-2xl font-black text-[#1E293B] dark:text-white mb-2">
                سلّم الموبايل لـ{' '}
                <span className="text-[#0D9488] dark:text-[#2DD4BF]">{activePlayer.name}</span>
              </h2>
              <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8]">
                محدش يبص! معاك {INPUT_SECONDS} ثانية تكتب أندر إجابة صح تخطر على بالك 🔒
              </p>
            </div>

            <button
              type="button"
              onClick={openPlayerTurn}
              className="w-full max-w-[270px] min-h-[56px] rounded-2xl qada-btn-amber text-[#1E293B] text-xl font-black flex items-center justify-center gap-2 transition-transform"
            >
              <Eye className="w-5 h-5" />
              <span>جاهز — وريني السؤال!</span>
            </button>
          </div>
        )}

        {/* PHASE 3: PRIVATE INPUT (12s TIMER) */}
        {phase === 'INPUT_ANSWER' && activePlayer && (
          <div className="flex-1 flex flex-col items-center py-2">
            <ActiveTurnBanner
              label="اكتب في السر يا:"
              player={activePlayer}
              badgeText={`لاعب ${formatNumber(playerIdx + 1)} / ${formatNumber(players.length)}`}
              accent={timeLeft <= 3 ? 'rose' : 'amber'}
            />

            <div className="w-full max-w-md rounded-3xl qada-card p-5 mb-4 text-center">
              <div className="flex items-center justify-between gap-2 mb-3 text-xs font-black">
                <span className="text-[#64748B] dark:text-[#94A3B8]">
                  الفئة: {currentPrompt.category}
                </span>
                <span
                  className={`text-lg font-black tabular-nums flex items-center gap-1 ${
                    timeLeft <= 3
                      ? 'text-[#E11D48] dark:text-rose-400 animate-pulse'
                      : 'text-[#059669] dark:text-emerald-400'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>{formatNumber(timeLeft)} ث</span>
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-[#EAE0D0] dark:bg-[#0F172A] overflow-hidden mb-5">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    timeLeft <= 3 ? 'bg-[#E11D48]' : 'bg-[#14B8A6]'
                  }`}
                  style={{ width: `${(timeLeft / INPUT_SECONDS) * 100}%` }}
                />
              </div>

              <div className="rounded-2xl bg-[#EEF2FF]/90 dark:bg-indigo-950/40 border border-[#C7D2FE] dark:border-indigo-800 px-4 py-4 mb-4">
                <div className="text-xs font-black text-[#4F46E5] dark:text-indigo-300 mb-1">
                  دور على إجابة نادرة لـ:
                </div>
                <h2 className="text-2xl font-black text-[#1E293B] dark:text-white leading-snug">
                  {currentPrompt.text}
                </h2>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  soundManager.play('click');
                  triggerHaptic(20);
                  lockCurrentPlayerAnswer(draftAnswer);
                }}
                className="flex flex-col gap-3"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={draftAnswer}
                  onChange={(e) => setDraftAnswer(e.target.value)}
                  maxLength={48}
                  autoComplete="off"
                  autoCorrect="off"
                  placeholder="اكتب إجابتك النادرة هنا..."
                  className="w-full min-h-[52px] rounded-2xl bg-white dark:bg-[#0F172A] border-2 border-[#CBD5E1] dark:border-[#334155] focus:border-[#4F46E5] px-4 text-center text-lg font-black text-[#1E293B] dark:text-white outline-none"
                />

                <button
                  type="submit"
                  className="w-full min-h-[56px] rounded-2xl bakasa-btn-green text-white text-lg font-black flex items-center justify-center gap-2 transition-transform active:scale-95"
                >
                  <Lock className="w-5 h-5" />
                  <span>اقفل الإجابة ومَرّر</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* PHASE 4: DRAMATIC RARITY METER REVEAL */}
        {phase === 'REVEAL_ANSWERS' && (
          <div className="flex-1 flex flex-col items-center py-2">
            <div className="w-full max-w-md rounded-3xl qada-card p-4 mb-3 text-center">
              <div className="text-xs font-black text-[#4F46E5] dark:text-indigo-300 mb-1 tabular-nums">
                جولة {formatNumber(roundNum)} / {formatNumber(totalRounds)} · {currentPrompt.text}
              </div>
              <h2 className="text-xl font-black text-[#1E293B] dark:text-white">
                مقياس النُدرة (Pointless) 📊
              </h2>
            </div>

            {/* Active Spotlight Card with Animated Vertical Rarity Meter */}
            {spotlightSub && spotlightPlayer && (
              <div
                key={spotlightPlayer.id}
                className="relative w-full max-w-md rounded-3xl qada-card p-4 mb-3 flex items-stretch gap-3.5 animate-screen-in"
              >
                {(spotlightSub.matched?.tier === 'jackpot' ||
                  spotlightSub.matched?.tier === 'rare' ||
                  spotlightSub.groupOverride === 'accepted_rare') && (
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute -inset-1.5 rounded-[28px] border-4 ${
                      spotlightSub.matched?.tier === 'jackpot'
                        ? 'border-amber-400/85'
                        : 'border-violet-400/75'
                    } animate-answer-burst`}
                  />
                )}
                {/* Vertical Rarity Meter (100% top -> 0% bottom) */}
                <div className="w-14 shrink-0 flex flex-col items-center">
                  <span className="text-[10px] font-black text-[#64748B] tabular-nums mb-1">
                    100%
                  </span>
                  <div className="relative w-8 flex-1 min-h-[128px] rounded-full bg-slate-200 dark:bg-slate-800 border-2 border-[#E7DEC8] dark:border-[#334155] overflow-hidden flex flex-col justify-end">
                    <div
                      style={{
                        height: `${meterDisplayPct}%`,
                        backgroundColor: spotlightSub.matched
                          ? RARITY_TIER_META[spotlightSub.matched.tier].color
                          : spotlightSub.groupOverride === 'accepted_rare'
                            ? '#7C3AED'
                            : '#EF4444',
                      }}
                      className="w-full transition-all duration-700 ease-out"
                    />
                    <span className="absolute inset-x-0 bottom-1.5 text-center text-[10px] font-black text-white drop-shadow tabular-nums">
                      {formatNumber(spotlightSub.rarityPct)}%
                    </span>
                  </div>
                  <span className="text-[10px] font-black text-[#D97706] tabular-nums mt-1">
                    1% 🔥
                  </span>
                </div>

                {/* Spotlighted Player Details */}
                <div className="flex-1 min-w-0 flex flex-col justify-between text-right py-1">
                  <div className="flex items-center gap-2">
                    <PlayerAvatar
                      avatarId={spotlightPlayer.avatarId}
                      name={spotlightPlayer.name}
                      size="sm"
                    />
                    <span className="text-sm font-black text-[#1E293B] dark:text-white truncate">
                      {spotlightPlayer.name}
                    </span>
                  </div>

                  <div className="my-2">
                    <div className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                      الإجابة المكتوبة:
                    </div>
                    <div className="text-xl font-black text-[#1E293B] dark:text-white break-words">
                      {spotlightSub.rawText || '— فاضي —'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-1 rounded-xl text-xs font-black ${
                        spotlightSub.matched
                          ? RARITY_TIER_META[spotlightSub.matched.tier].badgeBg
                          : spotlightSub.groupOverride === 'accepted_rare'
                            ? 'bg-violet-100 text-violet-800'
                            : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {spotlightSub.statusLabel}
                    </span>
                    <span className="text-lg font-black text-[#059669] dark:text-emerald-400 tabular-nums">
                      +{formatNumber(spotlightSub.points)} نقط
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Reveal Step Buttons (Step-by-step or 1-tap Reveal All) */}
            {!allRevealed && (
              <div className="w-full max-w-md grid grid-cols-5 gap-2 mb-3">
                <button
                  type="button"
                  onClick={revealNextSubmission}
                  className="col-span-3 min-h-[52px] rounded-2xl qada-btn-amber text-[#1E293B] text-base font-black flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-5 h-5" />
                  <span>
                    اكشف التالي ({formatNumber(revealedCount)}/{formatNumber(submissions.length)})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={revealAllSubmissions}
                  className="col-span-2 min-h-[52px] rounded-2xl qada-btn-teal text-white text-sm font-black flex items-center justify-center gap-1"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>اكشف الكل</span>
                </button>
              </div>
            )}

            {/* Revealed Submissions List + Group Override Controls */}
            <div className="w-full max-w-md flex flex-col gap-2 mb-4">
              {evaluatedSubmissions.slice(0, revealedCount).map((item) => {
                const player = players.find((p) => p.id === item.playerId);
                if (!player) return null;
                const isUnlistedPending = Boolean(item.normalized) && !item.matched;

                return (
                  <div
                    key={item.playerId}
                    className="rounded-2xl qada-card px-3.5 py-2.5 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar avatarId={player.avatarId} name={player.name} size="sm" />
                        <div className="min-w-0 text-right">
                          <div className="text-xs font-black text-[#64748B] dark:text-[#94A3B8] truncate">
                            {player.name}
                          </div>
                          <div className="text-sm sm:text-base font-black text-[#1E293B] dark:text-white truncate">
                            {item.rawText || '— لم يكتب إجابة —'}
                          </div>
                        </div>
                      </div>

                      <div className="text-left shrink-0">
                        <div className="text-xs font-black text-[#059669] dark:text-emerald-400 tabular-nums">
                          +{formatNumber(item.points)} نقط
                        </div>
                        <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                          {item.statusLabel}
                        </div>
                      </div>
                    </div>

                    {isUnlistedPending && (
                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#F1E8DA] dark:border-[#334155]">
                        <button
                          type="button"
                          onClick={() => setSubmissionOverride(item.playerId, 'accepted_rare')}
                          className={`min-h-[38px] rounded-xl text-xs font-black flex items-center justify-center gap-1 border transition-all ${
                            item.groupOverride === 'accepted_rare'
                              ? 'bg-[#7C3AED] text-white border-[#5B21B6]'
                              : 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>إجابة صح ونادرة (+7)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSubmissionOverride(item.playerId, 'rejected')}
                          className={`min-h-[38px] rounded-xl text-xs font-black flex items-center justify-center gap-1 border transition-all ${
                            item.groupOverride === 'rejected'
                              ? 'bg-[#E11D48] text-white border-[#BE123C]'
                              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                          }`}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>إجابة غلط (0)</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Missed Jackpot Showcase after all players revealed */}
            {allRevealed && (
              <div className="w-full max-w-md rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-300 dark:border-amber-700 p-3.5 mb-4 text-right">
                <div className="text-xs font-black text-amber-800 dark:text-amber-300 flex items-center gap-1.5 mb-2">
                  <Flame className="w-4 h-4 text-amber-500" />
                  <span>إجابات ١ في المليون (+10 نقط) لهذا السؤال:</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {jackpotAnswers.map((ans) => (
                    <span
                      key={ans.text}
                      className="rounded-lg bg-amber-400 text-slate-950 px-2.5 py-1 text-xs font-black tabular-nums"
                    >
                      {ans.text} ({formatNumber(ans.rarityPct)}%)
                    </span>
                  ))}
                </div>
              </div>
            )}

            {allRevealed && (
              <button
                type="button"
                onClick={confirmRoundAndContinue}
                className="w-full max-w-[280px] min-h-[56px] rounded-2xl bakasa-btn-green text-white text-xl font-black flex items-center justify-center gap-2 transition-transform"
              >
                <Trophy className="w-5 h-5" />
                <span>
                  {roundNum < totalRounds ? 'اعتماد النقط والجولة الجاية' : 'اعتماد النتيجة النهائية'}
                </span>
              </button>
            )}
          </div>
        )}

        {/* PHASE 5: LEADERBOARD */}
        {phase === 'LEADERBOARD' && (
          <LeaderboardScreen
            players={players}
            deltas={roundDeltas}
            summaryHeadline="أبطال ١ في المليون ✨"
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
        message="الجولة لسه شغالة، لو خرجت دلوقتي نقاط الجولة دي مش هتتحسب."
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
