import React, { useState } from 'react';
import { Dices, PartyPopper, Sparkles } from 'lucide-react';
import { PENALTY_INTENSITY_OPTIONS, PenaltyIntensity } from '../data/courtData';
import { drawCleanPenalty, usePenaltyIntensity } from '../utils/penaltySettings';
import { soundManager, triggerHaptic } from '../utils/soundManager';
import { PenaltyIntensitySelector } from './PenaltyIntensitySelector';

interface LoserPunishmentCardProps {
  loserNames: string[];
  onDareChange?: (dare: string | null) => void;
}

export const LoserPunishmentCard: React.FC<LoserPunishmentCardProps> = ({
  loserNames,
  onDareChange,
}) => {
  const [penaltyIntensity, setPenaltyIntensity] = usePenaltyIntensity();
  const [dare, setDare] = useState<string | null>(null);

  if (loserNames.length === 0) return null;

  const activeIntensityMeta =
    PENALTY_INTENSITY_OPTIONS.find((opt) => opt.id === penaltyIntensity) ??
    PENALTY_INTENSITY_OPTIONS[0];

  const handlePickDare = (targetIntensity: PenaltyIntensity = penaltyIntensity) => {
    soundManager.unlock();
    soundManager.play('sting');
    triggerHaptic([30, 30, 60]);
    const nextDare = drawCleanPenalty(targetIntensity, dare);
    setDare(nextDare);
    onDareChange?.(nextDare);
  };

  const handleIntensityChange = (next: PenaltyIntensity) => {
    setPenaltyIntensity(next);
    if (dare) {
      soundManager.play('powerup');
      const nextDare = drawCleanPenalty(next, dare);
      setDare(nextDare);
      onDareChange?.(nextDare);
    }
  };

  const label =
    loserNames.length === 1
      ? `المركز الأخير: ${loserNames[0]}`
      : `المركز الأخير (تعادل): ${loserNames.join(' و ')}`;

  return (
    <div
      dir="rtl"
      className="w-full mb-5 rounded-3xl bg-white dark:bg-[#1E293B] border-2 border-[#FDBA74] dark:border-amber-800/70 border-b-4 border-b-[#FF6B4A] dark:border-b-amber-950 p-4 shadow-md flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 flex items-center justify-center shrink-0">
            <PartyPopper className="w-5 h-5 text-[#D97706] dark:text-amber-300" />
          </div>
          <div className="text-right min-w-0">
            <div className="text-xs sm:text-sm font-black text-[#9A3412] dark:text-amber-300 truncate">
              {label}
            </div>
            <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
              تحدي لطيف وخفيف يضحّك القعدة من غير أي إحراج!
            </div>
          </div>
        </div>
      </div>

      {/* Intensity selector available before picking or when switching vibe */}
      <div className="rounded-2xl bg-[#FFF9F0] dark:bg-[#0F172A]/80 border border-[#E7DEC8] dark:border-[#334155] p-3">
        <PenaltyIntensitySelector
          value={penaltyIntensity}
          onChange={handleIntensityChange}
          title="اختار مستوى العقاب"
        />
      </div>

      {dare ? (
        <div className="flex flex-col gap-2.5">
          <div className="rounded-2xl bg-[#FFF8F3] dark:bg-amber-950/35 border-2 border-[#FED7AA] dark:border-amber-800/60 p-3.5 text-center">
            <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#D94E30] dark:text-amber-300 mb-1.5">
              <span>{activeIntensityMeta.badgeEmoji}</span>
              <span>تحدي {activeIntensityMeta.label} للخسران</span>
            </div>
            <p className="text-sm sm:text-base font-black text-[#1E293B] dark:text-[#F8FAFC] leading-relaxed">
              {dare}
            </p>
          </div>

          <button
            type="button"
            onClick={() => handlePickDare(penaltyIntensity)}
            className="w-full min-h-[46px] rounded-2xl qada-btn-amber text-[#1E293B] text-sm sm:text-base font-black flex items-center justify-center gap-2 transition-all active:scale-95"
          >
            <Dices className="w-4 h-4" />
            <span>بدّل العقاب</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => handlePickDare(penaltyIntensity)}
          className="w-full min-h-[48px] rounded-2xl bakasa-btn-red text-white text-sm sm:text-base font-black flex items-center justify-center gap-2 transition-transform active:scale-95"
        >
          <Sparkles className="w-5 h-5" />
          <span>اختار عقاب لطيف للخسران 🎭</span>
        </button>
      )}
    </div>
  );
};

