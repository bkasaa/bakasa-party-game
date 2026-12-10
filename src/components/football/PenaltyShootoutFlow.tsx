import React, { useEffect, useRef, useState } from 'react';
import { Goal, Shield, Sparkles, Trophy, Users } from 'lucide-react';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import { Player, RoundDelta } from '../../types/game';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { ActiveTurnBanner } from '../ActiveTurnBanner';
import { ConfirmModal } from '../ConfirmModal';
import { LeaderboardScreen } from '../LeaderboardScreen';
import { PlayerAvatar } from '../PlayerAvatar';
import { TopBar } from '../TopBar';

interface PenaltyShootoutFlowProps {
  players: Player[];
  onApplyDeltas: (deltas: RoundDelta[]) => void;
  onExitToHub: () => void;
  onTournamentFinish?: (deltas: RoundDelta[]) => void;
}

type Zone = 'left' | 'center' | 'right';
type PenaltyPhase = 'READY' | 'KICKER_AIM' | 'KEEPER_DIVE' | 'ANIMATING' | 'MATCH_RESULT' | 'LEADERBOARD';

const ROUND_OPTIONS = [3, 5, 7, 10] as const;

const ZONE_X: Record<Zone, number> = {
  left: 78,
  center: 180,
  right: 282,
};

const ZONE_LABEL: Record<Zone, string> = {
  left: 'شمال',
  center: 'في النص',
  right: 'يمين',
};

