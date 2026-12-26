import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Lock, Users } from 'lucide-react';
import { BANNER_COLOR_CLASSES, HUB_GAMES } from '../data/gameData';
import { useTapGuard } from '../hooks/useAntiDoubleTap';
import { GameId, Player } from '../types/game';
import { formatNumber } from '../utils/formatNumber';
import { soundManager, triggerHaptic } from '../utils/soundManager';
import { BannerThumb } from './BannerThumb';
import { PWAInstallButton } from './PWAInstallButton';
import { PlayerAvatar } from './PlayerAvatar';
import { RichDiceIcon } from './RichGameIcons';
import { TopBar } from './TopBar';

interface MainHubScreenProps {
  players: Player[];
  onSelectGame: (gameId: GameId) => void;
  onEditPlayers: () => void;
}

/** One-line meta per game: players · duration · type (design-system P0). */
const GAME_META: Partial<Record<GameId, string>> = {
  spy: '2–20 لاعب · ~5 دقايق · تخمين',
  bomb_questions: '2–20 لاعب · سريع · أسئلة',
  bomb_classic: '2–20 لاعب · سريع · كلمات',
  headsup: '2–20 لاعب · ~2 دقيقة · تمثيل',
  zoom: '2–20 لاعب · 18 ثانية · تخمين صورة',
  general_charades: 'فرق · ~دقيقة · وصف',
  general_three: '2–20 لاعب · 12 ثانية · سرعة',
  draw: '2–20 لاعب · 15 ثانية · رسم',
  forger: '3–20 لاعب · ~5 دقايق · رسم وخداع',
  one_in_million: '2–20 لاعب · ~3 دقايق · ندرة',
  court: '2–20 لاعب · على راحتكم · صراحة',
  buzzer_quiz: '2–8 لاعبين · سريع · أسئلة',
  skrew: '2–8 لاعبين · ~10 دقايق · ورق',
  basra: '2–4 لاعبين · ~10 دقايق · ورق',
  bank_el_hazz: '2–6 لاعبين · طويلة · لوحة',
};

const ROSTER_VISIBLE = 6;

