import React, { useState } from 'react';
import { ArrowLeftRight, ArrowRight, Clock, Home, Layers, Play, Smartphone } from 'lucide-react';
import { useGoHome } from '../../contexts/NavigationContext';
import { useTapGuard } from '../../hooks/useAntiDoubleTap';
import {
  ALL_CORNER_SLOTS,
  ARCADE_COLORS,
  ArcadePlayer,
  CORNER_SLOT_META,
  CornerSlot,
  resolveCornerPlacements,
} from '../../types/arcade';
import { formatNumber } from '../../utils/formatNumber';
import { soundManager } from '../../utils/soundManager';

interface DurationOption {
  value: number;
  label: string;
}

interface ArcadePreGameSetupProps {
  title: string;
  subtitle: string;
  players: ArcadePlayer[];
  accentBgClass?: string;
  icon: React.ReactNode;
  roundOptions?: number[];
  defaultRounds?: number;
  durationLabel?: string;
  durationOptions?: DurationOption[];
  defaultDuration?: number;
  customConfigSlot?: React.ReactNode;
  onStartSeries: (totalRounds: number, roundDurationOrLaps: number) => void;
  onBack: () => void;
  onEditPlayers?: () => void;
  onUpdatePlayerName?: (id: string, name: string) => void;
  onAssignSeat?: (playerId: string, slot: CornerSlot) => void;
}

const PRE_SLOT_POS_CLASSES: Record<CornerSlot, string> = {
  'top-left': 'top-2 left-2',
  'top-right': 'top-2 right-2',
  'bottom-left': 'bottom-2 left-2',
  'bottom-right': 'bottom-2 right-2',
};

