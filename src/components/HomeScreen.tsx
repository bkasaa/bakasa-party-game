import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Eraser,
  History,
  Moon,
  RotateCcw,
  Settings,
  Sparkles,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { APP_RELEASE_TITLE, APP_VERSION_TAG } from '../config/appVersion';
import { FOOTBALL_GAMES } from '../data/footballData';
import { HUB_GAMES } from '../data/gameData';
import { useTapGuard } from '../hooks/useAntiDoubleTap';
import { useNavigationGuard } from '../hooks/useNavigationGuard';
import { formatNumber } from '../utils/formatNumber';
import { soundManager } from '../utils/soundManager';
import { useTheme } from '../utils/themeManager';
import { getUsedItemsCount, resetAllUsedItems } from '../utils/usedItemsMemory';
import { ARCADE_GAMES } from '../data/arcadeGames';
import { ConfirmModal } from './ConfirmModal';
import { PWAInstallButton } from './PWAInstallButton';
import {
  RichArcadeGameIcon,
  RichArcadeIcon,
  RichBankElHazzIcon,
  RichBasraIcon,
  RichBombClassicIcon,
  RichBombQuestionsIcon,
  RichBookRulesIcon,
  RichBuzzerQuizIcon,
  RichCourtIcon,
  RichDrawIcon,
  RichFootballGameIcon,
  RichFootballHubIcon,
  RichForgerIcon,
  RichHeadsUpIcon,
  RichIconBadge,
  RichOneInMillionIcon,
  RichPartyIcon,
  RichPenIcon,
  RichSkrewIcon,
  RichSpyIcon,
  RichTrophyIcon,
  RichZoomIcon,
} from './RichGameIcons';

