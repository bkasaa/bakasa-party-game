import React from 'react';
import { Sparkles } from 'lucide-react';
import { PENALTY_INTENSITY_OPTIONS, PenaltyIntensity } from '../data/courtData';
import { soundManager, triggerHaptic } from '../utils/soundManager';

interface PenaltyIntensitySelectorProps {
  value: PenaltyIntensity;
  onChange: (next: PenaltyIntensity) => void;
  compact?: boolean;
  title?: string;
}

const ACTIVE_CLASSES: Record<PenaltyIntensity, string> = {
  chill: 'bg-emerald-500 text-white border-emerald-600 shadow-sm',
  goofy: 'bg-[#F59E0B] text-[#1E293B] border-amber-500 shadow-sm',
  energetic: 'bg-[#FF6B4A] text-white border-[#D94E30] shadow-sm',
};

export const PenaltyIntensitySelector: React.FC<PenaltyIntensitySelectorProps> = ({
  value,
  onChange,
  compact = false,
  title = 'مستوى العقوبات',
}) => {
  const activeOption =
    PENALTY_INTENSITY_OPTIONS.find((opt) => opt.id === value) ?? PENALTY_INTENSITY_OPTIONS[0];

  const handleSelect = (next: PenaltyIntensity) => {
    if (next === value) return;
    soundManager.unlock();
    soundManager.play('click');
    triggerHaptic(12);
    onChange(next);
  };

  return (
    <div dir="rtl" className="w-full flex flex-col gap-2 text-right">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-[#1E293B] dark:text-white">
          <Sparkles className="w-4 h-4 text-[#FF6B4A] shrink-0" />
          <span>{title}</span>
        </div>
        <span className="text-[11px] font-extrabold text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
          {activeOption.badgeEmoji} {activeOption.label}
        </span>
      </div>

      <div
        role="radiogroup"
        aria-label={title}
        className="grid grid-cols-3 gap-1.5"
      >
        {PENALTY_INTENSITY_OPTIONS.map((opt) => {
          const selected = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => handleSelect(opt.id)}
              className={`min-h-[44px] px-2 py-1.5 rounded-xl border text-[11px] sm:text-xs font-black whitespace-nowrap flex items-center justify-center gap-1 transition-all active:scale-95 ${
                selected
                  ? ACTIVE_CLASSES[opt.id]
                  : 'bg-[#FFF9F0] dark:bg-[#0F172A] border-[#E7DEC8] dark:border-[#334155] text-[#475569] dark:text-[#CBD5E1] hover:text-[#1E293B] dark:hover:text-white'
              }`}
            >
              <span aria-hidden="true">{opt.badgeEmoji}</span>
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {!compact && (
        <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] leading-snug">
          {activeOption.description}
        </p>
      )}
    </div>
  );
};
