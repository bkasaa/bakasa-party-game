import React, { useId } from 'react';

export type SkrewCardKind =
  | 'number'
  | 'minus1'
  | 'skrew0'
  | 'plus20'
  | 'peek_own'
  | 'peek_opp'
  | 'see_and_swap'
  | 'kaab_dayer'
  | 'basra_discard'
  | 'harami'
  | 'ala_kefak';

export interface SkrewCardVisualData {
  kind: SkrewCardKind;
  numberValue?: number; // 1..10 for kind === 'number'
  points: number;
  title: string;
}

/**
 * Custom vector card back inspired by classic Egyptian Skrew ("سكرو - صاحب صاحبه"):
 * deep purple/magenta gradient, diagonal lightning beam, corner halftone dot grids,
 * gold seal badge, and bold angled 3D Arabic "سكرو" lettering.
 */
export const SkrewCardBackSvg: React.FC<{ className?: string }> = ({ className = 'w-full h-full' }) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `skrew_back_bg_${uid}`;
  const titleGradId = `skrew_title_${uid}`;
  const boltGradId = `skrew_bolt_${uid}`;

  return (
    <svg
      viewBox="0 0 140 200"
      className={className}
      role="img"
      aria-label="ظهر كارت سكرو"
    >
      <defs>
        <linearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1E083A" />
          <stop offset="48%" stopColor="#5B167E" />
          <stop offset="100%" stopColor="#9D174D" />
        </linearGradient>
        <linearGradient id={boltGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#EC4899" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#F43F5E" stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id={titleGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#FB7185" />
        </linearGradient>
      </defs>

      {/* Outer white playing-card rim */}
      <rect x="0" y="0" width="140" height="200" rx="14" fill="#FFFFFF" />
      <rect x="6" y="6" width="128" height="188" rx="10" fill={`url(#${bgId})`} />

      {/* Diagonal lightning/chevron accent stripe */}
      <polygon points="18,16 112,48 70,104 124,132 32,184 56,112 12,86" fill={`url(#${boltGradId})`} />

      {/* Subtle corner halftone dots */}
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3].map((c) => (
          <circle
            key={`bl_${r}_${c}`}
            cx={16 + c * 8}
            cy={162 + r * 8}
            r={2.2 - r * 0.25}
            fill={c % 2 === 0 ? '#FACC15' : '#FB923C'}
            opacity="0.72"
          />
        ))
      )}
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3].map((c) => (
          <circle
            key={`tr_${r}_${c}`}
            cx={102 + c * 8}
            cy={16 + r * 8}
            r={1.9}
            fill="#F472B6"
            opacity="0.45"
          />
        ))
      )}

      {/* Inner dashed gold orbit frame */}
      <circle cx="70" cy="100" r="52" fill="none" stroke="#FDE047" strokeOpacity="0.3" strokeWidth="1.5" strokeDasharray="5 4" />
      <circle cx="70" cy="100" r="41" fill="#1E083A" fillOpacity="0.32" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1" />

      {/* Gold crest seal top-right */}
      <g transform="translate(106, 28)">
        <circle cx="0" cy="0" r="12" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.5" />
        <polygon points="0,-7 2,-2 7,-2 3,1 5,6 0,3 -5,6 -3,1 -7,-2 -2,-2" fill="#FFFBEB" />
      </g>

      {/* Main angled 3D Arabic "سكرو" title */}
      <g transform="translate(70, 96) rotate(-14)">
        <text
          x="3"
          y="8"
          textAnchor="middle"
          fontSize="36"
          fontWeight="900"
          fontFamily="Cairo, sans-serif"
          fill="#2E1065"
        >
          سكرو
        </text>
        <text
          x="0"
          y="4"
          textAnchor="middle"
          fontSize="36"
          fontWeight="900"
          fontFamily="Cairo, sans-serif"
          fill={`url(#${titleGradId})`}
          stroke="#FFFFFF"
          strokeWidth="1.4"
          paintOrder="stroke"
        >
          سكرو
        </text>
        <rect x="-34" y="16" width="68" height="18" rx="9" fill="#9D174D" stroke="#FDE047" strokeWidth="1.2" />
        <text
          x="0"
          y="29"
          textAnchor="middle"
          fontSize="10"
          fontWeight="800"
          fontFamily="Cairo, sans-serif"
          fill="#FEF9C3"
        >
          صاحب صاحبه
        </text>
      </g>
    </svg>
  );
};