interface HomeScreenProps {
  playerCount: number;
  arcadePlayerCount: number;
  customTotalCount: number;
  onStartPlay: () => void;
  onStartArcade: () => void;
  onStartFootball: () => void;
  onStartTournament: () => void;
  lastGameLabel?: string;
  onResumeLastGame?: () => void;
  onOpenCustomContent: () => void;
  onOpenSettings?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  playerCount,
  arcadePlayerCount,
  customTotalCount,
  onStartPlay,
  onStartArcade,
  onStartFootball,
  onStartTournament,
  lastGameLabel,
  onResumeLastGame,
  onOpenCustomContent,
  onOpenSettings,
}) => {
  const guard = useTapGuard(400);
  const { isDark, toggleTheme } = useTheme();
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [closingRulesModal, setClosingRulesModal] = useState(false);
  const [showChangelogModal, setShowChangelogModal] = useState(false);
  const [closingChangelogModal, setClosingChangelogModal] = useState(false);
  const [showResetHistoryModal, setShowResetHistoryModal] = useState(false);
  const [usedCount, setUsedCount] = useState<number>(() => getUsedItemsCount());
  const [resetToast, setResetToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => soundManager.isMuted());
  const closeModalTimerRef = useRef<number | null>(null);
  const closeChangelogTimerRef = useRef<number | null>(null);

  const openRulesModal = () => {
    if (closeModalTimerRef.current !== null) {
      window.clearTimeout(closeModalTimerRef.current);
      closeModalTimerRef.current = null;
    }
    soundManager.unlock();
    soundManager.play('whoosh');
    setClosingRulesModal(false);
    setShowRulesModal(true);
  };

  const closeRulesModal = () => {
    if (closeModalTimerRef.current !== null) return;
    soundManager.play('whoosh');
    setClosingRulesModal(true);
    closeModalTimerRef.current = window.setTimeout(() => {
      closeModalTimerRef.current = null;
      setShowRulesModal(false);
      setClosingRulesModal(false);
    }, 180);
  };

  const openChangelogModal = () => {
    if (closeChangelogTimerRef.current !== null) {
      window.clearTimeout(closeChangelogTimerRef.current);
      closeChangelogTimerRef.current = null;
    }
    soundManager.unlock();
    soundManager.play('whoosh');
    setClosingChangelogModal(false);
    setShowChangelogModal(true);
  };

  const closeChangelogModal = () => {
    if (closeChangelogTimerRef.current !== null) return;
    soundManager.play('whoosh');
    setClosingChangelogModal(true);
    closeChangelogTimerRef.current = window.setTimeout(() => {
      closeChangelogTimerRef.current = null;
      setShowChangelogModal(false);
      setClosingChangelogModal(false);
    }, 180);
  };

  useNavigationGuard(showRulesModal, closeRulesModal, { blockUnload: false });
  useNavigationGuard(showChangelogModal, closeChangelogModal, { blockUnload: false });
  useNavigationGuard(showResetHistoryModal, () => setShowResetHistoryModal(false), {
    blockUnload: false,
  });

  const partyGamesCount = HUB_GAMES.filter((g) => g.active).length;
  const arcadeGamesCount = ARCADE_GAMES.length;
  const footballGamesCount = FOOTBALL_GAMES.length;
  const totalGamesCount = partyGamesCount + arcadeGamesCount + footballGamesCount;

  useEffect(() => {
    return soundManager.subscribe(setMuted);
  }, []);

  useEffect(() => {
    return () => {
      if (closeModalTimerRef.current !== null) {
        window.clearTimeout(closeModalTimerRef.current);
        closeModalTimerRef.current = null;
      }
      if (closeChangelogTimerRef.current !== null) {
        window.clearTimeout(closeChangelogTimerRef.current);
        closeChangelogTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!resetToast) return;
    const timer = window.setTimeout(() => setResetToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [resetToast]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Clean Modern Liquid Glass Top Bar with Settings, Sound & Theme Toggle */}
      <header className="w-full max-w-xl mx-auto px-4 pt-4 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {onOpenSettings && (
            <button
              type="button"
              aria-label="الإعدادات"
              onClick={guard(() => {
                soundManager.unlock();
                soundManager.play('click');
                onOpenSettings();
              })}
              className="w-11 h-11 rounded-full qada-glass-pill hover:brightness-105 active:scale-95 flex items-center justify-center text-[#1E293B] dark:text-[#F8FAFC] transition-all"
            >
              <Settings className="w-5 h-5 text-[#14B8A6]" />
            </button>
          )}

          <button
            type="button"
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            onClick={() => {
              soundManager.unlock();
              soundManager.toggleMute();
            }}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-95 ${
              muted
                ? 'bg-[#FFF1F2]/95 dark:bg-[#4C0519]/95 border-2 border-[#FECDD3] dark:border-[#9F1239] border-b-4 border-b-[#FDA4AF] dark:border-b-[#881337] text-[#E11D48] dark:text-[#FDA4AF]'
                : 'qada-glass-pill hover:brightness-105 text-[#1E293B] dark:text-[#F8FAFC]'
            }`}
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>

          <button
            type="button"
            aria-label={isDark ? 'الوضع النهاري' : 'الوضع الليلي'}
            onClick={() => {
              soundManager.unlock();
              soundManager.play('click');
              toggleTheme();
            }}
            className="w-11 h-11 rounded-full qada-glass-pill hover:brightness-105 active:scale-95 flex items-center justify-center transition-all"
          >
            {isDark ? (
              <Sun className="w-5 h-5 text-[#FBBF24]" />
            ) : (
              <Moon className="w-5 h-5 text-[#475569]" />
            )}
          </button>

          <button
            type="button"
            aria-label="إعادة تصفير الأسئلة المحفوظة"
            onClick={guard(() => {
              soundManager.unlock();
              soundManager.play('click');
              setShowResetHistoryModal(true);
            })}
            className="w-11 h-11 rounded-full qada-glass-pill hover:brightness-105 active:scale-95 flex items-center justify-center text-[#1E293B] dark:text-[#F8FAFC] transition-all"
          >
            <RotateCcw className="w-5 h-5 text-[#FF6B4A]" />
          </button>
        </div>

        <button
          type="button"
          onClick={guard(openRulesModal)}
          className="min-h-[44px] px-4 rounded-full qada-glass-pill hover:brightness-105 active:scale-95 text-[#1E293B] dark:text-[#F8FAFC] text-sm font-black flex items-center gap-2 transition-all"
        >
          <RichBookRulesIcon className="w-5 h-5 shrink-0" />
          <span>قواعد الألعاب</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-4 pb-4 pt-1 flex flex-col items-center justify-center">
        {/* Custom App Logo Hero */}
        <div className="w-full max-w-md px-2 pb-4 pt-1 text-center relative flex flex-col items-center">
          <div
            className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-44 rounded-full opacity-30 dark:opacity-40 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(255,107,74,0.55) 0%, rgba(245,158,11,0.3) 45%, rgba(20,184,166,0) 72%)',
            }}
          />

          <img
            src="/app-icon.png"
            alt="قعدة الشلة"
            className="animate-logo-float relative w-[136px] h-[136px] sm:w-[148px] sm:h-[148px] object-contain drop-shadow-[0_14px_24px_rgba(217,78,48,0.26)] dark:drop-shadow-[0_14px_28px_rgba(255,107,74,0.34)] mb-2 select-none pointer-events-none"
          />

          <p className="relative text-sm sm:text-base font-black text-[#64748B] dark:text-[#94A3B8] mb-2.5">
            ألعاب القعدة والتحدي على موبايل واحد
          </p>

          <div className="relative flex flex-wrap items-center justify-center gap-2">
            <div className="inline-flex items-center gap-2 rounded-2xl qada-glass-pill px-4 py-1.5 text-xs sm:text-sm font-black text-[#1E293B] dark:text-[#F8FAFC]">
              <Users className="w-4 h-4 text-[#FF6B4A]" />
              <span className="tabular-nums">من 2 إلى 20 لاعب</span>
              <span className="text-[#CBD5E1] dark:text-[#475569]">·</span>
              <span className="text-[#0D9488] dark:text-[#2DD4BF] tabular-nums">
                <bdi>{formatNumber(totalGamesCount)}</bdi> لعبة وتحدي
              </span>
            </div>

            <button
              type="button"
              onClick={guard(openChangelogModal)}
              className="inline-flex items-center gap-1.5 rounded-2xl qada-glass-pill hover:brightness-105 active:scale-95 px-3.5 py-1.5 text-xs sm:text-sm font-black text-[#0F766E] dark:text-[#2DD4BF] transition-all border-[#10B981]/50"
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10B981] opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#10B981]" />
              </span>
              <Sparkles className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
              <span dir="ltr" className="tabular-nums">{APP_VERSION_TAG}</span>
              <span>· التحديثات</span>
            </button>
          </div>
        </div>

        {lastGameLabel && onResumeLastGame && (
          <button
            type="button"
            onClick={guard(() => {
              soundManager.unlock();
              soundManager.play('next');
              onResumeLastGame();
            })}
            className="w-full max-w-md mb-3.5 min-h-[52px] rounded-2xl bg-[#0F172A] dark:bg-[#1E293B] border-2 border-[#F59E0B]/70 text-white font-black text-base flex items-center justify-center gap-2 shadow-[0_5px_0_rgba(146,64,14,0.9)] active:scale-[0.98] transition-transform"
          >
            <span aria-hidden="true">↩️</span>
            <span>كمّل آخر لعبة: {lastGameLabel}</span>
          </button>
        )}

        {/* Liquid Glass Asymmetrical Bento Grid */}
        <div className="w-full max-w-md grid grid-cols-2 gap-3.5">
          {/* Bento Tile 1 (Span 2): Full Party Night Tournament Hero */}
          <button
            type="button"
            onClick={guard(() => {
              soundManager.unlock();
              soundManager.play('victory');
              onStartTournament();
            })}
            style={{ animationDelay: '30ms' }}
            className="col-span-2 relative overflow-hidden min-h-[68px] rounded-3xl qada-btn-amber qada-spring-card animate-stagger-in px-4 py-3 flex items-center justify-between gap-3 text-[#1E293B] shadow-[0_0_24px_rgba(245,158,11,0.32)] hover:brightness-105"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent animate-shimmer-sweep"
            />
            <div className="relative flex items-center gap-3 min-w-0 flex-1 text-right">
              <RichIconBadge tone="amber" size="sm" floatDelay={0.1}>
                <RichTrophyIcon className="w-6 h-6" />
              </RichIconBadge>
              <div className="min-w-0 flex-1">
                <div className="text-base sm:text-lg font-black leading-snug line-clamp-2">
                  ابدأ سهرة كاملة 🏆
                </div>
                <div className="text-[11px] sm:text-xs font-extrabold text-[#78350F] leading-snug line-clamp-2 mt-0.5 break-words">
                  بطولة متواصلة من 3 أو 5 أو 7 ألعاب وتتويج البطل!
                </div>
              </div>
            </div>
            <ChevronLeft className="relative w-5 h-5 text-[#78350F] shrink-0" />
          </button>

          {/* Bento Tile 2 (Span 2 Featured): Party Games */}
          <div className="col-span-2 animate-card-float" style={{ animationDelay: '0s' }}>
            <button
              type="button"
              onClick={guard(() => {
                soundManager.unlock();
                soundManager.play('next');
                onStartPlay();
              })}
              style={{ animationDelay: '80ms' }}
              className="group relative overflow-hidden w-full min-h-[92px] rounded-3xl qada-btn-coral qada-spring-card animate-stagger-in text-white px-4 sm:px-5 py-4 flex items-center justify-between gap-3 hover:brightness-[1.04]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 240 90"
                className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
                preserveAspectRatio="none"
              >
                <rect x="14" y="18" width="30" height="44" rx="6" fill="none" stroke="white" strokeWidth="2" transform="rotate(-12 29 40)" />
                <rect x="28" y="14" width="30" height="44" rx="6" fill="none" stroke="white" strokeWidth="2" transform="rotate(8 43 36)" />
                <path d="M95 16 H145 Q155 16 155 26 V44 Q155 54 145 54 H116 L104 65 V54 H95 Q85 54 85 44 V26 Q85 16 95 16 Z" fill="none" stroke="white" strokeWidth="2" />
                <circle cx="108" cy="35" r="2.5" fill="white" />
                <circle cx="120" cy="35" r="2.5" fill="white" />
                <circle cx="132" cy="35" r="2.5" fill="white" />
                <circle cx="195" cy="30" r="10" fill="none" stroke="white" strokeWidth="2" />
                <path d="M179 60 Q195 45 211 60" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <div className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-shimmer-sweep" />

              <div className="relative flex items-center gap-3.5 text-right min-w-0 flex-1">
                <RichIconBadge tone="coral" size="md" floatDelay={0}>
                  <RichPartyIcon className="w-8 h-8" />
                </RichIconBadge>
                <div className="min-w-0 flex-1">
                  <div className="text-lg sm:text-xl font-black leading-snug tabular-nums line-clamp-2">
                    ألعاب القعدة (2–20 لاعب)
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-white/95 mt-0.5 tabular-nums line-clamp-2 leading-snug break-words">
                    <bdi>{formatNumber(partyGamesCount)}</bdi> ألعاب: الجاسوس · بدون كلام · القنبلة (<span className="whitespace-nowrap"><bdi>{formatNumber(playerCount)}</bdi> مجهزين</span>)
                  </div>
                </div>
              </div>
              <ChevronLeft className="relative w-6 h-6 text-white/95 shrink-0 transition-transform group-hover:-translate-x-1" />
            </button>
          </div>

          {/* Bento Tile 3 (Left Half): 2D Arcade */}
          <div className="animate-card-float h-full" style={{ animationDelay: '0.5s' }}>
            <button
              type="button"
              onClick={guard(() => {
                soundManager.unlock();
                soundManager.play('next');
                onStartArcade();
              })}
              style={{ animationDelay: '130ms' }}
              className="group relative overflow-hidden w-full h-full min-h-[164px] rounded-3xl qada-btn-teal qada-spring-card animate-stagger-in text-white p-4 flex flex-col justify-between text-right hover:brightness-[1.04]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 140 120"
                className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
                preserveAspectRatio="none"
              >
                <path
                  d="M22 46 Q28 34 46 38 H74 Q92 34 98 46 L104 72 Q102 82 88 80 L76 66 H44 L32 80 Q18 82 16 72 Z"
                  fill="none"
                  stroke="white"
                  strokeWidth="2.2"
                />
                <circle cx="116" cy="28" r="10" fill="none" stroke="white" strokeWidth="2" />
              </svg>
              <div className="relative flex items-center justify-between w-full">
                <RichIconBadge tone="teal" size="md" floatDelay={0.5}>
                  <RichArcadeIcon className="w-8 h-8" />
                </RichIconBadge>
                <ChevronLeft className="w-5 h-5 text-white/90 transition-transform group-hover:-translate-x-1" />
              </div>
              <div className="relative mt-3 w-full min-w-0">
                <div className="text-base sm:text-lg font-black leading-snug line-clamp-2 break-words">
                  تحدي الشاشة 2D
                </div>
                <div className="text-[11px] font-bold text-white/90 mt-1 tabular-nums leading-snug line-clamp-2 break-words">
                  {formatNumber(arcadeGamesCount)} ألعاب حماسية · {formatNumber(arcadePlayerCount)}–4 و20 بالدور
                </div>
              </div>
            </button>
          </div>

          {/* Bento Tile 4 (Right Half): قعدة اللاعيبة ⚽ */}
          <div className="animate-card-float h-full" style={{ animationDelay: '1s' }}>
            <button
              type="button"
              onClick={guard(() => {
                soundManager.unlock();
                soundManager.play('next');
                onStartFootball();
              })}
              style={{ animationDelay: '175ms' }}
              className="group relative overflow-hidden w-full h-full min-h-[164px] rounded-3xl qada-btn-pitch qada-spring-card animate-stagger-in text-white p-4 flex flex-col justify-between text-right hover:brightness-[1.06]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 140 120"
                className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
                preserveAspectRatio="none"
              >
                <line x1="70" y1="0" x2="70" y2="120" stroke="white" strokeWidth="2" />
                <circle cx="70" cy="60" r="24" fill="none" stroke="white" strokeWidth="2" />
                <rect x="0" y="34" width="18" height="52" fill="none" stroke="white" strokeWidth="2" />
                <rect x="122" y="34" width="18" height="52" fill="none" stroke="white" strokeWidth="2" />
              </svg>
              <div className="relative flex items-center justify-between w-full">
                <RichIconBadge tone="emerald" size="md" floatDelay={1}>
                  <RichFootballHubIcon className="w-8 h-8" />
                </RichIconBadge>
                <ChevronLeft className="w-5 h-5 text-white/90 transition-transform group-hover:-translate-x-1" />
              </div>
              <div className="relative mt-3 w-full min-w-0">
                <div className="text-base sm:text-lg font-black leading-snug line-clamp-2 break-words">
                  قعدة اللاعيبة ⚽
                </div>
                <div className="text-[11px] font-bold text-white/90 mt-1 tabular-nums leading-snug line-clamp-2 break-words">
                  {formatNumber(footballGamesCount)} تحديات كروية · {formatNumber(playerCount)} لاعبين
                </div>
              </div>
            </button>
          </div>

          {/* Bento Tile 5: Custom Words */}
          <button
            type="button"
            onClick={guard(() => {
              soundManager.unlock();
              soundManager.play('whoosh');
              onOpenCustomContent();
            })}
            style={{ animationDelay: '220ms' }}
            className={`${onOpenSettings ? '' : 'col-span-2'} min-h-[54px] px-3 rounded-2xl qada-glass-pill animate-stagger-in hover:brightness-105 active:scale-95 text-xs sm:text-sm font-black text-[#1E293B] dark:text-[#F8FAFC] flex items-center justify-center gap-1.5 transition-all`}
          >
            <RichPenIcon className="w-5 h-5 shrink-0 animate-float-icon" />
            <span className="leading-snug line-clamp-2">كلماتك الخاصة ✍️</span>
            {customTotalCount > 0 && (
              <span className="rounded-lg bg-[#14B8A6] text-white px-1.5 py-0.5 text-[11px] tabular-nums shrink-0">
                {formatNumber(customTotalCount)}
              </span>
            )}
          </button>

          {/* Bento Tile 6: Settings & Fullscreen */}
          {onOpenSettings && (
            <button
              type="button"
              onClick={guard(() => {
                soundManager.unlock();
                soundManager.play('whoosh');
                onOpenSettings();
              })}
              style={{ animationDelay: '255ms' }}
              className="min-h-[54px] px-3 rounded-2xl qada-glass-pill animate-stagger-in hover:brightness-105 active:scale-95 text-xs sm:text-sm font-black text-[#1E293B] dark:text-[#F8FAFC] flex items-center justify-center gap-1.5 transition-all"
            >
              <Settings className="w-4 h-4 text-[#FF6B4A] shrink-0 animate-float-icon" />
              <span className="leading-snug line-clamp-2">الإعدادات والشاشة ⛶</span>
            </button>
          )}
        </div>

        {/* Bottom Utility Actions */}
        <div className="w-full max-w-md mt-4 flex flex-col items-center gap-2.5">
          <div className="w-full max-w-[300px]">
            <PWAInstallButton />
          </div>

          <div className="flex flex-col items-center gap-1 text-center">
            <button
              type="button"
              onClick={guard(() => {
                soundManager.unlock();
                soundManager.play('click');
                setShowResetHistoryModal(true);
              })}
              className="min-h-[40px] px-4 rounded-2xl qada-glass-pill hover:brightness-105 active:scale-95 text-xs font-black text-[#1E293B] dark:text-[#F8FAFC] flex items-center justify-center gap-2 transition-all whitespace-nowrap"
            >
              <Eraser className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span>إعادة تصفير الأسئلة المحفوظة</span>
              {usedCount > 0 && (
                <span className="text-[#D94E30] dark:text-[#FB7185] tabular-nums">({formatNumber(usedCount)})</span>
              )}
            </button>
          </div>
        </div>
      </main>

      <footer dir="ltr" className="w-full max-w-xl mx-auto px-4 pb-5 pt-2 text-center select-none">
        <p className="font-extrabold text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8] flex items-center justify-center gap-2 whitespace-nowrap">
          <span dir="rtl">صنعها إبراهيم &amp; مينا</span>
          <span aria-hidden="true" className="opacity-50">·</span>
          <span className="font-mono font-black text-[#475569] dark:text-[#CBD5E1] tabular-nums">
            {APP_VERSION_TAG}
          </span>
        </p>
      </footer>

      {resetToast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 rounded-2xl qada-glass-modal border-[#10B981] px-5 py-3 text-sm font-black text-[#065F46] dark:text-[#6EE7B7] whitespace-nowrap"
        >
          {resetToast}
        </div>
      )}

      <ConfirmModal
        open={showResetHistoryModal}
        title="إعادة تصفير الأسئلة المحفوظة؟"
        message="متأكد؟ ده هيخلي كل الأسئلة والكلمات القديمة تظهر تاني من الأول"
        confirmLabel="نعم، صفّر"
        cancelLabel="إلغاء"
        onConfirm={() => {
          resetAllUsedItems();
          setUsedCount(0);
          setShowResetHistoryModal(false);
          soundManager.play('next');
          setResetToast('تم إعادة تصفير الأسئلة المحفوظة بنجاح');
        }}
        onCancel={() => setShowResetHistoryModal(false)}
      />

      {/* How to Play Modal */}
      {showRulesModal && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/82 ${
            closingRulesModal ? 'animate-modal-backdrop-out' : 'animate-modal-backdrop'
          }`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="rules-modal-title"
        >
          <div
            className={`w-full max-w-md max-h-[85vh] rounded-3xl qada-glass-modal flex flex-col overflow-hidden ${
              closingRulesModal ? 'animate-modal-out' : 'animate-modal-in'
            }`}
          >
            <div className="px-5 py-4 border-b border-[#E7DEC8]/70 dark:border-white/10 flex items-center justify-between gap-3 bg-white/40 dark:bg-[#0F172A]/50">
              <h2 id="rules-modal-title" className="text-xl font-black text-[#1E293B] dark:text-white flex items-center gap-2.5">
                <img
                  src="/app-icon.png"
                  alt=""
                  className="w-9 h-9 rounded-xl border-2 border-amber-400/50 shadow-sm object-cover shrink-0"
                />
                <span className="tabular-nums">قواعد الألعاب ({formatNumber(totalGamesCount)} لعبة)</span>
              </h2>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={closeRulesModal}
                className="min-w-[40px] min-h-[40px] rounded-xl qada-glass-pill flex items-center justify-center text-[#1E293B] dark:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex flex-col gap-3.5 text-right">
              <div className="rounded-2xl bg-[#FDF2F8]/85 dark:bg-pink-950/40 border-2 border-[#FBCFE8] dark:border-pink-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#BE185D] dark:text-pink-300 mb-1.5">
                  <RichIconBadge tone="pink" size="sm">
                    <RichSpyIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>1. الجاسوس (بره القعدة)</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed tabular-nums">
                  كل اللاعبين بيشوفوا نفس الكلمة السرية ما عدا الجاسوس (من 1 لـ 3 جواسيس). اسألوا
                  بعض أسئلة ذكية من غير ما تحرقوا الكلمة، وبعدين صوّتوا: لو الشلة صوّتت على لاعب
                  بريء وفشلت تمسك الجاسوس، الجاسوس بياخد +3 نقط (والمخدوعين 0 نقط)، ولو خمن الكلمة
                  السرية صح في الفرصة الأخيرة بياخد +100 نقطة!
                </p>
              </div>

              <div className="rounded-2xl bg-[#FFF1F2]/85 dark:bg-rose-950/40 border-2 border-[#FECDD3] dark:border-rose-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#D94E30] dark:text-rose-300 mb-1.5">
                  <RichIconBadge tone="crimson" size="sm">
                    <RichBombQuestionsIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>2. أسئلة القنبلة</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed">
                  سؤال سريع مختلف لكل لاعب — جاوب بسرعة ومرر التليفون قبل ما المؤقت السري ينفجر!
                </p>
              </div>

              <div className="rounded-2xl bg-[#FFFBEB]/85 dark:bg-amber-950/40 border-2 border-[#FDE68A] dark:border-amber-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#B45309] dark:text-amber-300 mb-1.5">
                  <RichIconBadge tone="amber" size="sm">
                    <RichBombClassicIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>3. القنبلة</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed">
                  موضوع واحد ثابت طول الجولة وكل لاعب يقول إجابة صح من غير تكرار قبل الانفجار المفاجئ!
                </p>
              </div>

              <div className="rounded-2xl bg-[#F0FDFA]/85 dark:bg-teal-950/40 border-2 border-[#99F6E4] dark:border-teal-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#0F766E] dark:text-teal-300 mb-1.5">
                  <RichIconBadge tone="sky" size="sm">
                    <RichDrawIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>4. رسمة في 10 ثواني</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed tabular-nums">
                  ارسم الكلمة بسرعة (مع وضع الشاشة الكاملة) وخلي صاحبك يخمنها في 15 ثانية!
                </p>
              </div>

              <div className="rounded-2xl bg-[#ECFDF5]/85 dark:bg-emerald-950/40 border-2 border-[#A7F3D0] dark:border-emerald-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#047857] dark:text-emerald-300 mb-1.5">
                  <RichIconBadge tone="emerald" size="sm">
                    <RichForgerIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>5. المزور</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed">
                  جولة رسم واحدة كل لاعب بخط متصل — والمزور مش عارف الكلمة وبيحاول يندمج!
                </p>
              </div>

              <div className="rounded-2xl bg-[#F5F3FF]/85 dark:bg-purple-950/40 border-2 border-[#DDD6FE] dark:border-purple-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#6D28D9] dark:text-purple-300 mb-1.5">
                  <RichIconBadge tone="royal" size="sm">
                    <RichCourtIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>6. محكمة الصحاب</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed">
                  صراحة واعترافات بالدور من غير مؤقت — جاوب بصراحة أو اضغط &quot;مش هجاوب — هات عقاب!&quot;.
                </p>
              </div>

              <div className="rounded-2xl bg-[#FFF5F2]/85 dark:bg-orange-950/40 border-2 border-[#FED7AA] dark:border-orange-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#C2410C] dark:text-orange-300 mb-1.5">
                  <RichIconBadge tone="coral" size="sm">
                    <RichHeadsUpIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>7. بدون كلام 🎭</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed">
                  حط الموبايل على جبهتك وخلي صحابك يمثلوا لك الكلمة! ميل لتحت للصح ✅ ولفوق للتخطي
                  ⏭️ أو استخدم الزراير الجانبية.
                </p>
              </div>

              <div className="rounded-2xl bg-[#FFFBEB]/85 dark:bg-amber-950/40 border-2 border-[#FDE68A] dark:border-amber-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#B45309] dark:text-amber-300 mb-1.5">
                  <RichIconBadge tone="amber" size="sm">
                    <RichFootballGameIcon id="football_three" className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>8. قول 3 بسرعة 🎯</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed tabular-nums">
                  تحدي سرعة في الأفلام والأكلات والدول والحيوانات والمواقف — قول 3 إجابات صح قبل
                  انتهاء الـ 12 ثانية عشان تاخد +50 نقطة!
                </p>
              </div>

              <div className="rounded-2xl bg-[#EEF2FF]/85 dark:bg-indigo-950/40 border-2 border-[#C7D2FE] dark:border-indigo-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#4338CA] dark:text-indigo-300 mb-1.5">
                  <RichIconBadge tone="royal" size="sm">
                    <RichFootballGameIcon id="football_charades" className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>9. خمن الكلمة واوصفها 🎙️</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed">
                  تقسيمة فرق (أحمر ضد أزرق) ووصف أفلام وأكلات ومهن ومواقف لفريقك من غير ما تقول
                  الكلمات الممنوعة قبل ما الوقت يخلص!
                </p>
              </div>

              <div className="rounded-2xl bg-[#ECFEFF]/85 dark:bg-cyan-950/40 border-2 border-[#A5F3FC] dark:border-cyan-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#0E7490] dark:text-cyan-300 mb-1.5">
                  <RichIconBadge tone="sky" size="sm">
                    <RichZoomIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>10. زووم 🔍</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed tabular-nums">
                  رسمة مخصصة (من 50 رسمة متنوعة!) بتبدأ مقربة 500% على تفصيلة مميزة وبتتفك تدريجياً
                  في 18 ثانية مع زر &quot;تلميح 💡&quot; بيظهر بعد 8 ثواني! أول ما تعرفها وقف الزووم
                  وخد 3× في أول 6 ثواني أو 2× في النص أو 1× في الآخر.
                </p>
              </div>

              <div className="rounded-2xl bg-[#F5F3FF]/85 dark:bg-purple-950/40 border-2 border-[#DDD6FE] dark:border-purple-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#6D28D9] dark:text-purple-300 mb-1.5">
                  <RichIconBadge tone="royal" size="sm">
                    <RichOneInMillionIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>11. ١ في المليون ✨</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed tabular-nums">
                  تقييم ندرة ذكي بنظام Pointless من 4 مستويات: إجابة مشهورة (+1)، متوسطة (+3)، نادرة
                  (+5)، وجائزة ١ في المليون (+10)!
                </p>
              </div>

              <div className="rounded-2xl bg-[#FFF1F2]/85 dark:bg-rose-950/40 border-2 border-[#FECDD3] dark:border-rose-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#BE123C] dark:text-rose-300 mb-1.5">
                  <RichIconBadge tone="crimson" size="sm">
                    <RichBuzzerQuizIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>12. تحدي الأسئلة ⚡</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed tabular-nums">
                  أزرار سرعة حوالين أطراف الشاشة لـ 2–8 لاعبين! أول إيد تدوس تجاوب: الصح +2 نقط،
                  والغلط -1 والسؤال يتفتح 5 ثواني لباقي الصحاب.
                </p>
              </div>

              <div className="rounded-2xl bg-[#EEF2FF]/85 dark:bg-indigo-950/40 border-2 border-[#C7D2FE] dark:border-indigo-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#4338CA] dark:text-indigo-300 mb-1.5">
                  <RichIconBadge tone="royal" size="sm">
                    <RichSkrewIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>13. سكرو 👑</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed tabular-nums">
                  كل لاعب قدامه 4 كروت مقلوبة وبيشوف أول 2 في البداية! اسحب أو بدّل الكروت الكبيرة،
                  استخدم الكروت المصرية (بص في ورقتك، بص في ورقة غيرك، خد وهات، كعب داير، بصرة،
                  الحرامي، على كيفك، مع كروت -1 و+20 وسكرو 0)، أو طابق بسرعة. أقل مجموع يكسب!
                </p>
              </div>

              <div className="rounded-2xl bg-[#ECFDF5]/85 dark:bg-emerald-950/40 border-2 border-[#A7F3D0] dark:border-emerald-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#047857] dark:text-emerald-300 mb-1.5">
                  <RichIconBadge tone="emerald" size="sm">
                    <RichBasraIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>14. كوتشينة - بصرة 🃏</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed tabular-nums">
                  4 كروت لكل لاعب و4 على الترابيزة! المّ الكروت بالرقم أو الجمع، والولد (J) وسبعة
                  الديناري (الكومي 7♦) يلمّوا الترابيزة كلها. لو شطبت الترابيزة بكارت واحد تحسب
                  &quot;بصرة&quot; بـ +10 نقط، وأكثر لاعب معاه كروت ياخد +3 نقط!
                </p>
              </div>

              <div className="rounded-2xl bg-[#FFFBEB]/85 dark:bg-amber-950/40 border-2 border-[#FDE68A] dark:border-amber-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#B45309] dark:text-amber-300 mb-1.5">
                  <RichIconBadge tone="amber" size="sm">
                    <RichBankElHazzIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>15. بنك الحظ 🏛️</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed tabular-nums">
                  لوحة أحياء مصر (24 خانة من شبرا والزمالك للساحل وشرم) مع كروت حظك اليوم! ارمي
                  النردين، اشتري الأحياء وابني بيوت، واستخدم إدارة الأملاك لبيع البيوت أو رهن الأراضي
                  عند الحاجة في الوضع السريع (15 جولة) أو الكلاسيكي حتى الإفلاس!
                </p>
              </div>

              <div className="rounded-2xl bg-[#FFFBEB]/85 dark:bg-amber-950/40 border-2 border-[#FDE68A] dark:border-amber-800/60 p-4">
                <div className="flex items-center gap-2.5 text-lg font-black text-[#B45309] dark:text-amber-300 mb-1.5">
                  <RichIconBadge tone="amber" size="sm">
                    <RichTrophyIcon className="w-6 h-6" />
                  </RichIconBadge>
                  <h3>وضع السهرة الكاملة 🏆</h3>
                </div>
                <p className="text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed tabular-nums">
                  اختار 3 أو 5 أو 7 ألعاب متواصلة أو شكل السهرة بنفسك، النقط بتتجمع تلقائي وتتوج
                  البطل وتنفذ عقاب الخسران في الآخر!
                </p>
              </div>

              <div className="pt-3 border-t border-[#E7DEC8]/70 dark:border-white/10">
                <div className="text-sm font-black text-[#0D9488] dark:text-[#2DD4BF] mb-3 tabular-nums">
                  ألعاب تحدي الشاشة 2D ({formatNumber(arcadeGamesCount)} ألعاب · 2–4 أو حتى 20 بالدور):
                </div>

                <div className="flex flex-col gap-2.5 text-xs sm:text-sm font-bold text-[#475569] dark:text-slate-300 tabular-nums">
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="paint" className="w-6 h-6 shrink-0" />
                    <span><strong>حرب الرولات:</strong> لوّن أكبر مساحة من الشاشة برولتك في 30 ثانية!</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="knife" className="w-6 h-6 shrink-0" />
                    <span><strong>تحدي السكاكين:</strong> اثبّت 7 سكاكين في الخشبة الدوارة من غير تصادم.</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="frog" className="w-6 h-6 shrink-0" />
                    <span><strong>صيد الضفادع:</strong> اصطاد الدبان والذهبيات بلسان الضفدع وابعد عن الدبور.</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="birds" className="w-6 h-6 shrink-0" />
                    <span><strong>الطيور الطائرة:</strong> رفرف واجمع النجوم وابعد عن أشواك الحيطان.</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="racing" className="w-6 h-6 shrink-0" />
                    <span><strong>سباق العربيات:</strong> تحكم 360° سلس بالجويستيك واجمع التيربو والتجميد!</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="chicken" className="w-6 h-6 shrink-0" />
                    <span><strong>اصطياد الدجاج:</strong> امسك الدجاج الهربان وارجع بيه لحوشك.</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="soccer" className="w-6 h-6 shrink-0" />
                    <span><strong>كرة القدم 2D:</strong> مراوغة وشوت وزحلقة في ملعب أفقي بالفرق.</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="street_soccer" className="w-6 h-6 shrink-0" />
                    <span><strong>كورة الشارع 🔥:</strong> اسحب وصوّب وسيب للشوت مع قوى خاصة ونقط ×2 في آخر 15 ثانية!</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="stickman" className="w-6 h-6 shrink-0" />
                    <span><strong>حرب الستيك مان:</strong> قتال راجدول بالعرض في 5 خرائط بأسلحة موقتة 12 ثانية!</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="balance" className="w-6 h-6 shrink-0" />
                    <span><strong>برج التوازن (2–20 لاعب):</strong> حرّك واسقط الحيوانات فوق المنصة الأثرية بالزراير من غير ما تقع!</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="khlawis" className="w-6 h-6 shrink-0" />
                    <span><strong>خلاويص 🕵️‍♂️ (2–20 لاعب):</strong> استخبى في 3 خرائط متاهة عملاقة والباحث بيدور عليك في الوضع العادي أو الضلمة 🔦 أو الزومبي 🧟‍♂️!</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="luck" className="w-6 h-6 shrink-0" />
                    <span><strong>إنت ورزقك 🎲 (2–6 لاعبين):</strong> 3 أوضاع بالدور: جسر الأزاز، طريق الذاكرة، ومتاهة الضباب بأقصر خطوات!</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="tank" className="w-6 h-6 shrink-0" />
                    <span><strong>حرب الدبابات 🛡️ (2–4 لاعبين):</strong> قذائف بترتد مرتين من الحيطان الفولاذ وتكسر الصناديق مع درع وتريبل شوت!</span>
                  </div>
                  <div className="rounded-2xl bg-white/60 dark:bg-slate-900/50 border border-[#E7DEC8] dark:border-white/10 p-3 flex items-center gap-2.5">
                    <RichArcadeGameIcon id="blind" className="w-6 h-6 shrink-0" />
                    <span><strong>الضرب العمياني 🌑 (2–6 لاعبين):</strong> نور ثانيتين وضلمة دامسة 5 ثواني — اسمع موجات الخطوات واضرب في الظلام!</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E7DEC8]/70 dark:border-white/10">
                <div className="text-sm font-black text-[#15803D] dark:text-emerald-400 mb-2 tabular-nums">
                  قعدة اللاعيبة ⚽ ({formatNumber(footballGamesCount)} تحديات كروية جماعية):
                </div>
                <p className="text-xs sm:text-sm font-bold text-[#475569] dark:text-slate-300 leading-relaxed tabular-nums">
                  • <strong>جاسوس الكورة:</strong> 220+ لاعب محلي وعالمي مع فلتر محلي/أجنبي.<br />
                  • <strong>كلمة السر:</strong> لفات تلميحات بمؤقت لكل لاعب قبل التصويت!<br />
                  • <strong>قول اسم لاعب:</strong> تحدي التوقيت للأندية والمنتخبات.<br />
                  • <strong>قول 3 لاعيبة بسرعة:</strong> قول 3 أسماء كروية بسرعة.<br />
                  • <strong>خمن اللاعب واوصفه:</strong> تقسيمة فرق ووصف لاعبين ومدربين وأندية وملاعب.<br />
                  • <strong>ضربات الجزاء:</strong> اختار من 3 لـ 10 جولات شوطة سرّية ضد الحارس!<br />
                  • <strong>تحدي المزاد:</strong> اتزايدوا على عدد الأسماء اللي تقدروا تقولوه قبل التايمر.<br />
                  • <strong>إكس أو الكورة:</strong> شبكة 3×3 نادي × شرط بمؤقت وأمثلة مساعدة.
                </p>
              </div>
            </div>

            <div className="p-4 border-t border-[#E7DEC8]/70 dark:border-white/10 bg-white/40 dark:bg-[#0F172A]/50">
              <button
                type="button"
                onClick={closeRulesModal}
                className="w-full min-h-[48px] rounded-2xl bakasa-btn-green text-white font-black text-base"
              >
                تمام، يلا نلعب!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Changelog / Version History Modal */}
      {showChangelogModal && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/82 ${
            closingChangelogModal ? 'animate-modal-backdrop-out' : 'animate-modal-backdrop'
          }`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="changelog-modal-title"
        >
          <div
            className={`w-full max-w-md max-h-[85vh] rounded-3xl qada-glass-modal flex flex-col overflow-hidden ${
              closingChangelogModal ? 'animate-modal-out' : 'animate-modal-in'
            }`}
          >
            <div className="px-5 py-4 border-b border-[#E7DEC8]/70 dark:border-white/10 flex items-center justify-between gap-3 bg-white/40 dark:bg-[#0F172A]/50">
              <h2
                id="changelog-modal-title"
                className="text-xl font-black text-[#1E293B] dark:text-white flex items-center gap-2.5"
              >
                <span className="w-9 h-9 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/70 border border-[#A7F3D0] dark:border-emerald-700 flex items-center justify-center text-[#059669] dark:text-emerald-400 shrink-0">
                  <History className="w-5 h-5" />
                </span>
                <span>سجل التحديثات والإصدارات</span>
              </h2>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={closeChangelogModal}
                className="min-w-[40px] min-h-[40px] rounded-xl qada-glass-pill flex items-center justify-center text-[#1E293B] dark:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex flex-col gap-3.5 text-right">
              {/* Latest Release */}
              <div className="rounded-2xl bg-[#ECFDF5]/95 dark:bg-emerald-950/55 border-2 border-[#10B981] dark:border-emerald-600/80 p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span dir="ltr" className="text-lg font-black text-[#065F46] dark:text-emerald-300 tabular-nums">
                      {APP_VERSION_TAG}
                    </span>
                    <span className="text-xs sm:text-sm font-black text-[#047857] dark:text-emerald-200">
                      {APP_RELEASE_TITLE}
                    </span>
                  </div>
                  <span className="rounded-lg bg-[#10B981] text-white px-2.5 py-0.5 text-[11px] font-black shrink-0">
                    الأحدث
                  </span>
                </div>

                <ul className="space-y-1.5 text-xs sm:text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed list-disc pr-4">
                  <li>
                    <strong>نظام عقوبات رايق ولطيف 🎭:</strong> عقوبات محترمة وممتعة للجميع مع 3 مستويات (رايق وخفيف، ضحك ومواقف، حماس وتحدي) وزر <strong>«بدّل العقاب»</strong> بدون تكرار.
                  </li>
                  <li>
                    <strong>تطوير كورة الشارع ⚽:</strong> ملعب بمنظور كامل داخل الشاشة، مرمى أدق وأصغر، تصادم محكم للحواجز، وسرعة 60fps ناعمة.
                  </li>
                  <li>
                    <strong>ثبات اللاعبين وأماكن 2D:</strong> حفظ الأسماء والأدوار والمقاعد بدقة بين جميع الألعاب مع تحسينات الصوت، الزووم 🔍، ورقم الإصدار التلقائي.
                  </li>
                </ul>
              </div>

              {/* v3.0 */}
              <div className="rounded-2xl bg-[#F0FDFA]/90 dark:bg-teal-950/40 border border-[#99F6E4] dark:border-teal-800/70 p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span dir="ltr" className="text-base font-black text-[#0F766E] dark:text-teal-300">
                      v3.0
                    </span>
                    <span className="text-xs sm:text-sm font-black text-[#0D9488] dark:text-teal-200">
                      التحديث الضخم 🚀
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  <span className="rounded-lg bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-200 px-2 py-0.5 text-[10px] font-black">
                    ألعاب جديدة 🔥
                  </span>
                  <span className="rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 px-2 py-0.5 text-[10px] font-black">
                    تطوير ذكي ⚡
                  </span>
                  <span className="rounded-lg bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 px-2 py-0.5 text-[10px] font-black">
                    صوت ومؤثرات 🔊
                  </span>
                </div>

                <ul className="space-y-1.5 text-xs sm:text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed list-disc pr-4">
                  <li>
                    <strong>3 ألعاب أركيد 2D جديدة:</strong> <strong>إنت ورزقك 🎲</strong> (جسر
                    الأزاز، طريق الذاكرة، ومتاهة الضباب بشاشة ثابتة)،{' '}
                    <strong>حرب الدبابات 🛡️</strong> و<strong>الضرب العمياني 🌑</strong> بنظام
                    التصويب بالسحب والإطلاق عند رفع الصباع وتهدئة 0.8ث!
                  </li>
                  <li>
                    <strong>3 ألعاب كروت ولوحة مصرية:</strong> <strong>سكرو 👑</strong> بكروت
                    مصرية مخصصة، <strong>كوتشينة - بصرة 🃏</strong> بطيران الكروت للرابح، و
                    <strong>بنك الحظ 🏛️</strong> بإدارة الأملاك وتحديد الخانة النشطة!
                  </li>
                  <li>
                    <strong>تطوير ١ في المليون ✨:</strong> نظام ندرة احترافي (Pointless) من 4
                    مستويات بأكثر من 80 موضوعاً ومؤشر ندرة حي حتى جائزة +10 نقط!
                  </li>
                  <li>
                    <strong>تطوير زووم 🔍 والمحتوى:</strong> زووم 500% على 18 ثانية و50 رسمة مع زر
                    &quot;تلميح 💡&quot; بعد 8 ثواني + تغيير فوري للسؤال في تحدي الأسئلة!
                  </li>
                  <li>
                    <strong>مؤثرات صوتية شاملة (GameFX) وتحسين التجربة:</strong> دقات حماسية،
                    اهتزاز، وأزرار &quot;العب تاني&quot; و&quot;الرئيسية&quot; في كل شاشات النتائج.
                  </li>
                </ul>
              </div>

              {/* v2.0 */}
              <div className="rounded-2xl bg-[#F0FDFA]/90 dark:bg-teal-950/40 border border-[#99F6E4] dark:border-teal-800/70 p-4">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2">
                    <span dir="ltr" className="text-base font-black text-[#0F766E] dark:text-teal-300">
                      v2.0
                    </span>
                    <span className="text-xs font-black text-[#0D9488] dark:text-teal-200">
                      تحديث القعدة الكبيرة ✨
                    </span>
                  </div>
                </div>
                <ul className="space-y-1.5 text-xs sm:text-sm font-bold text-[#334155] dark:text-slate-200 leading-relaxed list-disc pr-4">
                  <li>
                    إضافة لعبتي <strong>&quot;قول 3 بسرعة 🎯&quot;</strong> و{' '}
                    <strong>&quot;خمن الكلمة واوصفها 🎙️&quot;</strong> في قسم ألعاب القعدة بأكثر من 240
                    كارت وتحدي منوع (أفلام، أكلات، دول، حيوانات، مهن، ومواقف).
                  </li>
                  <li>
                    إضافة <strong>3 مضامير</strong> في سباق العربيات 🏎️: كلاسيك 🌿، الصحراء 🏜️
                    (رملة بتبطّأ العربية)، والجليد ❄️ (انزلاق ودريفت).
                  </li>
                  <li>
                    تحديث سرقة الدجاج 🐔 بالخبط المباشر وصعقة دوخة لمدة ثانيتين بنجوم دوّارة، وتحسين
                    استجابة أزرار خلاويص 🕵️‍♂️ متعددة اللمس.
                  </li>
                  <li>
                    إضافة +200 كلمة وتحدي ولاعب جديد في كل الألعاب + منع تكرار الكروت المحفوظ
                    تلقائياً في جميع الأوضاع.
                  </li>
                </ul>
              </div>

              {/* v1.5 */}
              <div className="rounded-2xl bg-[#FFFBEB]/90 dark:bg-amber-950/40 border border-[#FDE68A] dark:border-amber-800/70 p-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span dir="ltr" className="text-base font-black text-[#B45309] dark:text-amber-300">
                      v1.5
                    </span>
                    <span className="text-xs font-black text-[#92400E] dark:text-amber-200">
                      السهرة الكاملة وقعدة اللاعيبة
                    </span>
                  </div>
                </div>
                <ul className="space-y-1.5 text-xs sm:text-sm font-bold text-[#475569] dark:text-slate-300 leading-relaxed list-disc pr-4">
                  <li>إضافة وضع السهرة الكاملة 🏆 (بطولات من 3 أو 5 أو 7 ألعاب وتتويج البطل).</li>
                  <li>إضافة قسم قعدة اللاعيبة ⚽ (8 تحديات كروية جماعية) ولعبة بدون كلام 🎭 بالجيروسكوب.</li>
                  <li>تطوير برج التوازن 🐘 وخلاويص بوضع الضلمة 🔦 والزومبي 🧟‍♂️.</li>
                </ul>
              </div>

              {/* v1.0 */}
              <div className="rounded-2xl bg-white/75 dark:bg-slate-900/60 border border-[#E7DEC8] dark:border-white/10 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span dir="ltr" className="text-base font-black text-[#475569] dark:text-slate-300">
                    v1.0
                  </span>
                  <span className="text-xs font-black text-[#64748B] dark:text-slate-400">
                    الإطلاق الأول لـ قعدة الشلة
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs sm:text-sm font-bold text-[#475569] dark:text-slate-300 leading-relaxed list-disc pr-4">
                  <li>إطلاق ألعاب القعدة الأساسية (الجاسوس، القنبلة، رسمة في 10 ثواني، المزور، محكمة الصحاب).</li>
                  <li>إطلاق تحدي الشاشة 2D ومكتبة الكلمات الخاصة ودعم التثبيت كتطبيق أوفلاين (PWA).</li>
                </ul>
              </div>
            </div>

            <div className="p-4 border-t border-[#E7DEC8]/70 dark:border-white/10 bg-white/40 dark:bg-[#0F172A]/50">
              <button
                type="button"
                onClick={closeChangelogModal}
                className="w-full min-h-[48px] rounded-2xl bakasa-btn-green text-white font-black text-base"
              >
                تمام، فهمت!
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