export const MainHubScreen: React.FC<MainHubScreenProps> = ({
  players,
  onSelectGame,
  onEditPlayers,
}) => {
  const guard = useTapGuard(400);
  const [comingSoonToast, setComingSoonToast] = useState<string | null>(null);
  const [rouletteId, setRouletteId] = useState<GameId | null>(null);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const spinTimersRef = useRef<number[]>([]);

  useEffect(() => {
    if (!comingSoonToast) return;
    const timer = window.setTimeout(() => setComingSoonToast(null), 2200);
    return () => window.clearTimeout(timer);
  }, [comingSoonToast]);

  useEffect(() => {
    return () => {
      spinTimersRef.current.forEach((id) => window.clearTimeout(id));
      spinTimersRef.current = [];
    };
  }, []);

  const BOARD_CARD_IDS: GameId[] = ['skrew', 'basra', 'bank_el_hazz'];
  const [activeCategory, setActiveCategory] = useState<'party' | 'board'>('party');

  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);
  const leader = sortedPlayers[0];
  const rosterShown = sortedPlayers.slice(0, ROSTER_VISIBLE);
  const rosterOverflow = sortedPlayers.length - rosterShown.length;
  const fastPartyGames = HUB_GAMES.filter((g) => !BOARD_CARD_IDS.includes(g.id));
  const boardCardGames = HUB_GAMES.filter((g) => BOARD_CARD_IDS.includes(g.id));
  const displayedGames = activeCategory === 'party' ? fastPartyGames : boardCardGames;
  const activeGames = displayedGames.filter((g) => g.active);

  const handleCardTap = guard((gameId: GameId, active: boolean, title: string) => {
    if (isSpinning) return;
    soundManager.unlock();
    if (!active) {
      soundManager.play('error');
      setComingSoonToast(`لعبة "${title}" جاية في التحديث الجاي!`);
      return;
    }
    soundManager.play('next');
    onSelectGame(gameId);
  });

  const handleRandomPick = guard(() => {
    if (isSpinning || activeGames.length === 0) return;
    soundManager.unlock();
    setIsSpinning(true);

    spinTimersRef.current.forEach((id) => window.clearTimeout(id));
    spinTimersRef.current = [];

    const finalGame = activeGames[Math.floor(Math.random() * activeGames.length)];
    const steps = 8;
    let delay = 0;

    for (let i = 0; i < steps; i++) {
      const interval = 75 + i * 24;
      delay += interval;
      const isLast = i === steps - 1;
      const candidate = isLast
        ? finalGame
        : activeGames[(i + Math.floor(Math.random() * activeGames.length)) % activeGames.length];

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
        title="تلعبوا إيه؟"
        exitVariant="back"
        exitLabel="رجوع"
        showSettingsButton
        onExit={onEditPlayers}
      />

      <main className="flex-1 w-full max-w-xl mx-auto qada-safe-x qada-safe-bottom pt-2 flex flex-col">
        {/* Roster: avatar stack +N overflow, leader, edit */}
        <section aria-label="الشلة الحالية" className="mb-4 rounded-[var(--qada-radius-xl)] qada-card p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="qada-text-caption font-black text-[var(--qada-ink)] dark:text-[var(--qada-on-navy)] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[var(--qada-accent-party)]" />
              <span className="tabular-nums">
                الشلة الحالية (<bdi>{formatNumber(players.length)}</bdi> لاعبين)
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
                <span className="block truncate tabular-nums text-[#D94E30] dark:text-[#FB7185] font-black">
                  المتصدر: <bdi>{leader.name}</bdi> · {formatNumber(leader.score)} نقطة
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Random picker: secondary navy, gold stays for the primary action */}
        <button
          type="button"
          disabled={isSpinning}
          onClick={handleRandomPick}
          className="mb-4 w-full min-h-[var(--qada-touch-lg)] qada-btn-secondary qada-spring-card px-4 py-3 flex items-center justify-center gap-2.5 font-black qada-text-body disabled:opacity-85"
        >
          <RichDiceIcon className={`w-6 h-6 shrink-0 ${isSpinning ? 'animate-spin' : ''}`} />
          <span>{isSpinning ? 'بنختار لكم لعبة...' : '🎲 فاجئنا! (اختيار عشوائي)'}</span>
        </button>

        {/* Category tabs */}
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-[var(--qada-radius-lg)] qada-card p-1.5" role="tablist" aria-label="نوع الألعاب">
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'party'}
            onClick={() => {
              if (isSpinning) return;
              soundManager.play('click');
              setActiveCategory('party');
            }}
            className={`min-h-[var(--qada-touch)] rounded-[var(--qada-radius-sm)] px-2.5 py-2 qada-text-caption font-black flex items-center justify-center gap-1.5 ${
              activeCategory === 'party'
                ? 'bg-[var(--qada-navy-800)] text-[var(--qada-on-navy)] shadow-[inset_0_-3px_0_var(--qada-accent-party)]'
                : 'text-[var(--qada-ink-muted)] dark:text-[var(--qada-on-navy-muted)]'
            }`}
          >
            <span>ألعاب القعدة السريعة</span>
            <span className="tabular-nums">({formatNumber(fastPartyGames.length)})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'board'}
            onClick={() => {
              if (isSpinning) return;
              soundManager.play('click');
              setActiveCategory('board');
            }}
            className={`min-h-[var(--qada-touch)] rounded-[var(--qada-radius-sm)] px-2.5 py-2 qada-text-caption font-black flex items-center justify-center gap-1.5 ${
              activeCategory === 'board'
                ? 'bg-[var(--qada-navy-800)] text-[var(--qada-on-navy)] shadow-[inset_0_-3px_0_var(--qada-accent-board)]'
                : 'text-[var(--qada-ink-muted)] dark:text-[var(--qada-on-navy-muted)]'
            }`}
          >
            <span>ألعاب الورق واللوحة 🃏</span>
            <span className="tabular-nums">({formatNumber(boardCardGames.length)})</span>
          </button>
        </div>

        {/* Unified game cards: same anatomy in every hub */}
        <div className="grid grid-cols-2 gap-3.5">
          {displayedGames.map((game, idx) => {
            const accent = BANNER_COLOR_CLASSES[game.color].hex;
            const isHighlighted = rouletteId === game.id;
            const isBoardSection = activeCategory === 'board';
            const isFeatured =
              isBoardSection ||
              idx === 0 ||
              (displayedGames.length > 2 &&
                idx === displayedGames.length - 1 &&
                (displayedGames.length - 1) % 2 === 1);
            const meta = GAME_META[game.id];

            return (
              <div key={game.id} className={isFeatured ? 'col-span-2' : 'h-full'}>
                <button
                  type="button"
                  onClick={() => handleCardTap(game.id, game.active, game.title)}
                  style={{ '--qada-accent': accent } as React.CSSProperties}
                  className={`group qada-game-card qada-spring-card ${
                    isFeatured
                      ? 'min-h-[104px] px-5 py-4 flex items-center justify-between gap-3'
                      : 'min-h-[184px] p-4 flex flex-col justify-between gap-2.5'
                  } ${!game.active ? 'opacity-80' : ''} ${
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
                        <BannerThumb type={game.id} locked={!game.active} floatDelay={idx * 0.35} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="qada-game-card__title">{game.title}</span>
                            {!game.active && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-white/15 border border-white/25 px-2 py-0.5 qada-text-caption font-black shrink-0">
                                <Lock className="w-3.5 h-3.5" />
                                قريباً
                              </span>
                            )}
                          </div>
                          <p className="qada-game-card__desc mt-0.5" title={game.subtitle}>
                            {game.subtitle}
                          </p>
                          {meta && (
                            <span className="qada-game-card__meta tabular-nums mt-1.5" title={meta}>
                              {meta}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="relative shrink-0 text-white/90 transition-transform group-hover:-translate-x-1">
                        {game.active ? <ChevronLeft className="w-6 h-6" /> : <Lock className="w-5 h-5 text-white/70" />}
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="relative flex items-start justify-between gap-2 w-full">
                        <BannerThumb type={game.id} locked={!game.active} floatDelay={idx * 0.35} />
                        <span className="shrink-0 text-white/90 mt-1 transition-transform group-hover:-translate-x-1">
                          {game.active ? <ChevronLeft className="w-5 h-5" /> : <Lock className="w-4 h-4 text-white/70" />}
                        </span>
                      </div>
                      <div className="relative w-full min-w-0">
                        <div className="qada-game-card__title">{game.title}</div>
                        <p className="qada-game-card__desc mt-1" title={game.subtitle}>
                          {game.subtitle}
                        </p>
                        {meta && (
                          <span className="qada-game-card__meta tabular-nums mt-1.5" title={meta}>
                            {meta}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex justify-center">
          <div className="w-full max-w-[260px]">
            <PWAInstallButton />
          </div>
        </div>

        {comingSoonToast && (
          <div
            role="status"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-[var(--qada-navy-800)] border-2 border-[var(--qada-navy-700)] px-5 py-3 qada-text-caption font-black text-[var(--qada-ink)] dark:text-[var(--qada-on-navy)] shadow-xl text-center"
          >
            {comingSoonToast}
          </div>
        )}
      </main>
    </div>
  );
};