export const ArcadePreGameSetup: React.FC<ArcadePreGameSetupProps> = ({
  title,
  subtitle,
  players,
  accentBgClass = 'bg-gradient-to-br from-[#FF6B4A] to-[#F59E0B]',
  icon,
  roundOptions = [3, 5, 7],
  defaultRounds = 3,
  durationLabel,
  durationOptions,
  defaultDuration,
  customConfigSlot,
  onStartSeries,
  onBack,
  onEditPlayers,
  onUpdatePlayerName,
  onAssignSeat,
}) => {
  const guard = useTapGuard(400);
  const goHome = useGoHome();
  const [selectedRounds, setSelectedRounds] = useState<number>(defaultRounds);
  const [selectedDuration, setSelectedDuration] = useState<number>(
    defaultDuration ?? durationOptions?.[0]?.value ?? 30
  );
  const [selectedSeatPlayerId, setSelectedSeatPlayerId] = useState<string | null>(null);

  const cornerPlacements = onAssignSeat ? resolveCornerPlacements(players) : [];
  const slotToPlayer = new Map<CornerSlot, ArcadePlayer>();
  if (onAssignSeat) {
    players.forEach((p, idx) => {
      const slot = cornerPlacements[idx]?.slot;
      if (slot) slotToPlayer.set(slot, p);
    });
  }

  const handleCornerTap = (slot: CornerSlot) => {
    if (!onAssignSeat) return;
    soundManager.play('click');
    const occ = slotToPlayer.get(slot);
    if (!selectedSeatPlayerId) {
      if (occ) setSelectedSeatPlayerId(occ.id);
      return;
    }
    if (occ && occ.id === selectedSeatPlayerId) {
      setSelectedSeatPlayerId(null);
      return;
    }
    onAssignSeat(selectedSeatPlayerId, slot);
    setSelectedSeatPlayerId(null);
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col">
      <header className="w-full max-w-xl mx-auto px-4 pt-4 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={guard(() => {
              soundManager.play('click');
              onBack();
            })}
            aria-label="رجوع"
            className="min-h-[42px] px-2.5 sm:px-3 rounded-2xl qada-glass-pill hover:brightness-105 flex items-center gap-1 text-xs sm:text-sm font-black text-[#1E293B] dark:text-[#F8FAFC] whitespace-nowrap"
          >
            <ArrowRight className="w-4 h-4 shrink-0" />
            <span>رجوع</span>
          </button>
          {goHome && (
            <button
              type="button"
              onClick={guard(() => {
                soundManager.play('click');
                goHome();
              })}
              aria-label="الرئيسية"
              className="min-h-[42px] px-2.5 sm:px-3 rounded-2xl qada-glass-pill hover:brightness-105 flex items-center gap-1 text-xs sm:text-sm font-black text-[#0D9488] dark:text-[#2DD4BF] whitespace-nowrap"
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>الرئيسية</span>
            </button>
          )}
        </div>

        <h1 className="text-lg sm:text-2xl font-black text-[#1E293B] dark:text-[#F8FAFC] truncate">
          {title}
        </h1>
        <div className="w-4 shrink-0" />
      </header>

      <main className="flex-1 w-full max-w-md mx-auto px-4 py-6 flex flex-col items-center justify-center text-center">
        <div
          className={`w-28 h-28 mb-5 rounded-3xl ${accentBgClass} border-2 border-white dark:border-white/80 flex items-center justify-center shadow-xl animate-float-slow`}
        >
          {icon}
        </div>

        <h2 className="text-2xl sm:text-3xl font-black text-[#1E293B] dark:text-[#F8FAFC] mb-2">
          {title}
        </h2>
        <p className="text-sm sm:text-base font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed mb-6">
          {subtitle}
        </p>

        {/* Active players & optional inline 2D seat/name configurator */}
        <div className="w-full mb-5">
          {(onEditPlayers || onAssignSeat || onUpdatePlayerName) && (
            <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
              <span className="text-xs font-black text-[#64748B] dark:text-[#94A3B8]">
                اللاعبون المشاركون ({formatNumber(players.length)})
              </span>
              {onEditPlayers && (
                <button
                  type="button"
                  onClick={() => {
                    soundManager.play('click');
                    onEditPlayers();
                  }}
                  className="text-xs font-black text-[#0D9488] dark:text-[#2DD4BF] px-2.5 py-1 rounded-xl bg-[#F0FDFA] dark:bg-teal-950/50 border border-[#99F6E4] dark:border-teal-800"
                >
                  {onAssignSeat ? 'تعديل اللاعبين والألوان' : 'تعديل / إضافة لاعبين (2–20)'}
                </button>
              )}
            </div>
          )}

          {onAssignSeat ? (
            <div className="w-full rounded-2xl qada-card p-3 flex flex-col gap-3 text-right">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-[#FF6B4A]" />
                  <span>أماكن الشاشة والأسماء:</span>
                </span>
                <span className="text-[10px] font-extrabold text-[#0D9488] dark:text-[#2DD4BF] flex items-center gap-1">
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>
                    {selectedSeatPlayerId ? 'اضغط الزاوية للتبديل' : 'اضغط زاوية للتبديل'}
                  </span>
                </span>
              </div>

              <div
                dir="ltr"
                className="relative w-full h-[126px] rounded-xl bg-[#FFF5E8] dark:bg-[#0F172A] border-2 border-[#D9CCB8] dark:border-[#334155] overflow-hidden flex items-center justify-center"
              >
                <span className="text-[10px] font-extrabold text-[#94A3B8] pointer-events-none">
                  ساحة اللعب
                </span>
                {ALL_CORNER_SLOTS.map((slot) => {
                  const occ = slotToPlayer.get(slot);
                  const meta = CORNER_SLOT_META[slot];
                  if (occ) {
                    const theme = ARCADE_COLORS[occ.colorId];
                    const isSel = selectedSeatPlayerId === occ.id;
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => handleCornerTap(slot)}
                        style={{ backgroundColor: theme.hex, color: theme.textOnColor }}
                        className={`absolute ${PRE_SLOT_POS_CLASSES[slot]} min-w-[92px] max-w-[126px] min-h-[38px] rounded-xl border-2 px-2 py-1 text-center shadow transition-transform active:scale-95 ${
                          isSel
                            ? 'border-[#FACC15] ring-2 ring-[#FACC15] scale-105 z-10'
                            : 'border-white/90'
                        }`}
                      >
                        <div className="text-[11px] font-black truncate">{occ.name || '...'}</div>
                        <div className="text-[9px] font-bold opacity-85">{meta.label}</div>
                      </button>
                    );
                  }
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={!selectedSeatPlayerId}
                      onClick={() => handleCornerTap(slot)}
                      className={`absolute ${PRE_SLOT_POS_CLASSES[slot]} min-w-[84px] min-h-[36px] rounded-xl border border-dashed px-2 py-1 text-[9px] font-black transition-all ${
                        selectedSeatPlayerId
                          ? 'border-[#14B8A6] bg-[#14B8A6]/15 text-[#0F766E] dark:text-[#5EEAD4]'
                          : 'border-[#CBD5E1] dark:border-[#334155] text-[#94A3B8]'
                      }`}
                    >
                      {selectedSeatPlayerId ? 'انقل هنا' : meta.label}
                    </button>
                  );
                })}
              </div>

              {onUpdatePlayerName && (
                <div className="grid grid-cols-2 gap-2">
                  {players.map((p, idx) => {
                    const theme = ARCADE_COLORS[p.colorId];
                    const seatLabel = cornerPlacements[idx]?.label;
                    return (
                      <div
                        key={p.id}
                        className="flex items-center gap-1.5 rounded-xl bg-[#FFF9F0] dark:bg-[#0F172A] border border-[#E7DEC8] dark:border-[#334155] px-2 py-1"
                      >
                        <span
                          style={{ backgroundColor: theme.hex }}
                          className="w-3 h-3 rounded-full shrink-0 border border-white"
                        />
                        <input
                          type="text"
                          value={p.name}
                          maxLength={16}
                          aria-label={`اسم ${p.name}`}
                          onChange={(e) => onUpdatePlayerName(p.id, e.target.value)}
                          className="w-full min-h-[34px] bg-transparent text-xs font-extrabold text-[#1E293B] dark:text-[#F8FAFC] outline-none"
                        />
                        {seatLabel && (
                          <span className="text-[9px] font-bold text-[#64748B] dark:text-[#94A3B8] shrink-0">
                            {seatLabel.split(' ')[1] ?? seatLabel}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="w-full flex items-center justify-center gap-2 flex-wrap">
              {players.map((p) => {
                const theme = ARCADE_COLORS[p.colorId];
                return (
                  <div
                    key={p.id}
                    className="flex items-center gap-1.5 rounded-xl bg-white dark:bg-[#1E293B] border-2 border-[#E7DEC8] dark:border-[#334155] px-3 py-1.5 text-xs font-extrabold text-[#1E293B] dark:text-[#F8FAFC] shadow-sm"
                  >
                    <span
                      style={{ backgroundColor: theme.hex }}
                      className="w-3 h-3 rounded-full border border-white shadow-sm shrink-0"
                    />
                    <span>{p.name}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Series Rounds & Duration Setup Card */}
        <div className="w-full rounded-3xl qada-card p-4 mb-7 flex flex-col gap-4 text-right">
          <div>
            <div className="text-xs sm:text-sm font-extrabold text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-2 mb-2.5">
              <Layers className="w-4 h-4 text-[#FF6B4A]" />
              <span>عدد الجولات المتتالية:</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {roundOptions.map((rounds) => {
                const active = selectedRounds === rounds;
                return (
                  <button
                    key={rounds}
                    type="button"
                    onClick={() => {
                      soundManager.play('click');
                      setSelectedRounds(rounds);
                    }}
                    className={`min-h-[46px] rounded-xl text-sm font-black tabular-nums transition-all ${
                      active
                        ? 'bakasa-btn-green text-white'
                        : 'bg-[#FFF9F0] dark:bg-[#0F172A] text-[#64748B] dark:text-[#94A3B8] hover:bg-[#FFF3E0] dark:hover:bg-[#334155] hover:text-[#1E293B] dark:hover:text-[#F8FAFC] border-2 border-[#E7DEC8] dark:border-[#334155]'
                    }`}
                  >
                    {formatNumber(rounds)} جولات
                  </button>
                );
              })}
            </div>
          </div>

          {durationOptions && durationOptions.length > 0 && (
            <div className="pt-3 border-t border-[#F1E8DA] dark:border-[#334155]">
              <div className="text-xs sm:text-sm font-extrabold text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-2 mb-2.5">
                <Clock className="w-4 h-4 text-[#14B8A6]" />
                <span>{durationLabel ?? 'مدة كل جولة:'}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {durationOptions.map((opt) => {
                  const active = selectedDuration === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        soundManager.play('click');
                        setSelectedDuration(opt.value);
                      }}
                      className={`min-h-[46px] rounded-xl text-sm font-black tabular-nums transition-all ${
                        active
                          ? 'qada-btn-teal text-white'
                          : 'bg-[#FFF9F0] dark:bg-[#0F172A] text-[#64748B] dark:text-[#94A3B8] hover:bg-[#FFF3E0] dark:hover:bg-[#334155] hover:text-[#1E293B] dark:hover:text-[#F8FAFC] border-2 border-[#E7DEC8] dark:border-[#334155]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {customConfigSlot}

          <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] text-center pt-1">
            الجولات بتبدأ ورا بعض تلقائياً من غير ما ترجع للقائمة!
          </p>
        </div>

        <button
          type="button"
          onClick={guard(() => {
            soundManager.unlock();
            soundManager.play('next');
            onStartSeries(selectedRounds, selectedDuration);
          })}
          className="w-full max-w-[280px] min-h-[58px] rounded-2xl bakasa-btn-green text-white text-xl font-black flex items-center justify-center gap-2.5 transition-transform active:scale-95"
        >
          <Play className="w-6 h-6 fill-current" />
          <span>ابدأ التحدي!</span>
        </button>
      </main>
    </div>
  );
};
