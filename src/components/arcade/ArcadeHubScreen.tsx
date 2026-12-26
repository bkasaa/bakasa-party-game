import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Users } from 'lucide-react';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
import { ARCADE_COLORS, ArcadePlayer } from '../../types/arcade';
import { ArcadeGameId } from '../../types/game';
import { formatNumber } from '../../utils/formatNumber';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { GameThumb } from '../GameThumb';
import { RichArcadeGameIcon, RichDiceIcon, RichIconBadge } from '../RichGameIcons';
import { TopBar } from '../TopBar';

interface ArcadeHubScreenProps {
  players: ArcadePlayer[];
  onSelectGame: (gameId: ArcadeGameId) => void;
  onEditPlayers: () => void;
}

import { ARCADE_GAMES, ArcadeGameCard } from '../../data/arcadeGames';

export { ARCADE_GAMES };
export type { ArcadeGameCard } from '../../data/arcadeGames';

const ROSTER_VISIBLE = 6;

/** Category accent for a card, taken from its existing banner color. */
function accentOf(game: ArcadeGameCard): string {
  return game.bgClass.match(/#[0-9A-Fa-f]{6}/)?.[0] ?? '#14B8A6';
}

function renderArcadeThumb(game: ArcadeGameCard, idx: number, size: 'md' | 'lg') {
  return (
    <GameThumb gameId={game.id} size={size} floatDelay={(idx % 5) * 0.35}>
      <RichIconBadge gradientClass={game.thumbGradient} size={size} floatDelay={(idx % 5) * 0.35}>
        <RichArcadeGameIcon id={game.id} className={size === 'lg' ? 'w-10 h-10' : 'w-8 h-8'} />
      </RichIconBadge>
    </GameThumb>
  );
}

export const ArcadeHubScreen: React.FC<ArcadeHubScreenProps> = ({
  players,
  onSelectGame,
  onEditPlayers,
}) => {
  const guard = useTapGuard(400);
  const [rouletteId, setRouletteId] = useState<ArcadeGameId | null>(null);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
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

  const handleRandomPick = guard(() => {
    if (isSpinning || ARCADE_GAMES.length === 0) return;
    soundManager.unlock();
    setIsSpinning(true);

    spinTimersRef.current.forEach((id) => window.clearTimeout(id));
    spinTimersRef.current = [];

    const finalGame = ARCADE_GAMES[Math.floor(Math.random() * ARCADE_GAMES.length)];
    const steps = 9;
    let delay = 0;

    for (let i = 0; i < steps; i++) {
      const interval = 70 + i * 22;
      delay += interval;
      const isLast = i === steps - 1;
      const candidate = isLast
        ? finalGame
        : ARCADE_GAMES[(i + Math.floor(Math.random() * ARCADE_GAMES.length)) % ARCADE_GAMES.length];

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
        title="تحدي الشاشة 2D"
        exitVariant="back"
        exitLabel="رجوع"
        showSettingsButton
        onExit={onEditPlayers}
      />

      <main className="flex-1 w-full max-w-xl mx-auto qada-safe-x qada-safe-bottom pt-2 flex flex-col">
        {/* Roster: colored initial avatars +N overflow, leader, edit */}
        <section aria-label="لاعبين تحدي الشاشة" className="mb-4 rounded-[var(--qada-radius-xl)] qada-card p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="qada-text-caption font-black text-[var(--qada-ink)] dark:text-[var(--qada-on-navy)] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[var(--qada-accent-arcade)]" />
              <span className="tabular-nums">
                التحدي الحالي (<bdi>{formatNumber(players.length)}</bdi> لاعبين)
              </span>
            </span>
            <button
              type="button"
              onClick={guard(() => {
                soundManager.play('click');
                onEditPlayers();
              })}
              className="qada-touch px-3 rounded-[var(--qada-radius-sm)] qada-text-caption font-black text-[#0D9488] dark:text-[#2DD4BF] bg-[#F0FDFA] dark:bg-teal-950/50 border border-[#99F6E4] dark:border-teal-800"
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
                <span
                  key={player.id}
                  title={`${player.name} · ${formatNumber(player.score)} نقطة`}
                  style={{ backgroundColor: ARCADE_COLORS[player.colorId].hex }}
                  className="w-10 h-10 rounded-full border-[2.5px] border-[var(--qada-navy-900)] shadow-md flex items-center justify-center text-white qada-text-caption font-black shrink-0"
                >
                  {player.name.trim().charAt(0) || '؟'}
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
                <span className="block truncate tabular-nums text-[#D94E30] dark:text-[#FB7185] font-black">
                  المتصدر: <bdi>{leader.name}</bdi> · {formatNumber(leader.score)} نقطة
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Random picker: secondary navy */}
        <button
          type="button"
          disabled={isSpinning}
          onClick={handleRandomPick}
          className="mb-4 w-full min-h-[var(--qada-touch-lg)] qada-btn-secondary qada-spring-card px-4 py-3 flex items-center justify-center gap-2.5 font-black qada-text-body disabled:opacity-85"
        >
          <RichDiceIcon className={`w-6 h-6 shrink-0 ${isSpinning ? 'animate-spin' : ''}`} />
          <span>{isSpinning ? 'بنختار تحدي عشوائي...' : '🎲 فاجئنا! (اختيار عشوائي)'}</span>
        </button>

        {/* Unified game cards: same anatomy in every hub */}
        <div className="grid grid-cols-2 gap-3.5">
          {ARCADE_GAMES.map((game, idx) => {
            const isHighlighted = rouletteId === game.id;
            const isFeatured = game.id === 'khlawis' || game.id === 'stickman';
            return (
              <div key={game.id} className={isFeatured ? 'col-span-2' : 'h-full'}>
                <button
                  type="button"
                  onClick={guard(() => {
                    if (isSpinning) return;
                    soundManager.unlock();
                    soundManager.play('next');
                    triggerHaptic(15);
                    onSelectGame(game.id);
                  })}
                  style={
                    {
                      animationDelay: `${Math.min(idx, 8) * 40}ms`,
                      '--qada-accent': accentOf(game),
                    } as React.CSSProperties
                  }
                  className={`group qada-game-card qada-spring-card animate-stagger-in ${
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
                        {renderArcadeThumb(game, idx, 'lg')}
                        <div className="min-w-0 flex-1">
                          <div className="qada-game-card__title">{game.title}</div>
                          <p className="qada-game-card__desc mt-0.5" title={game.subtitle}>
                            {game.subtitle}
                          </p>
                          <span className="qada-game-card__meta tabular-nums mt-1.5" title={game.badgeText}>
                            {game.badgeText}
                          </span>
                        </div>
                      </div>
                      <ChevronLeft className="relative w-6 h-6 text-white/90 shrink-0 transition-transform group-hover:-translate-x-1" />
                    </>
                  ) : (
                    <>
                      <div className="relative flex items-start justify-between gap-2 w-full">
                        {renderArcadeThumb(game, idx, 'md')}
                        <ChevronLeft className="w-5 h-5 text-white/90 shrink-0 mt-1 transition-transform group-hover:-translate-x-1" />
                      </div>
                      <div className="relative w-full min-w-0">
                        <div className="qada-game-card__title">{game.title}</div>
                        <p className="qada-game-card__desc mt-1" title={game.subtitle}>
                          {game.subtitle}
                        </p>
                        <span className="qada-game-card__meta tabular-nums mt-1.5" title={game.badgeText}>
                          {game.badgeText}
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
