import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Trophy, Users } from 'lucide-react';
import { FOOTBALL_GAMES, FootballGlobalSettings } from '../../data/footballData';
import { BANNER_COLOR_CLASSES } from '../../data/gameData';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
import { FootballGameId, Player } from '../../types/game';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { formatNumber } from '../../utils/formatNumber';
import { PlayerAvatar } from '../PlayerAvatar';
import {
  RichDiceIcon,
  RichFootballGameIcon,
  RichFootballHubIcon,
  RichIconBadge,
} from '../RichGameIcons';
import { TopBar } from '../TopBar';
import { FootballSettingsBar } from './FootballSettingsBar';

interface FootballHubScreenProps {
  players: Player[];
  settings: FootballGlobalSettings;
  onChangeSettings: (next: FootballGlobalSettings) => void;
  onSelectGame: (gameId: FootballGameId) => void;
  onEditPlayers: () => void;
  onBackToHome: () => void;
}

const ROSTER_VISIBLE = 6;

function getFootballToneGradient(id: FootballGameId): string {
  switch (id) {
    case 'football_spy':
      return 'from-[#4c1d95] via-[#9d174d] to-[#be185d]';
    case 'football_password':
      return 'from-[#78350f] via-[#d97706] to-[#f59e0b]';
    case 'football_chain':
      return 'from-[#1e3a8a] via-[#2563eb] to-[#38bdf8]';
    case 'football_three':
      return 'from-[#065f46] via-[#10b981] to-[#34d399]';
    case 'football_charades':
      return 'from-[#831843] via-[#db2777] to-[#f472b6]';
    case 'football_penalty':
      return 'from-[#064e3b] via-[#16a34a] to-[#22c55e]';
    case 'football_auction':
      return 'from-[#9a3412] via-[#ea580c] to-[#f97316]';
    case 'football_tictactoe':
      return 'from-[#312e81] via-[#4f46e5] to-[#6366f1]';
  }
}

