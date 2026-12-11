import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Users } from 'lucide-react';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
import { ARCADE_COLORS, ArcadePlayer } from '../../types/arcade';
import { ArcadeGameId } from '../../types/game';
import { formatNumber } from '../../utils/formatNumber';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { CardWatermark } from '../CardWatermark';
import { RichArcadeGameIcon, RichDiceIcon, RichIconBadge } from '../RichGameIcons';
import { TopBar } from '../TopBar';

interface ArcadeHubScreenProps {
  players: ArcadePlayer[];
  onSelectGame: (gameId: ArcadeGameId) => void;
  onEditPlayers: () => void;
}

export interface ArcadeGameCard {
  id: ArcadeGameId;
  title: string;
  subtitle: string;
  badgeText: string;
  bgClass: string;
  borderClass: string;
  shadowClass: string;
  thumbGradient: string;
}

export const ARCADE_GAMES: ArcadeGameCard[] = [
  {
    id: 'khlawis',
    title: 'خلاويص 🕵️‍♂️',
    subtitle: 'استخبى في 3 خرائط متاهة عملاقة قبل ما الباحث يكشفك بالكشاف أو الزومبي!',
    badgeText: '2 - 20 لاعب · 3 خرائط + ضلمة 🔦 وزومبي 🧟‍♂️',
    bgClass: 'bg-[#7C3AED]',
    borderClass: 'border-[#C4B5FD]/50',
    shadowClass: 'shadow-[0_6px_0_#5B21B6,0_10px_22px_rgba(91,33,182,0.26)]',
    thumbGradient: 'from-[#312e81] via-[#6d28d9] to-[#f59e0b]',
  },
  {
    id: 'soccer',
    title: 'كرة القدم ⚽',
    subtitle: 'مراوغة، شوت، وزحلقة على الكورة بمهارة الجويستيك!',
    badgeText: '1 ضد 1 / 2 ضد 2 · أهداف أو وقت',
    bgClass: 'bg-[#10B981]',
    borderClass: 'border-[#6EE7B7]/50',
    shadowClass: 'shadow-[0_6px_0_#047857,0_10px_20px_rgba(4,120,87,0.18)]',
    thumbGradient: 'from-[#15803d] to-[#0ea5e9]',
  },
  {
    id: 'street_soccer',
    title: 'كورة الشارع 🔥',
    subtitle: 'أسفلت ومطبات وحواجز وقوى مؤقتة (شوتة نار، تجميد، سرعة توربو)!',
    badgeText: 'اسحب وصوّب وسيب · نقط ×2 في آخر 15ث',
    bgClass: 'bg-[#EA580C]',
    borderClass: 'border-[#FDBA74]/60',
    shadowClass: 'shadow-[0_6px_0_#9A3412,0_10px_20px_rgba(154,52,18,0.22)]',
    thumbGradient: 'from-[#f97316] via-[#dc2626] to-[#1e293b]',
  },
  {
    id: 'stickman',
    title: 'حرب الستيك مان ⚔️',
    subtitle: 'قتال فيزيائي مرن بـ 5 خرائط وأسلحة ودروع دفاعية!',
    badgeText: '2 - 4 لاعبين · حركة سلسة وأسلحة',
    bgClass: 'bg-[#6366F1]',
    borderClass: 'border-[#A5B4FC]/50',
    shadowClass: 'shadow-[0_6px_0_#4338CA,0_10px_20px_rgba(67,56,202,0.22)]',
    thumbGradient: 'from-[#0284c7] via-[#4f46e5] to-[#f97316]',
  },
  {
    id: 'tank',
    title: 'حرب الدبابات 🛡️',
    subtitle: 'ارمي قذائف بترتد مرتين من الحيطان واجمع الدرع والتريبل!',
    badgeText: '2 - 4 لاعبين · 3 أرواح أو ضربة واحدة',
    bgClass: 'bg-[#059669]',
    borderClass: 'border-[#6EE7B7]/50',
    shadowClass: 'shadow-[0_6px_0_#065F46,0_10px_20px_rgba(6,95,70,0.22)]',
    thumbGradient: 'from-[#065f46] via-[#10b981] to-[#3b82f6]',
  },
  {
    id: 'blind',
    title: 'الضرب العمياني 🌑',
    subtitle: 'نور ثانيتين وضلمة 5 ثواني! تتبع الخطوات واضرب في الضلمة!',
    badgeText: '2 - 6 لاعبين · ليزر متقلص',
    bgClass: 'bg-[#4F46E5]',
    borderClass: 'border-[#A5B4FC]/50',
    shadowClass: 'shadow-[0_6px_0_#312E81,0_10px_20px_rgba(49,46,129,0.24)]',
    thumbGradient: 'from-[#1e1b4b] via-[#4f46e5] to-[#e11d48]',
  },
  {
    id: 'luck',
    title: 'إنت ورزقك 🎲',
    subtitle: '3 تحديات حظ وتركيز: جسر الأزاز، طريق الذاكرة، ومتاهة الضباب!',
    badgeText: '2 - 6 لاعبين · 3 أوضاع بالدور',
    bgClass: 'bg-[#D97706]',
    borderClass: 'border-[#FDE68A]/55',
    shadowClass: 'shadow-[0_6px_0_#92400E,0_10px_20px_rgba(146,64,14,0.22)]',
    thumbGradient: 'from-[#b45309] via-[#f59e0b] to-[#ec4899]',
  },
  {
    id: 'balance',
    title: 'برج التوازن ⚖️',
    subtitle: 'دوّر وأسقط الحيوانات بفيزياء واقعية على المنصة من غير ما تقع!',
    badgeText: '2 - 20 لاعب · تدوير وكاميرا صاعدة',
    bgClass: 'bg-[#0EA5E9]',
    borderClass: 'border-[#7DD3FC]/50',
    shadowClass: 'shadow-[0_6px_0_#0369A1,0_10px_20px_rgba(3,105,161,0.2)]',
    thumbGradient: 'from-[#0284c7] to-[#10b981]',
  },
  {
    id: 'chicken',
    title: 'اصطياد الدجاج 🐔',
    subtitle: 'امسك الدجاج الهربان واخطف من صحابك لحوشك قبل الوقت!',
    badgeText: 'جويستيك 360° · 20 دجاجة',
    bgClass: 'bg-[#65A30D]',
    borderClass: 'border-[#BEF264]/50',
    shadowClass: 'shadow-[0_6px_0_#3F6212,0_10px_20px_rgba(63,98,18,0.18)]',
    thumbGradient: 'from-[#4d7c0f] to-[#eab308]',
  },
  {
    id: 'frog',
    title: 'صيد الضفادع 🐸',
    subtitle: 'اطلع بلسان الضفدع واصطاد الدبان والذهبيات قبل صحابك!',
    badgeText: 'أول 15 نقطة · جولات متتالية',
    bgClass: 'bg-[#3B82F6]',
    borderClass: 'border-[#93C5FD]/50',
    shadowClass: 'shadow-[0_6px_0_#1D4ED8,0_10px_20px_rgba(29,78,216,0.18)]',
    thumbGradient: 'from-[#0369a1] to-[#10b981]',
  },
  {
    id: 'racing',
    title: 'سباق العربيات 🏎️',
    subtitle: 'حرك الجويستيك 360° في الحلبات واجمع التيربو والتجميد!',
    badgeText: 'لفات سريعة · جويستيك 360° وقوى',
    bgClass: 'bg-[#F59E0B]',
    borderClass: 'border-[#FDE68A]/60',
    shadowClass: 'shadow-[0_6px_0_#B45309,0_10px_20px_rgba(180,83,9,0.18)]',
    thumbGradient: 'from-[#dc2626] to-[#f59e0b]',
  },
  {
    id: 'paint',
    title: 'حرب الرولات 🎨',
    subtitle: 'لوّن أكبر مساحة من الشاشة برولتك في 30 ثانية!',
    badgeText: '30 ثانية · مساحة اللون',
    bgClass: 'bg-[#FF6B4A]',
    borderClass: 'border-[#FF9278]/50',
    shadowClass: 'shadow-[0_6px_0_#D94E30,0_10px_20px_rgba(217,78,48,0.18)]',
    thumbGradient: 'from-[#991b1b] to-[#f97316]',
  },
  {
    id: 'knife',
    title: 'تحدي السكاكين 🔪',
    subtitle: 'ارمي سكاكينك في الخشبة الدوارة من غير ما تخبط غيرك!',
    badgeText: 'أول 7 سكاكين · أو 30 ثانية',
    bgClass: 'bg-[#EC4899]',
    borderClass: 'border-[#F472B6]/50',
    shadowClass: 'shadow-[0_6px_0_#BE185D,0_10px_20px_rgba(190,24,93,0.18)]',
    thumbGradient: 'from-[#4c1d95] to-[#ec4899]',
  },
  {
    id: 'birds',
    title: 'الطيور الطائرة 🐦',
    subtitle: 'رفرف واجمع النجوم (+10) وابعد عن أشواك الحيطان!',
    badgeText: 'رفرفة سريعة · عودة بعد 3ث',
    bgClass: 'bg-[#14B8A6]',
    borderClass: 'border-[#5EEAD4]/50',
    shadowClass: 'shadow-[0_6px_0_#0D9488,0_10px_20px_rgba(13,148,136,0.18)]',
    thumbGradient: 'from-[#0284c7] to-[#38bdf8]',
  },
];