/**
 * Box/Deck emblem banner for Skrew setup screen inspired by the Skrew game box.
 */
export const SkrewBoxHeaderSvg: React.FC<{ className?: string }> = ({ className = 'w-56 h-28' }) => {
  const uid = useId().replace(/:/g, '');
  const boxGradId = `skrew_box_${uid}`;
  const goldGradId = `skrew_box_gold_${uid}`;

  return (
    <svg viewBox="0 0 260 124" className={className} role="img" aria-label="شعار علبة سكرو">
      <defs>
        <linearGradient id={boxGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3B0764" />
          <stop offset="55%" stopColor="#7E22CE" />
          <stop offset="100%" stopColor="#BE185D" />
        </linearGradient>
        <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#F97316" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="252" height="116" rx="22" fill={`url(#${boxGradId})`} stroke="#FDE047" strokeWidth="2.5" />
      <polygon points="18,14 96,42 52,108 16,108" fill="#F43F5E" opacity="0.22" />
      <polygon points="185,12 246,12 246,98 164,62" fill="#EC4899" opacity="0.24" />
      <circle cx="130" cy="62" r="46" fill="none" stroke="#FDE047" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="5 4" />

      {/* Mini floating cards */}
      <g transform="translate(36, 26) rotate(-14)">
        <rect x="0" y="0" width="26" height="36" rx="4" fill="#16A34A" stroke="#FFFFFF" strokeWidth="1.5" />
        <text x="13" y="23" textAnchor="middle" fontSize="13" fontWeight="900" fill="#FEF08A">-1</text>
      </g>
      <g transform="translate(198, 22) rotate(13)">
        <rect x="0" y="0" width="26" height="36" rx="4" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.5" />
        <text x="13" y="22" textAnchor="middle" fontSize="11" fontWeight="900" fill="#FFFFFF">+20</text>
      </g>

      {/* Gold seal */}
      <g transform="translate(218, 92)">
        <circle cx="0" cy="0" r="14" fill="#F59E0B" stroke="#FEF9C3" strokeWidth="1.5" />
        <text x="0" y="3.5" textAnchor="middle" fontSize="8" fontWeight="900" fill="#451A03">أصلي</text>
      </g>

      {/* Main Title */}
      <g transform="translate(130, 62) rotate(-6)">
        <text
          x="3"
          y="10"
          textAnchor="middle"
          fontSize="44"
          fontWeight="900"
          fontFamily="Cairo, sans-serif"
          fill="#2E1065"
        >
          سكرو
        </text>
        <text
          x="0"
          y="6"
          textAnchor="middle"
          fontSize="44"
          fontWeight="900"
          fontFamily="Cairo, sans-serif"
          fill={`url(#${goldGradId})`}
          stroke="#FFFFFF"
          strokeWidth="1.8"
          paintOrder="stroke"
        >
          سكرو
        </text>
      </g>
      <rect x="78" y="88" width="104" height="22" rx="11" fill="#4C1D95" stroke="#FDE047" strokeWidth="1.2" />
      <text
        x="130"
        y="103"
        textAnchor="middle"
        fontSize="11"
        fontWeight="900"
        fontFamily="Cairo, sans-serif"
        fill="#FEF08A"
      >
        صاحب صاحبه
      </text>
    </svg>
  );
};

/**
 * Shared stepped corner frame inspired by the Egyptian Skrew deck cards.
 */
const SteppedPurpleFrame: React.FC<{ cornerLabel: string }> = ({ cornerLabel }) => (
  <>
    <rect x="0" y="0" width="140" height="200" rx="14" fill="#432864" />
    {/* Outer stepped cutout border */}
    <path
      d="M 28 11 H 112 L 112 18 H 122 V 28 H 129 V 172 H 122 V 182 H 112 V 189 H 28 V 182 H 18 V 172 H 11 V 28 H 18 V 18 H 28 Z"
      fill="#F8F7FA"
    />
    {/* Thin inner purple line */}
    <rect
      x="16"
      y="22"
      width="108"
      height="156"
      rx="6"
      fill="none"
      stroke="#432864"
      strokeWidth="1"
      strokeOpacity="0.22"
    />
    {/* Top-left corner number badge */}
    <rect x="6" y="6" width="28" height="22" rx="6" fill="#432864" />
    <text
      x="20"
      y="22"
      textAnchor="middle"
      fontSize="14"
      fontWeight="900"
      fontFamily="Cairo, sans-serif"
      fill="#FFFFFF"
    >
      {cornerLabel}
    </text>
    {/* Bottom-right inverted corner number badge */}
    <g transform="translate(140, 200) rotate(180)">
      <rect x="6" y="6" width="28" height="22" rx="6" fill="#432864" />
      <text
        x="20"
        y="22"
        textAnchor="middle"
        fontSize="14"
        fontWeight="900"
        fontFamily="Cairo, sans-serif"
        fill="#FFFFFF"
      >
        {cornerLabel}
      </text>
    </g>
  </>
);

export const SkrewCardFaceSvg: React.FC<{
  card: SkrewCardVisualData;
  className?: string;
}> = ({ card, className = 'w-full h-full' }) => {
  const uid = useId().replace(/:/g, '');

  // 1. GREEN -1 CARD
  if (card.kind === 'minus1') {
    return (
      <svg viewBox="0 0 140 200" className={className} role="img" aria-label="كارت سكرو -1">
        <rect x="0" y="0" width="140" height="200" rx="14" fill="#FFFFFF" />
        <rect x="5" y="5" width="130" height="190" rx="11" fill="#15803D" />
        {/* Scalloped inner border */}
        <rect x="13" y="13" width="114" height="174" rx="10" fill="#F0FDF4" stroke="#16A34A" strokeWidth="2.5" strokeDasharray="6 3" />
        <ellipse cx="70" cy="100" rx="44" ry="58" fill="#15803D" />

        {/* Corner -1 badges */}
        <text x="23" y="31" textAnchor="middle" fontSize="14" fontWeight="900" fill="#15803D">-1</text>
        <g transform="translate(140,200) rotate(180)">
          <text x="23" y="31" textAnchor="middle" fontSize="14" fontWeight="900" fill="#15803D">-1</text>
        </g>

        {/* Gold stars */}
        <polygon points="88,46 91,53 98,53 92,58 94,65 88,61 82,65 84,58 78,53 85,53" fill="#FACC15" />
        <polygon points="52,135 55,142 62,142 56,147 58,154 52,150 46,154 48,147 42,142 49,142" fill="#FACC15" />

        {/* Big slanted yellow -1 */}
        <g transform="translate(70, 104) rotate(-18)">
          <text
            x="2"
            y="14"
            textAnchor="middle"
            fontSize="54"
            fontWeight="900"
            fontFamily="Cairo, sans-serif"
            fill="#064E3B"
          >
            -1
          </text>
          <text
            x="0"
            y="10"
            textAnchor="middle"
            fontSize="54"
            fontWeight="900"
            fontFamily="Cairo, sans-serif"
            fill="#FACC15"
            stroke="#FEF9C3"
            strokeWidth="1.5"
            paintOrder="stroke"
          >
            -1
          </text>
        </g>
        <text x="70" y="176" textAnchor="middle" fontSize="11" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#15803D">
          نقطة عكسيّة
        </text>
      </svg>
    );
  }

  // 2. RED +20 PENALTY CARD
  if (card.kind === 'plus20') {
    return (
      <svg viewBox="0 0 140 200" className={className} role="img" aria-label="كارت عقاب +20">
        <rect x="0" y="0" width="140" height="200" rx="14" fill="#FFFFFF" />
        <rect x="5" y="5" width="130" height="190" rx="11" fill="#B91C1C" />
        <rect x="13" y="13" width="114" height="174" rx="10" fill="#FFF1F2" stroke="#DC2626" strokeWidth="2.5" strokeDasharray="6 3" />

        {/* Red center block */}
        <g transform="translate(70, 100) rotate(-12)">
          <rect x="-40" y="-56" width="80" height="112" rx="10" fill="#B91C1C" />
        </g>

        {/* Green comic paint splashes matching reference */}
        <circle cx="42" cy="54" r="10" fill="#22C55E" opacity="0.88" />
        <circle cx="32" cy="64" r="4" fill="#22C55E" />
        <circle cx="100" cy="144" r="11" fill="#22C55E" opacity="0.88" />
        <circle cx="112" cy="134" r="4" fill="#22C55E" />

        {/* Corner +20 */}
        <text x="27" y="31" textAnchor="middle" fontSize="13" fontWeight="900" fill="#B91C1C">+20</text>
        <g transform="translate(140,200) rotate(180)">
          <text x="27" y="31" textAnchor="middle" fontSize="13" fontWeight="900" fill="#B91C1C">+20</text>
        </g>

        {/* Big slanted +20 */}
        <g transform="translate(70, 104) rotate(-14)">
          <text
            x="2"
            y="14"
            textAnchor="middle"
            fontSize="40"
            fontWeight="900"
            fontFamily="Cairo, sans-serif"
            fill="#450A0A"
          >
            +20
          </text>
          <text
            x="0"
            y="10"
            textAnchor="middle"
            fontSize="40"
            fontWeight="900"
            fontFamily="Cairo, sans-serif"
            fill="#4ADE80"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            paintOrder="stroke"
          >
            +20
          </text>
        </g>
        <text x="70" y="177" textAnchor="middle" fontSize="11" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#B91C1C">
          عقاب تقيل
        </text>
      </svg>
    );
  }

  // 3. RED SKREW (0 POINTS) CARD
  if (card.kind === 'skrew0') {
    return (
      <svg viewBox="0 0 140 200" className={className} role="img" aria-label="كارت سكرو 0 نقطة">
        <rect x="0" y="0" width="140" height="200" rx="14" fill="#FFFFFF" />
        <rect x="5" y="5" width="130" height="190" rx="11" fill="#B91C1C" />
        <rect x="13" y="13" width="114" height="174" rx="10" fill="none" stroke="#FEE2E2" strokeWidth="2" strokeDasharray="5 3" />

        {/* Corner 0 badges */}
        <text x="24" y="32" textAnchor="middle" fontSize="15" fontWeight="900" fill="#FEF08A">0</text>
        <g transform="translate(140,200) rotate(180)">
          <text x="24" y="32" textAnchor="middle" fontSize="15" fontWeight="900" fill="#FEF08A">0</text>
        </g>

        {/* Sunburst rays top & bottom */}
        <path d="M 70 20 L 65 36 M 52 24 L 58 38 M 88 24 L 82 38" stroke="#FCA5A5" strokeWidth="2" strokeLinecap="round" />

        {/* Stepped pyramid / staircase graphic from reference card */}
        <g fill="#FFFFFF">
          <polygon points="50,152 90,152 84,142 56,142" />
          <polygon points="54,138 86,138 81,129 59,129" />
          <polygon points="58,125 82,125 78,116 62,116" />
          <polygon points="62,112 78,112 75,104 65,104" />
          <polygon points="65,100 75,100 72,92 68,92" />
        </g>

        {/* Bold arched Arabic سكرو banner */}
        <g transform="translate(70, 74) rotate(-8)">
          <text
            x="0"
            y="8"
            textAnchor="middle"
            fontSize="32"
            fontWeight="900"
            fontFamily="Cairo, sans-serif"
            fill="#FFFFFF"
            stroke="#7F1D1D"
            strokeWidth="2"
            paintOrder="stroke"
          >
            سكرو
          </text>
        </g>

        <rect x="34" y="160" width="72" height="18" rx="9" fill="#7F1D1D" />
        <text x="70" y="173" textAnchor="middle" fontSize="10" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#FEF08A">
          صفر نقطة
        </text>
      </svg>
    );
  }

  // 4. NUMBER CARDS (1..10)
  if (card.kind === 'number') {
    const val = card.numberValue ?? card.points;
    const label = String(val);
    const ringGradId = `num_ring_${uid}`;
    return (
      <svg viewBox="0 0 140 200" className={className} role="img" aria-label={`كارت رقم ${val}`}>
        <defs>
          <linearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6D28D9" />
            <stop offset="100%" stopColor="#3B0764" />
          </linearGradient>
        </defs>
        <SteppedPurpleFrame cornerLabel={label} />

        {/* Subtle geometric diamonds */}
        <polygon points="70,32 76,39 70,46 64,39" fill="#DDD6FE" />
        <polygon points="70,154 76,161 70,168 64,161" fill="#DDD6FE" />

        {/* Central emblem */}
        <circle cx="70" cy="100" r="38" fill="#F3E8FF" stroke={`url(#${ringGradId})`} strokeWidth="3.5" />
        <circle cx="70" cy="100" r="30" fill="#FFFFFF" stroke="#C4B5FD" strokeWidth="1.5" />

        <text
          x="70"
          y="115"
          textAnchor="middle"
          fontSize={val === 10 ? '42' : '48'}
          fontWeight="900"
          fontFamily="Cairo, sans-serif"
          fill="#3B0764"
        >
          {label}
        </text>
      </svg>
    );
  }

  // 5. ACTION CARDS (VALUE 10)
  return (
    <svg viewBox="0 0 140 200" className={className} role="img" aria-label={card.title}>
      <SteppedPurpleFrame cornerLabel="10" />

      {/* Card-specific bespoke center vector art */}
      {card.kind === 'peek_own' && (
        <g>
          {/* Hand peeking under own card */}
          <path d="M 52 24 C 52 38, 60 52, 62 56 L 78 56 C 80 50, 82 36, 82 24 Z" fill="#FDBA74" />
          <rect x="44" y="54" width="52" height="36" rx="5" fill="#1E1B4B" stroke="#6D28D9" strokeWidth="2" />
          <path d="M 60 72 Q 70 60 80 72 Q 70 84 60 72 Z" fill="#FFFFFF" />
          <circle cx="70" cy="72" r="4.5" fill="#432864" />
          <text x="70" y="114" textAnchor="middle" fontSize="20" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#2E1065">
            بص في
          </text>
          <text x="70" y="138" textAnchor="middle" fontSize="20" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#2E1065">
            ورقتك
          </text>
          <rect x="34" y="149" width="72" height="16" rx="8" fill="#EDE9FE" />
          <text x="70" y="160" textAnchor="middle" fontSize="9.5" fontWeight="800" fontFamily="Cairo, sans-serif" fill="#5B21B6">
            اكشف كارت ليك
          </text>
        </g>
      )}

      {card.kind === 'peek_opp' && (
        <g>
          {/* Wide peeking eyes scanning opponent card */}
          <rect x="46" y="34" width="48" height="34" rx="5" fill="#432864" />
          <ellipse cx="61" cy="51" rx="9" ry="6" fill="#FFFFFF" />
          <ellipse cx="79" cy="51" rx="9" ry="6" fill="#FFFFFF" />
          <circle cx="63" cy="51" r="3.2" fill="#1E1B4B" />
          <circle cx="81" cy="51" r="3.2" fill="#1E1B4B" />
          <path d="M 40 76 L 100 76" stroke="#7C3AED" strokeWidth="2.5" strokeDasharray="4 3" />
          <text x="70" y="106" textAnchor="middle" fontSize="20" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#2E1065">
            بص في
          </text>
          <text x="70" y="130" textAnchor="middle" fontSize="20" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#2E1065">
            ورقة غيرك
          </text>
          <rect x="30" y="145" width="80" height="16" rx="8" fill="#EDE9FE" />
          <text x="70" y="156" textAnchor="middle" fontSize="9.5" fontWeight="800" fontFamily="Cairo, sans-serif" fill="#5B21B6">
            اكشف كارت خصم
          </text>
        </g>
      )}

      {card.kind === 'see_and_swap' && (
        <g>
          {/* Hand + two cards + circular swap arrows */}
          <rect x="34" y="36" width="24" height="34" rx="4" fill="#1E1B4B" />
          <rect x="82" y="48" width="24" height="34" rx="4" fill="#6D28D9" />
          <path d="M 60 40 C 74 34, 86 38, 88 45" fill="none" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
          <polygon points="91,48 83,44 89,39" fill="#F59E0B" />
          <path d="M 80 78 C 66 84, 54 80, 52 73" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" />
          <polygon points="49,70 57,74 51,79" fill="#10B981" />
          <text x="70" y="114" textAnchor="middle" fontSize="22" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#2E1065">
            خد وهات
          </text>
          <rect x="28" y="128" width="84" height="28" rx="8" fill="#EDE9FE" />
          <text x="70" y="140" textAnchor="middle" fontSize="9" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#5B21B6">
            بص على كارت خصم
          </text>
          <text x="70" y="151" textAnchor="middle" fontSize="9" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#5B21B6">
            وبدّله لو حابب
          </text>
        </g>
      )}

      {card.kind === 'kaab_dayer' && (
        <g>
          {/* 4 cards arranged in a ring with ? marks */}
          {[
            { x: 58, y: 28 },
            { x: 94, y: 60 },
            { x: 58, y: 142 },
            { x: 22, y: 60 },
          ].map((pos, idx) => (
            <g key={idx} transform={`translate(${pos.x}, ${pos.y})`}>
              <rect x="0" y="0" width="24" height="30" rx="4" fill="#1E1B4B" />
              <text x="12" y="21" textAnchor="middle" fontSize="16" fontWeight="900" fill="#FDE047">?</text>
            </g>
          ))}
          <circle cx="70" cy="96" r="30" fill="#F3E8FF" stroke="#432864" strokeWidth="2" />
          <text x="70" y="92" textAnchor="middle" fontSize="17" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#2E1065">
            كعب
          </text>
          <text x="70" y="112" textAnchor="middle" fontSize="17" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#2E1065">
            داير
          </text>
        </g>
      )}

      {card.kind === 'basra_discard' && (
        <g>
          {/* Two rows of matching cards sliding into each other */}
          <rect x="34" y="42" width="20" height="28" rx="3" fill="#1E1B4B" />
          <path d="M 58 56 H 78" stroke="#432864" strokeWidth="2.5" strokeLinecap="round" />
          <polygon points="81,56 74,51 74,61" fill="#432864" />
          <rect x="85" y="42" width="20" height="28" rx="3" fill="#432864" />
          <rect x="89" y="46" width="20" height="28" rx="3" fill="#7C3AED" opacity="0.7" />

          <text x="70" y="106" textAnchor="middle" fontSize="26" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#2E1065">
            بصرة
          </text>

          <rect x="34" y="122" width="20" height="28" rx="3" fill="#1E1B4B" />
          <path d="M 58 136 H 78" stroke="#432864" strokeWidth="2.5" strokeLinecap="round" />
          <polygon points="81,136 74,131 74,141" fill="#432864" />
          <rect x="85" y="122" width="20" height="28" rx="3" fill="#10B981" />
          <text x="70" y="169" textAnchor="middle" fontSize="9.5" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#5B21B6">
            تخلّص من كارت ليك
          </text>
        </g>
      )}

      {card.kind === 'harami' && (
        <g>
          {/* Mirrored masked burglar top & bottom across central ring */}
          <g transform="translate(70, 48)">
            <circle cx="0" cy="0" r="14" fill="#FDBA74" />
            <path d="M -14 -4 Q 0 -20 14 -4 Z" fill="#1E1B4B" />
            <rect x="-13" y="-4" width="26" height="8" rx="3" fill="#1E1B4B" />
            <circle cx="-5" cy="0" r="2.2" fill="#FFFFFF" />
            <circle cx="5" cy="0" r="2.2" fill="#FFFFFF" />
          </g>
          <g transform="translate(70, 152) rotate(180)">
            <circle cx="0" cy="0" r="14" fill="#FDBA74" />
            <path d="M -14 -4 Q 0 -20 14 -4 Z" fill="#1E1B4B" />
            <rect x="-13" y="-4" width="26" height="8" rx="3" fill="#1E1B4B" />
            <circle cx="-5" cy="0" r="2.2" fill="#FFFFFF" />
            <circle cx="5" cy="0" r="2.2" fill="#FFFFFF" />
          </g>
          <circle cx="70" cy="100" r="32" fill="#FFFFFF" stroke="#432864" strokeWidth="3.5" />
          <text x="70" y="106" textAnchor="middle" fontSize="18" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#2E1065">
            الحرامي
          </text>
        </g>
      )}

      {card.kind === 'ala_kefak' && (
        <g>
          <circle cx="70" cy="92" r="34" fill="#FFFFFF" stroke="#432864" strokeWidth="3.5" />
          <text x="70" y="88" textAnchor="middle" fontSize="18" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#2E1065">
            على
          </text>
          <text x="70" y="109" textAnchor="middle" fontSize="18" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#2E1065">
            كيفك
          </text>
          {/* Two welcoming hands flanking */}
          <path d="M 24 128 L 46 116 L 52 124 L 30 138 Z" fill="#FDBA74" stroke="#432864" strokeWidth="1.2" />
          <path d="M 116 128 L 94 116 L 88 124 L 110 138 Z" fill="#FDBA74" stroke="#432864" strokeWidth="1.2" />
          <rect x="30" y="148" width="80" height="16" rx="8" fill="#EDE9FE" />
          <text x="70" y="159" textAnchor="middle" fontSize="9.5" fontWeight="900" fontFamily="Cairo, sans-serif" fill="#5B21B6">
            اختار أي ميزة!
          </text>
        </g>
      )}
    </svg>
  );
};