export const FootballHubScreen: React.FC<FootballHubScreenProps> = ({
  players,
  settings,
  onChangeSettings,
  onSelectGame,
  onEditPlayers,
  onBackToHome,
}) => {
  const guard = useTapGuard(400);
  const [rouletteId, setRouletteId] = useState<FootballGameId | null>(null);
  const [isSpinning, setIsSpinning] = useState(false);
  const spinTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      spinTimersRef.current.forEach((id) => window.clearTimeout(id));
      spinTimersRef.current = [];
    };
  }, []);

  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);
  const leader = sortedPlayers[0];
  const rosterShown = sortedPlayers.slice(0, ROSTER_VISIBLE);
  const rosterOverflow = sortedPlayers.length - rosterShown.length;

  const handleCardTap = guard((gameId: FootballGameId) => {
    if (isSpinning) return;
    soundManager.unlock();
    soundManager.play('next');
    onSelectGame(gameId);
  });

  const handleRandomPick = guard(() => {
    if (isSpinning || FOOTBALL_GAMES.length === 0) return;
    soundManager.unlock();
    setIsSpinning(true);

    spinTimersRef.current.forEach((id) => window.clearTimeout(id));
    spinTimersRef.current = [];

    const finalGame = FOOTBALL_GAMES[Math.floor(Math.random() * FOOTBALL_GAMES.length)];
    const steps = 8;
    let delay = 0;

    for (let i = 0; i < steps; i++) {
      const interval = 75 + i * 24;
      delay += interval;
      const isLast = i === steps - 1;
      const candidate = isLast
        ? finalGame
        : FOOTBALL_GAMES[(i + Math.floor(Math.random() * FOOTBALL_GAMES.length)) % FOOTBALL_GAMES.length];

      const t = window.setTimeout(() => {
        setRouletteId(candidate.id);
        if (isLast) {
          soundManager.play('victory');
          triggerHaptic(25);
        } else {
          soundManager.play('tick', i / steps);
        }
      }, delay);
      spinTimersRef.current.push(t);
    }

    const launchTimer = window.setTimeout(() => {
      setIsSpinning(false);
      setRouletteId(null);
      onSelectGame(finalGame.id);
    }, delay + 340);
    spinTimersRef.current.push(launchTimer);
  });

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <TopBar
        title="قعدة اللاعيبة ⚽"
        exitVariant="back"
        exitLabel="رجوع"
        showSettingsButton
        onExit={onBackToHome}
      />

      <main className="flex-1 w-full max-w-xl mx-auto qada-safe-x qada-safe-bottom pt-2 flex flex-col">
        {/* Stadium hero: navy surface, football accent, faint pitch lines */}
        <section
          className="qada-game-card mb-4 p-5 h-auto"
          style={{ '--qada-accent': 'var(--qada-accent-football)' } as React.CSSProperties}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 360 120"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-15"
            preserveAspectRatio="none"
          >
            <rect x="8" y="8" width="344" height="104" rx="14" fill="none" stroke="white" strokeWidth="2.5" />
            <line x1="180" y1="8" x2="180" y2="112" stroke="white" strokeWidth="2" />
            <circle cx="180" cy="60" r="26" fill="none" stroke="white" strokeWidth="2" />
            <rect x="8" y="34" width="36" height="52" fill="none" stroke="white" strokeWidth="2" />
            <rect x="316" y="34" width="36" height="52" fill="none" stroke="white" strokeWidth="2" />
          </svg>

          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-[var(--qada-accent-football)] shrink-0" />
                <h2 className="qada-text-title font-black">ملعب الشلة الكروي</h2>
              </div>
              <p className="qada-text-caption font-bold text-[var(--qada-on-navy-muted)] mt-1 tabular-nums">
                <bdi>{formatNumber(FOOTBALL_GAMES.length)}</bdi> تحديات كورة جماعية بتشتغل 100% أوفلاين بنفس أسماء الشلة
              </p>
            </div>
            <RichIconBadge tone="emerald" size="md" floatDelay={0.2}>
              <RichFootballHubIcon className="w-8 h-8" />
            </RichIconBadge>
          </div>
        </section>

        {/* Roster: avatar stack +N overflow, leader, edit */}
        <section aria-label="اللاعبون المشاركون" className="mb-4 rounded-[var(--qada-radius-xl)] qada-card p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="qada-text-caption font-black text-[var(--qada-ink)] dark:text-[var(--qada-on-navy)] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[var(--qada-accent-football)]" />
              <span className="tabular-nums">
                التشكيلة الحالية (<bdi>{formatNumber(players.length)}</bdi> لاعبين)
              </span>
            </span>
            <button
              type="button"
              onClick={guard(() => {
                soundManager.play('click');
                onEditPlayers();
              })}
              className="qada-touch px-3 rounded-[var(--qada-radius-sm)] qada-text-caption font-black text-[#0F766E] dark:text-[#34D399] bg-[#F0FDFA] dark:bg-teal-950/50 border border-[#99F6E4] dark:border-teal-800"
            >
              تعديل اللاعبين
            </button>
          </div>

          <div className="flex items-center gap-3 min-w-0">
            <div
              className="qada-roster-stack shrink-0"
              role="img"
              aria-label={sortedPlayers.map((p) => p.name).join('، ')}
            >
              {rosterShown.map((player) => (
                <span key={player.id} title={`${player.name} · ${formatNumber(player.score)} نقطة`}>
                  <PlayerAvatar avatarId={player.avatarId} name={player.name} size="sm" />
                </span>
              ))}
              {rosterOverflow > 0 && (
                <span
                  className="qada-roster-overflow tabular-nums"
                  title={sortedPlayers.slice(ROSTER_VISIBLE).map((p) => p.name).join('، ')}
                >
                  +{formatNumber(rosterOverflow)}
                </span>
              )}
            </div>
            <div className="min-w-0 qada-text-caption font-bold text-[var(--qada-ink-muted)] dark:text-[var(--qada-on-navy-muted)]">
              <span className="block truncate" title={sortedPlayers.map((p) => p.name).join('، ')}>
                {sortedPlayers.map((p) => p.name).join(' · ')}
              </span>
              {leader && leader.score > 0 && (
                <span className="block truncate tabular-nums text-[#059669] dark:text-[#34D399] font-black">
                  المتصدر: <bdi>{leader.name}</bdi> · {formatNumber(leader.score)} نقطة
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Global Football Scope & Timing Settings */}
        <section className="mb-4">
          <FootballSettingsBar
            title="إعدادات قعدة اللاعيبة العامة ⚙️"
            settings={settings}
            onChange={onChangeSettings}
            roundOptions={[1, 2, 3, 5, 7]}
            secondsOptions={[10, 15, 20, 30, 45]}
          />
        </section>

        {/* Random picker: secondary navy */}
        <button
          type="button"
          disabled={isSpinning}
          onClick={handleRandomPick}
          className="mb-4 w-full min-h-[var(--qada-touch-lg)] qada-btn-secondary qada-spring-card px-4 py-3 flex items-center justify-center gap-2.5 font-black qada-text-body disabled:opacity-85"
        >
          <RichDiceIcon className={`w-6 h-6 shrink-0 ${isSpinning ? 'animate-spin' : ''}`} />
          <span>{isSpinning ? 'بنختار تحدي كروي...' : '🎲 فاجئنا! (تحدي كروي عشوائي)'}</span>
        </button>

        {/* Unified game cards: same anatomy in every hub */}
        <div className="grid grid-cols-2 gap-3.5">
          {FOOTBALL_GAMES.map((game, idx) => {
            const accent = BANNER_COLOR_CLASSES[game.color].hex;
            const isHighlighted = rouletteId === game.id;
            const isFeatured = idx === 0 || idx === FOOTBALL_GAMES.length - 1;
            const meta = `${formatNumber(players.length)} لاعبين · ${game.badgeText} · كورة`;
            return (
              <div key={game.id} className={isFeatured ? 'col-span-2' : 'h-full'}>
                <button
                  type="button"
                  onClick={() => handleCardTap(game.id)}
                  style={{ '--qada-accent': accent } as React.CSSProperties}
                  className={`group qada-game-card qada-spring-card ${
                    isFeatured
                      ? 'min-h-[104px] px-5 py-4 flex items-center justify-between gap-3'
                      : 'min-h-[184px] p-4 flex flex-col justify-between gap-2.5'
                  } ${
                    isHighlighted
                      ? 'ring-4 ring-[var(--qada-gold)] scale-[1.02] brightness-110'
                      : isSpinning
                        ? 'opacity-65'
                        : ''
                  }`}
                >
                  {isFeatured ? (
                    <>
                      <div className="relative flex items-center gap-3.5 min-w-0 flex-1">
                        <RichIconBadge
                          gradientClass={getFootballToneGradient(game.id)}
                          size="lg"
                          floatDelay={idx * 0.35}
                        >
                          <RichFootballGameIcon id={game.id} className="w-10 h-10" />
                        </RichIconBadge>
                        <div className="min-w-0 flex-1">
                          <div className="qada-game-card__title">{game.title}</div>
                          <p className="qada-game-card__desc mt-0.5" title={game.subtitle}>
                            {game.subtitle}
                          </p>
                          <span className="qada-game-card__meta tabular-nums mt-1.5" title={meta}>
                            {meta}
                          </span>
                        </div>
                      </div>
                      <ChevronLeft className="relative w-6 h-6 text-white/90 shrink-0 transition-transform group-hover:-translate-x-1" />
                    </>
                  ) : (
                    <>
                      <div className="relative flex items-start justify-between gap-2 w-full">
                        <RichIconBadge
                          gradientClass={getFootballToneGradient(game.id)}
                          size="md"
                          floatDelay={idx * 0.3}
                        >
                          <RichFootballGameIcon id={game.id} className="w-8 h-8" />
                        </RichIconBadge>
                        <ChevronLeft className="w-5 h-5 text-white/90 shrink-0 mt-1 transition-transform group-hover:-translate-x-1" />
                      </div>
                      <div className="relative w-full min-w-0">
                        <div className="qada-game-card__title">{game.title}</div>
                        <p className="qada-game-card__desc mt-1" title={game.subtitle}>
                          {game.subtitle}
                        </p>
                        <span className="qada-game-card__meta tabular-nums mt-1.5" title={meta}>
                          {meta}
                        </span>
                      </div>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
};