export const PenaltyShootoutFlow: React.FC<PenaltyShootoutFlowProps> = ({
  players,
  onApplyDeltas,
  onExitToHub,
  onTournamentFinish,
}) => {
  const guard = useTapGuard(300);

  const [phase, setPhase] = useState<PenaltyPhase>('READY');
  const [totalRounds, setTotalRounds] = useState<number>(5);
  const [playerAId, setPlayerAId] = useState<string>(players[0]?.id ?? '');
  const [playerBId, setPlayerBId] = useState<string>(players[1]?.id ?? players[0]?.id ?? '');

  // Round & turn tracking: each round has half 0 (A kicks vs B keeps) and half 1 (B kicks vs A keeps)
  const [roundNum, setRoundNum] = useState<number>(1);
  const [halfIdx, setHalfIdx] = useState<0 | 1>(0);
  const [historyA, setHistoryA] = useState<boolean[]>([]);
  const [historyB, setHistoryB] = useState<boolean[]>([]);

  const [kickerChoice, setKickerChoice] = useState<Zone>('center');
  const [keeperChoice, setKeeperChoice] = useState<Zone>('center');
  const [animLaunched, setAnimLaunched] = useState<boolean>(false);
  const [animResultVisible, setAnimResultVisible] = useState<boolean>(false);
  const [lastKickIsGoal, setLastKickIsGoal] = useState<boolean>(false);

  const [roundDeltas, setRoundDeltas] = useState<RoundDelta[]>([]);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);

  const animTimersRef = useRef<number[]>([]);

  const clearAnimTimers = () => {
    animTimersRef.current.forEach((id) => window.clearTimeout(id));
    animTimersRef.current = [];
  };

  useEffect(() => {
    return () => clearAnimTimers();
  }, []);

  const playerA = players.find((p) => p.id === playerAId) ?? players[0];
  const playerB =
    players.find((p) => p.id === playerBId && p.id !== playerA?.id) ??
    players.find((p) => p.id !== playerA?.id) ??
    players[0];

  const kicker = halfIdx === 0 ? playerA : playerB;
  const keeper = halfIdx === 0 ? playerB : playerA;

  const scoreA = historyA.filter(Boolean).length;
  const scoreB = historyB.filter(Boolean).length;

  const isMatchInProgress =
    phase === 'KICKER_AIM' ||
    phase === 'KEEPER_DIVE' ||
    phase === 'ANIMATING';

  useNavigationGuard(isMatchInProgress, () => {
    setShowExitConfirm(true);
  });

  const startMatch = guard(() => {
    if (!playerA || !playerB || playerA.id === playerB.id) {
      soundManager.play('error');
      return;
    }
    soundManager.unlock();
    soundManager.play('next');
    clearAnimTimers();

    setRoundNum(1);
    setHalfIdx(0);
    setHistoryA([]);
    setHistoryB([]);
    setRoundDeltas([]);
    setWinnerId(null);
    setPhase('KICKER_AIM');
  });

  const handleKickerPick = guard((zone: Zone) => {
    soundManager.play('click');
    triggerHaptic(15);
    setKickerChoice(zone);
    setPhase('KEEPER_DIVE');
  });

  const handleKeeperPick = guard((diveZone: Zone) => {
    soundManager.play('click');
    triggerHaptic(18);

    const isGoal = kickerChoice !== diveZone;
    setKeeperChoice(diveZone);
    setLastKickIsGoal(isGoal);
    setAnimLaunched(false);
    setAnimResultVisible(false);
    setPhase('ANIMATING');

    clearAnimTimers();

    // Launch ball & keeper animation cleanly on next frame
    const launchTimer = window.setTimeout(() => {
      setAnimLaunched(true);
    }, 60);

    // Reveal Goal / Save outcome mid-animation (~950ms)
    const impactTimer = window.setTimeout(() => {
      setAnimResultVisible(true);
      if (isGoal) {
        soundManager.play('goal');
        triggerHaptic([40, 25, 65]);
      } else {
        soundManager.play('bounce');
        triggerHaptic([65, 30, 35]);
      }
    }, 920);

    // Finish 2-second animation & advance round
    const doneTimer = window.setTimeout(() => {
      const nextHistoryA = halfIdx === 0 ? [...historyA, isGoal] : historyA;
      const nextHistoryB = halfIdx === 1 ? [...historyB, isGoal] : historyB;
      setHistoryA(nextHistoryA);
      setHistoryB(nextHistoryB);

      const nextScoreA = nextHistoryA.filter(Boolean).length;
      const nextScoreB = nextHistoryB.filter(Boolean).length;

      // Check early mathematical clinch during regular rounds or sudden death resolution
      const kicksLeftA = Math.max(0, totalRounds - nextHistoryA.length);
      const kicksLeftB = Math.max(0, totalRounds - nextHistoryB.length);
      const isInRegularRounds = roundNum <= totalRounds;

      let matchEnded = false;
      let resolvedWinnerId: string | null = null;

      if (isInRegularRounds) {
        if (nextScoreA > nextScoreB + kicksLeftB) {
          matchEnded = true;
          resolvedWinnerId = playerA.id;
        } else if (nextScoreB > nextScoreA + kicksLeftA) {
          matchEnded = true;
          resolvedWinnerId = playerB.id;
        } else if (halfIdx === 1 && roundNum === totalRounds && nextScoreA !== nextScoreB) {
          matchEnded = true;
          resolvedWinnerId = nextScoreA > nextScoreB ? playerA.id : playerB.id;
        }
      } else {
        // Sudden death: resolve after both players kicked in the sudden-death round
        if (halfIdx === 1 && nextScoreA !== nextScoreB) {
          matchEnded = true;
          resolvedWinnerId = nextScoreA > nextScoreB ? playerA.id : playerB.id;
        }
      }

      if (matchEnded && resolvedWinnerId) {
        const deltas: RoundDelta[] = players.map((p) => ({
          playerId: p.id,
          delta: p.id === resolvedWinnerId ? 100 : 0,
        }));
        setWinnerId(resolvedWinnerId);
        setRoundDeltas(deltas);
        onApplyDeltas(deltas);
        soundManager.play('victory');
        setPhase('MATCH_RESULT');
        return;
      }

      if (halfIdx === 0) {
        setHalfIdx(1);
      } else {
        setHalfIdx(0);
        setRoundNum((prev) => prev + 1);
      }
      setPhase('KICKER_AIM');
    }, 2050);

    animTimersRef.current = [launchTimer, impactTimer, doneTimer];
  });

  const handleHeaderExit = () => {
    if (isMatchInProgress) {
      setShowExitConfirm(true);
    } else {
      clearAnimTimers();
      onExitToHub();
    }
  };

  const renderDotTrack = (history: boolean[]) => {
    const slots = Math.max(totalRounds, history.length);
    const dotSize = slots >= 7 ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5';
    return (
      <div className="flex items-center gap-1 flex-wrap">
        {Array.from({ length: slots }).map((_, idx) => {
          const entry = history[idx];
          if (entry === undefined) {
            return (
              <span
                key={idx}
                className={`${dotSize} rounded-full bg-[#E2E8F0] dark:bg-[#334155] border border-[#CBD5E1] dark:border-[#475569]`}
              />
            );
          }
          return (
            <span
              key={idx}
              className={`${dotSize} rounded-full border ${
                entry
                  ? 'bg-[#10B981] border-[#059669]'
                  : 'bg-[#F43F5E] border-[#BE123C]'
              }`}
            />
          );
        })}
      </div>
    );
  };

  const winnerPlayer = players.find((p) => p.id === winnerId) ?? null;
  const ballTargetX = ZONE_X[kickerChoice];
  const ballFinalX = animResultVisible && !lastKickIsGoal ? ballTargetX + (kickerChoice === 'right' ? 28 : -28) : ballTargetX;
  const ballFinalY = animResultVisible && !lastKickIsGoal ? 132 : 76;
  const keeperTargetX = ZONE_X[keeperChoice];
  const keeperTilt = keeperChoice === 'left' ? -34 : keeperChoice === 'right' ? 34 : 0;

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar
        title={phase === 'LEADERBOARD' ? 'النتيجة' : 'ضربات الجزاء ⚽'}
        exitVariant={isMatchInProgress ? 'exit' : 'back'}
        exitLabel={isMatchInProgress ? 'خروج' : 'رجوع'}
        onExit={handleHeaderExit}
      />

      <main className="flex-1 w-full max-w-xl mx-auto px-4 pb-10 pt-2 flex flex-col">
        {/* PHASE 1: READY & PLAYER MATCHUP */}
        {phase === 'READY' && (
          <div className="flex-1 flex flex-col items-center justify-center py-4 text-center">
            <div className="w-full max-w-md rounded-3xl qada-card p-5 mb-5">
              <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-gradient-to-br from-[#10B981] to-[#059669] border-2 border-[#A7F3D0] shadow-md flex items-center justify-center text-white">
                <Goal className="w-9 h-9" />
              </div>

              <h2 className="text-2xl font-black text-[#1E293B] dark:text-white mb-1">
                مواجهة ضربات الجزاء ({totalRounds} جولات)
              </h2>
              <p className="text-xs sm:text-sm font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed mb-4">
                المسدد يختار زاوية التسديد سرّي، وبعدين الحارس يختار هيطير فين! الفائز في الـ {totalRounds} جولات يكسب +100 نقطة.
              </p>

              {/* Live Matchup VS Banner */}
              {playerA && playerB && (
                <div className="mb-4 rounded-2xl bg-gradient-to-r from-[#0F5132] via-[#15803D] to-[#0D9488] p-3 text-white flex items-center justify-between gap-2 shadow-inner border border-white/20">
                  <div className="flex items-center gap-2 min-w-0">
                    <PlayerAvatar avatarId={playerA.avatarId} name={playerA.name} size="sm" />
                    <span className="text-xs font-black truncate">{playerA.name}</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black shrink-0">
                    VS ⚽
                  </span>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-black truncate">{playerB.name}</span>
                    <PlayerAvatar avatarId={playerB.avatarId} name={playerB.name} size="sm" />
                  </div>
                </div>
              )}

              {/* Customizable Rounds Selector */}
              <div className="mb-4 rounded-2xl bg-[#FFF9F0]/90 dark:bg-[#0F172A]/90 border border-[#E7DEC8] dark:border-[#334155] p-3 text-right">
                <div className="text-xs font-black text-[#1E293B] dark:text-[#F8FAFC] mb-2">
                  عدد الجولات:
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {ROUND_OPTIONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        soundManager.play('click');
                        setTotalRounds(r);
                      }}
                      className={`min-h-[38px] rounded-xl text-xs font-black tabular-nums border transition-all ${
                        totalRounds === r
                          ? 'qada-btn-pitch text-white border-transparent'
                          : 'bg-white dark:bg-[#1E293B] border-[#E7DEC8] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {r} جولات
                    </button>
                  ))}
                </div>
              </div>

              {/* Select Player A & Player B */}
              <div className="flex flex-col gap-3 text-right">
                <div className="rounded-2xl bg-[#FFF9F0] dark:bg-[#0F172A] border border-[#E7DEC8] dark:border-[#334155] p-3">
                  <div className="text-xs font-black text-[#D94E30] dark:text-[#FF8C73] mb-2 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>اللاعب الأول:</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {players.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          soundManager.play('click');
                          setPlayerAId(p.id);
                          if (p.id === playerB?.id) {
                            const fallback = players.find((other) => other.id !== p.id);
                            if (fallback) setPlayerBId(fallback.id);
                          }
                        }}
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-black border transition-colors ${
                          playerA?.id === p.id
                            ? 'bg-[#FF6B4A] text-white border-[#D94E30]'
                            : 'bg-white dark:bg-[#1E293B] border-[#E7DEC8] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1]'
                        }`}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FFF9F0] dark:bg-[#0F172A] border border-[#E7DEC8] dark:border-[#334155] p-3">
                  <div className="text-xs font-black text-[#0D9488] dark:text-[#2DD4BF] mb-2 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5" />
                    <span>اللاعب الثاني:</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {players
                      .filter((p) => p.id !== playerA?.id)
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            soundManager.play('click');
                            setPlayerBId(p.id);
                          }}
                          className={`min-h-[36px] px-3 rounded-xl text-xs font-black border transition-colors ${
                            playerB?.id === p.id
                              ? 'bg-[#14B8A6] text-white border-[#0D9488]'
                              : 'bg-white dark:bg-[#1E293B] border-[#E7DEC8] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1]'
                          }`}
                        >
                          {p.name}
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={startMatch}
              className="w-full max-w-[270px] min-h-[56px] rounded-2xl qada-btn-pitch text-white text-xl font-black flex items-center justify-center gap-2 transition-transform"
            >
              <Sparkles className="w-5 h-5" />
              <span>ابدأ ضربات الجزاء!</span>
            </button>
          </div>
        )}

        {/* SCOREBOARD STRIP DURING MATCH */}
        {(phase === 'KICKER_AIM' || phase === 'KEEPER_DIVE' || phase === 'ANIMATING') &&
          playerA &&
          playerB && (
            <div className="w-full max-w-md mx-auto rounded-2xl qada-card px-3.5 py-2.5 mb-3">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-black text-[#059669] dark:text-emerald-400">
                  {roundNum > totalRounds
                    ? 'ركلات الترجيح الفاصلة! 🔥'
                    : `الجولة ${roundNum} من ${totalRounds}`}
                </span>
                <span className="text-sm font-black text-[#1E293B] dark:text-white tabular-nums">
                  {scoreA} - {scoreB}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex flex-col gap-1 items-start">
                  <div className="flex items-center gap-1.5 font-black text-[#1E293B] dark:text-white truncate max-w-full">
                    <PlayerAvatar avatarId={playerA.avatarId} name={playerA.name} size="sm" />
                    <span className="truncate">{playerA.name}</span>
                  </div>
                  {renderDotTrack(historyA)}
                </div>

                <div className="flex flex-col gap-1 items-end">
                  <div className="flex items-center gap-1.5 font-black text-[#1E293B] dark:text-white truncate max-w-full">
                    <span className="truncate">{playerB.name}</span>
                    <PlayerAvatar avatarId={playerB.avatarId} name={playerB.name} size="sm" />
                  </div>
                  {renderDotTrack(historyB)}
                </div>
              </div>
            </div>
          )}

        {/* PHASE 2: KICKER SECRET AIM */}
        {phase === 'KICKER_AIM' && kicker && keeper && (
          <div className="flex-1 flex flex-col items-center py-1">
            <ActiveTurnBanner
              label="المسدد دلوقتي:"
              player={kicker}
              badgeText={`الحارس: ${keeper.name}`}
              accent="coral"
            />

            <div className="w-full max-w-md rounded-3xl qada-card p-5 text-center">
              <h2 className="text-xl sm:text-2xl font-black text-[#1E293B] dark:text-white mb-1">
                {kicker.name} — اختار زاوية الشوتة (سرّي!)
              </h2>
              <p className="text-xs sm:text-sm font-bold text-[#64748B] dark:text-[#94A3B8] mb-4">
                متخليش {keeper.name} يشوف صباعك وانت بتختار
              </p>

              {/* Spatial Goal Target Picker (LTR so Left=شمال, Center=نص, Right=يمين) */}
              <div
                dir="ltr"
                className="relative rounded-2xl bg-gradient-to-b from-[#064E3B] via-[#0F5132] to-[#15803D] border-4 border-white/90 p-3.5 pt-5 shadow-[inset_0_8px_24px_rgba(0,0,0,0.45)] overflow-hidden"
              >
                <div
                  className="pointer-events-none absolute inset-0 opacity-15"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(0deg, #fff 0, #fff 1px, transparent 1px, transparent 14px), repeating-linear-gradient(90deg, #fff 0, #fff 1px, transparent 1px, transparent 14px)',
                  }}
                />
                <div className="relative grid grid-cols-3 gap-2.5">
                  {(['left', 'center', 'right'] as Zone[]).map((zone) => (
                    <button
                      key={zone}
                      type="button"
                      onClick={() => handleKickerPick(zone)}
                      className="min-h-[126px] rounded-2xl bg-white/15 hover:bg-white/25 active:scale-95 border-2 border-dashed border-white/75 text-white font-black text-lg flex flex-col items-center justify-center gap-2 transition-all shadow-md"
                    >
                      <span className="text-3xl drop-shadow">⚽</span>
                      <span className="text-sm sm:text-base">{ZONE_LABEL[zone]}</span>
                      <span className="text-[10px] font-bold text-emerald-200/90">
                        {zone === 'left' ? 'الزاوية اليسرى' : zone === 'right' ? 'الزاوية اليمنى' : 'قلب المرمى'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PHASE 3: KEEPER SECRET DIVE */}
        {phase === 'KEEPER_DIVE' && kicker && keeper && (
          <div className="flex-1 flex flex-col items-center py-1">
            <ActiveTurnBanner
              label="حارس المرمى:"
              player={keeper}
              badgeText={`المسدد: ${kicker.name}`}
              accent="teal"
            />

            <div className="w-full max-w-md rounded-3xl qada-card p-5 text-center">
              <h2 className="text-xl sm:text-2xl font-black text-[#1E293B] dark:text-white mb-1">
                {keeper.name} — هتترمي فين؟ 🧤
              </h2>
              <p className="text-xs sm:text-sm font-bold text-[#64748B] dark:text-[#94A3B8] mb-4">
                توقّع {kicker.name} شاط فين وصد الكورة!
              </p>

              <div
                dir="ltr"
                className="relative rounded-2xl bg-gradient-to-b from-[#115E59] via-[#0F766E] to-[#0D9488] border-4 border-white/90 p-3.5 pt-5 shadow-[inset_0_8px_24px_rgba(0,0,0,0.45)] overflow-hidden"
              >
                <div
                  className="pointer-events-none absolute inset-0 opacity-15"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(0deg, #fff 0, #fff 1px, transparent 1px, transparent 14px), repeating-linear-gradient(90deg, #fff 0, #fff 1px, transparent 1px, transparent 14px)',
                  }}
                />
                <div className="relative grid grid-cols-3 gap-2.5">
                  {(['left', 'center', 'right'] as Zone[]).map((zone) => (
                    <button
                      key={zone}
                      type="button"
                      onClick={() => handleKeeperPick(zone)}
                      className="min-h-[126px] rounded-2xl bg-white/15 hover:bg-white/25 active:scale-95 border-2 border-dashed border-white/75 text-white font-black text-lg flex flex-col items-center justify-center gap-2 transition-all shadow-md"
                    >
                      <span className="text-3xl drop-shadow">🧤</span>
                      <span className="text-sm sm:text-base">{ZONE_LABEL[zone]}</span>
                      <span className="text-[10px] font-bold text-teal-100/90">
                        {zone === 'left' ? 'ارتمي شمال' : zone === 'right' ? 'ارتمي يمين' : 'اثبت في النص'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PHASE 4: 2-SECOND ANIMATED STADIUM SHOOTOUT */}
        {phase === 'ANIMATING' && kicker && keeper && (
          <div className="flex-1 flex flex-col items-center py-1">
            <div className="w-full max-w-md rounded-3xl qada-card p-4 relative overflow-hidden">
              <div className="text-center text-sm font-black text-[#1E293B] dark:text-white mb-2">
                {kicker.name} ⚽ ضد {keeper.name} 🧤
              </div>

              <div className="relative rounded-2xl overflow-hidden border-2 border-white/50 bg-[#0F172A] shadow-xl">
                <svg viewBox="0 0 360 245" className="w-full h-auto block">
                  <defs>
                    <linearGradient id="pen-sky" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#090F1E" />
                      <stop offset="100%" stopColor="#1E293B" />
                    </linearGradient>
                    <linearGradient id="pen-turf" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#15803D" />
                      <stop offset="100%" stopColor="#14532D" />
                    </linearGradient>
                    <linearGradient id="pen-flood" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {/* Night Sky & Stadium Crowd Stands */}
                  <rect x="0" y="0" width="360" height="58" fill="url(#pen-sky)" />
                  {/* Floodlight beams */}
                  <polygon points="36,4 0,68 92,68" fill="url(#pen-flood)" />
                  <polygon points="324,4 268,68 360,68" fill="url(#pen-flood)" />
                  <circle cx="36" cy="8" r="5" fill="#FEF08A" />
                  <circle cx="324" cy="8" r="5" fill="#FEF08A" />

                  {/* Stylized Crowd Dots */}
                  {Array.from({ length: 24 }).map((_, i) => (
                    <circle
                      key={i}
                      cx={12 + i * 14.5}
                      cy={24 + (i % 2) * 8}
                      r="3.2"
                      fill={['#F97316', '#38BDF8', '#FACC15', '#E11D48', '#A855F7'][i % 5]}
                      opacity="0.72"
                    />
                  ))}
                  {/* Stadium Advertising Board */}
                  <rect x="0" y="42" width="360" height="10" fill="#0F172A" />
                  <rect x="0" y="42" width="360" height="3" fill="#F59E0B" />
                  <rect x="0" y="50" width="360" height="3" fill="#10B981" />

                  {/* Lush Perspective Grass Stripes */}
                  <rect x="0" y="53" width="360" height="192" fill="url(#pen-turf)" />
                  {[62, 102, 146, 192].map((y, idx) => (
                    <rect
                      key={idx}
                      x="0"
                      y={y}
                      width="360"
                      height="22"
                      fill="#16A34A"
                      opacity="0.38"
                    />
                  ))}

                  {/* 18-Yard Box & Penalty Arc */}
                  <polygon
                    points="52,126 308,126 346,242 14,242"
                    fill="none"
                    stroke="rgba(255,255,255,0.48)"
                    strokeWidth="2.5"
                  />
                  <line x1="20" y1="126" x2="340" y2="126" stroke="rgba(255,255,255,0.55)" strokeWidth="2.5" />
                  <ellipse cx="180" cy="204" rx="5.5" ry="2.5" fill="#FFFFFF" />

                  {/* 3D Perspective Goal Net Frame */}
                  <g
                    style={{
                      transform:
                        animResultVisible && lastKickIsGoal ? 'scale(1.035)' : 'scale(1)',
                      transformOrigin: '180px 80px',
                      transformBox: 'view-box',
                      transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    {/* Back depth walls */}
                    <polygon points="48,36 62,48 62,126 48,126" fill="rgba(255,255,255,0.14)" />
                    <polygon points="312,36 298,48 298,126 312,126" fill="rgba(255,255,255,0.14)" />
                    <rect x="62" y="48" width="236" height="78" fill="rgba(15,23,42,0.28)" />

                    {/* Net Grid */}
                    {[78, 102, 126, 150, 174, 198, 222, 246, 270, 294].map((nx) => (
                      <line
                        key={nx}
                        x1={nx}
                        y1="38"
                        x2={nx}
                        y2="125"
                        stroke="rgba(255,255,255,0.26)"
                        strokeWidth="1.2"
                      />
                    ))}
                    {[54, 72, 90, 108].map((ny) => (
                      <line
                        key={ny}
                        x1="50"
                        y1={ny}
                        x2="310"
                        y2={ny}
                        stroke="rgba(255,255,255,0.26)"
                        strokeWidth="1.2"
                      />
                    ))}

                    {/* Outer Posts & Crossbar */}
                    <path
                      d="M48 126 V36 H312 V126"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="6.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </g>

                  {/* Animated Goalkeeper */}
                  <g
                    style={{
                      transform: animLaunched
                        ? `translate(${keeperTargetX - 180}px, ${keeperChoice === 'center' ? -10 : 6}px) rotate(${keeperTilt}deg)`
                        : 'translate(0px, 0px) rotate(0deg)',
                      transformOrigin: '180px 106px',
                      transformBox: 'view-box',
                      transition: 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    {/* Keeper Shadow */}
                    <ellipse cx="180" cy="128" rx="18" ry="4" fill="rgba(0,0,0,0.35)" />
                    {/* Shorts & Legs */}
                    <rect x="169" y="114" width="9" height="14" rx="3" fill="#0F172A" />
                    <rect x="182" y="114" width="9" height="14" rx="3" fill="#0F172A" />
                    {/* Keeper Jersey */}
                    <rect x="165" y="86" width="30" height="31" rx="8" fill="#F59E0B" stroke="#0F172A" strokeWidth="2.2" />
                    <line x1="180" y1="88" x2="180" y2="115" stroke="#B45309" strokeWidth="2" />
                    {/* Keeper Head */}
                    <circle cx="180" cy="75" r="10.5" fill="#FDE68A" stroke="#0F172A" strokeWidth="2.2" />
                    <path d="M170 72 C172 64 188 64 190 72" fill="#0F172A" />
                    {/* Keeper Gloves Outstretched */}
                    <line x1="166" y1="93" x2="142" y2="82" stroke="#F59E0B" strokeWidth="6" strokeLinecap="round" />
                    <line x1="194" y1="93" x2="218" y2="82" stroke="#F59E0B" strokeWidth="6" strokeLinecap="round" />
                    <circle cx="140" cy="80" r="7.5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
                    <circle cx="220" cy="80" r="7.5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
                  </g>

                  {/* Motion Streak Trail behind Shot */}
                  {animLaunched && (
                    <line
                      x1="180"
                      y1="204"
                      x2={ballFinalX}
                      y2={ballFinalY}
                      stroke={lastKickIsGoal ? '#FDE047' : '#38BDF8'}
                      strokeWidth="4"
                      strokeDasharray="6 6"
                      opacity="0.45"
                    />
                  )}

                  {/* Kicker Silhouette at bottom executing run-up */}
                  <g
                    style={{
                      transform: animLaunched ? 'translate(10px, -8px) scale(0.95)' : 'translate(-12px, 6px)',
                      transformOrigin: '154px 218px',
                      transformBox: 'view-box',
                      transition: 'transform 320ms ease-out',
                    }}
                  >
                    <ellipse cx="154" cy="236" rx="14" ry="3.5" fill="rgba(0,0,0,0.35)" />
                    <rect x="144" y="198" width="20" height="24" rx="6" fill="#E11D48" stroke="#0F172A" strokeWidth="2" />
                    <circle cx="154" cy="189" r="8" fill="#FDE68A" stroke="#0F172A" strokeWidth="2" />
                    <line x1="150" y1="221" x2="146" y2="235" stroke="#0F172A" strokeWidth="5" strokeLinecap="round" />
                    <line x1="159" y1="221" x2="168" y2="229" stroke="#0F172A" strokeWidth="5" strokeLinecap="round" />
                  </g>

                  {/* Animated Soccer Ball */}
                  <g
                    style={{
                      transform: animLaunched
                        ? `translate(${ballFinalX - 180}px, ${ballFinalY - 204}px) scale(0.68) rotate(540deg)`
                        : 'translate(0px, 0px) scale(1) rotate(0deg)',
                      transformOrigin: '180px 204px',
                      transformBox: 'view-box',
                      transition: animResultVisible && !lastKickIsGoal
                        ? 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)'
                        : 'transform 760ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  >
                    <circle cx="180" cy="204" r="14" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
                    <polygon points="180,197 186,201 184,209 176,209 174,201" fill="#0F172A" />
                    <line x1="180" y1="190" x2="180" y2="197" stroke="#0F172A" strokeWidth="1.8" />
                    <line x1="167" y1="201" x2="174" y2="201" stroke="#0F172A" strokeWidth="1.8" />
                    <line x1="193" y1="201" x2="186" y2="201" stroke="#0F172A" strokeWidth="1.8" />
                  </g>
                </svg>

                {/* Outcome Overlay Banner */}
                {animResultVisible && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
                    <div
                      className={`animate-score-pop rounded-2xl px-6 py-3 border-2 border-white shadow-2xl text-white text-2xl sm:text-3xl font-black ${
                        lastKickIsGoal ? 'bg-[#10B981]' : 'bg-[#E11D48]'
                      }`}
                    >
                      {lastKickIsGoal ? 'جووول! ⚽🔥' : 'صدّها الحارس! 🧤'}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PHASE 5: MATCH RESULT */}
        {phase === 'MATCH_RESULT' && playerA && playerB && (
          <div className="flex-1 flex flex-col items-center justify-center py-4 text-center">
            <div className="w-full max-w-md rounded-3xl qada-card p-6 mb-6 animate-reveal-3s">
              <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-[#FFFBEB] dark:bg-amber-950/50 border-2 border-[#FDE68A] dark:border-amber-700 flex items-center justify-center text-[#D97706]">
                <Trophy className="w-9 h-9" />
              </div>

              <h2 className="text-2xl font-black text-[#1E293B] dark:text-white mb-1">
                {winnerPlayer ? `بطل ضربات الجزاء: ${winnerPlayer.name}! 🏆` : 'انتهت المواجهة!'}
              </h2>
              <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] mb-5 tabular-nums">
                النتيجة النهائية: {playerA.name} ({scoreA}) - ({scoreB}) {playerB.name}
              </p>

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="rounded-2xl bg-[#FFF9F0] dark:bg-[#0F172A] border border-[#E7DEC8] dark:border-[#334155] p-3 flex flex-col items-center gap-1.5">
                  <PlayerAvatar avatarId={playerA.avatarId} name={playerA.name} size="md" />
                  <span className="text-sm font-black text-[#1E293B] dark:text-white">
                    {playerA.name}
                  </span>
                  <span className="text-xl font-black text-[#059669] dark:text-emerald-400 tabular-nums">
                    {scoreA} أهداف
                  </span>
                </div>

                <div className="rounded-2xl bg-[#FFF9F0] dark:bg-[#0F172A] border border-[#E7DEC8] dark:border-[#334155] p-3 flex flex-col items-center gap-1.5">
                  <PlayerAvatar avatarId={playerB.avatarId} name={playerB.name} size="md" />
                  <span className="text-sm font-black text-[#1E293B] dark:text-white">
                    {playerB.name}
                  </span>
                  <span className="text-xl font-black text-[#059669] dark:text-emerald-400 tabular-nums">
                    {scoreB} أهداف
                  </span>
                </div>
              </div>

              {winnerPlayer && (
                <div className="text-xs font-black text-[#059669] dark:text-emerald-400">
                  {winnerPlayer.name} كسب +100 نقطة!
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={guard(() => {
                soundManager.play('next');
                setPhase('LEADERBOARD');
              })}
              className="w-full max-w-[260px] min-h-[54px] rounded-2xl bakasa-btn-green text-white text-xl font-black transition-transform"
            >
              عرض الترتيب العام
            </button>
          </div>
        )}

        {/* PHASE 6: LEADERBOARD */}
        {phase === 'LEADERBOARD' && (
          <LeaderboardScreen
            players={players}
            deltas={roundDeltas}
            summaryHeadline={
              winnerPlayer
                ? `فوز ${winnerPlayer.name} بضربات الجزاء (${scoreA} - ${scoreB}) ⚽`
                : 'مواجهة ضربات الجزاء ⚽'
            }
            isTournamentMode={Boolean(onTournamentFinish)}
            onNewRound={() => setPhase('READY')}
            onFinishGame={() => {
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
        title="متأكد إنك عايز تخرج من اللعبة؟"
        message="مباراة ضربات الجزاء لسه شغالة، لو خرجت دلوقتي النتيجة هتتلغي."
        confirmLabel="نعم، اخرج"
        cancelLabel="كمل لعب"
        onConfirm={() => {
          clearAnimTimers();
          setShowExitConfirm(false);
          onExitToHub();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
};