function renderArcadeThumb(game: ArcadeGameCard, idx: number) {
  return (
    <RichIconBadge
      gradientClass={game.thumbGradient}
      size="lg"
      floatDelay={(idx % 5) * 0.35}
      className="-my-0.5"
    >
      <RichArcadeGameIcon id={game.id} className="w-10 h-10" />
    </RichIconBadge>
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
    <div className="min-h-screen flex flex-col">
      <TopBar
        title="تحدي الشاشة 2D"
        exitVariant="back"
        exitLabel="رجوع"
        showSettingsButton
        onExit={onEditPlayers}
      />

      <main className="flex-1 w-full max-w-xl mx-auto px-4 pb-10 pt-2 flex flex-col">
        {/* Active 2-4 players score strip */}
        <section
          aria-label="نقاط لاعبين تحدي الشاشة"
          className="mb-4 rounded-3xl qada-card p-3.5"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
            <span className="text-xs font-extrabold text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#14B8A6]" />
              <span className="tabular-nums">التحدي الحالي ({formatNumber(players.length)} لاعبين)</span>
            </span>
            <button
              type="button"
              onClick={guard(() => {
                soundManager.play('click');
                onEditPlayers();
              })}
              className="text-xs font-extrabold text-[#0D9488] dark:text-[#2DD4BF] hover:text-[#0F766E] min-h-[36px] px-3 rounded-xl qada-glass-pill transition-colors"
            >
              تعديل اللاعبين
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {sortedPlayers.map((player) => {
              const theme = ARCADE_COLORS[player.colorId];
              return (
                <div
                  key={player.id}
                  className="flex items-center gap-2 rounded-2xl bg-[#FFF9F0]/85 dark:bg-[#0F172A]/85 border-2 border-[#E7DEC8] dark:border-[#334155] px-2.5 py-2"
                >
                  <span
                    style={{ backgroundColor: theme.hex }}
                    className="w-4 h-4 rounded-full border-2 border-white shadow-sm shrink-0"
                  />
                  <div className="min-w-0 leading-tight">
                    <div className="text-xs font-extrabold text-[#1E293B] dark:text-[#F8FAFC] truncate">
                      {player.name}
                    </div>
                    <div className="text-[11px] font-extrabold text-[#D94E30] dark:text-[#FF8C73] tabular-nums">
                      {formatNumber(player.score)} نقطة
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Random Game Picker Roulette Button */}
        <button
          type="button"
          disabled={isSpinning}
          onClick={handleRandomPick}
          className="relative overflow-hidden mb-5 w-full min-h-[54px] rounded-2xl qada-btn-amber px-4 py-2.5 flex items-center justify-center gap-2.5 text-[#1E293B] font-black text-base sm:text-lg transition-transform active:scale-95 disabled:opacity-85"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-shimmer-sweep"
          />
          <RichDiceIcon className={`relative z-10 w-6 h-6 shrink-0 ${isSpinning ? 'animate-spin' : ''}`} />
          <span className="relative z-10">
            {isSpinning ? 'بنختار تحدي عشوائي...' : '🎲 فاجئنا! (اختيار عشوائي)'}
          </span>
        </button>

        {/* Colorful 2D Arcade Game Bento Grid */}
        <div className="grid grid-cols-2 gap-3.5">
          {ARCADE_GAMES.map((game, idx) => {
            const isHighlighted = rouletteId === game.id;
            const isFeatured = game.id === 'khlawis' || game.id === 'stickman';
            return (
              <div
                key={game.id}
                className={`animate-card-float ${isFeatured ? 'col-span-2' : 'h-full'}`}
                style={{ animationDelay: `${(idx % 5) * 0.35}s` }}
              >
                <button
                  type="button"
                  onClick={guard(() => {
                    if (isSpinning) return;
                    soundManager.unlock();
                    soundManager.play('next');
                    triggerHaptic(15);
                    onSelectGame(game.id);
                  })}
                  style={{ animationDelay: `${Math.min(idx, 8) * 40}ms` }}
                  className={`group relative overflow-hidden w-full h-full animate-stagger-in ${
                    isFeatured
                      ? 'min-h-[92px] px-4 py-3.5 flex items-center justify-between gap-3'
                      : 'min-h-[168px] p-3.5 flex flex-col justify-between gap-2'
                  } rounded-3xl ${game.bgClass} ${game.shadowClass} border ${game.borderClass} qada-spring-card text-right hover:brightness-105 ${
                    isHighlighted
                      ? 'ring-4 ring-[#F59E0B] scale-[1.03] brightness-105 shadow-[0_0_28px_rgba(245,158,11,0.45)]'
                      : isSpinning
                        ? 'opacity-65'
                        : ''
                  }`}
                >
                  <CardWatermark kind={game.id} />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-5 -left-5 w-20 h-20 rounded-full bg-white/10"
                  />

                  {isFeatured ? (
                    <>
                      <div className="relative z-10 flex items-center gap-3.5 min-w-0 flex-1">
                        {renderArcadeThumb(game, idx)}
                        <div className="min-w-0 flex-1">
                          <div className="text-lg sm:text-xl font-black text-white leading-snug line-clamp-2 break-words">
                            {game.title}
                          </div>
                          <p className="text-xs sm:text-sm font-bold text-white/95 line-clamp-2 leading-snug mt-0.5 break-words">
                            {game.subtitle}
                          </p>
                          <p className="text-[11px] font-extrabold text-white/85 mt-0.5 line-clamp-1">
                            {game.badgeText}
                          </p>
                        </div>
                      </div>
                      <ChevronLeft className="relative z-10 w-6 h-6 text-white/90 shrink-0 transition-transform group-hover:-translate-x-1" />
                    </>
                  ) : (
                    <>
                      <div className="relative z-10 flex items-start justify-between gap-2 w-full">
                        <RichIconBadge
                          gradientClass={game.thumbGradient}
                          size="md"
                          floatDelay={(idx % 5) * 0.3}
                        >
                          <RichArcadeGameIcon id={game.id} className="w-8 h-8" />
                        </RichIconBadge>
                        <ChevronLeft className="w-5 h-5 text-white/90 shrink-0 mt-1 transition-transform group-hover:-translate-x-1" />
                      </div>
                      <div className="relative z-10 w-full min-w-0 mt-2">
                        <div className="text-[15px] sm:text-lg font-black text-white leading-snug line-clamp-2 break-words">
                          {game.title}
                        </div>
                        <p className="text-[11px] sm:text-xs font-bold text-white/90 line-clamp-2 mt-1 leading-snug break-words">
                          {game.subtitle}
                        </p>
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
