import React, { useId } from 'react';

export type CardSuit = 'hearts' | 'diamonds' | 'spades' | 'clubs';
export type CardRank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

interface TraditionalPlayingCardSvgProps {
  suit: CardSuit;
  rank: CardRank;
  isKomi?: boolean;
  className?: string;
}

/**
 * Renders crisp vector suit glyph centered at (0, 0) in a ~20x20 local coordinate box.
 */
const SuitPipGlyph: React.FC<{ suit: CardSuit; fill: string; scale?: number }> = ({
  suit,
  fill,
  scale = 1,
}) => {
  if (suit === 'hearts') {
    return (
      <g transform={`scale(${scale})`} fill={fill}>
        <path d="M 0 9 C -4 5.5 -10 1 -10 -4 A 5.2 5.2 0 0 1 0 -5.5 A 5.2 5.2 0 0 1 10 -4 C 10 1 4 5.5 0 9 Z" />
      </g>
    );
  }
  if (suit === 'diamonds') {
    return (
      <g transform={`scale(${scale})`} fill={fill}>
        <polygon points="0,-10 8,0 0,10 -8,0" />
      </g>
    );
  }
  if (suit === 'spades') {
    return (
      <g transform={`scale(${scale})`} fill={fill}>
        <path d="M 0 -10 C -5 -5 -10 -1 -10 3 A 5 5 0 0 0 -1.5 6.8 L -3.5 10 H 3.5 L 1.5 6.8 A 5 5 0 0 0 10 3 C 10 -1 5 -5 0 -10 Z" />
      </g>
    );
  }
  // clubs
  return (
    <g transform={`scale(${scale})`} fill={fill}>
      <circle cx="0" cy="-5" r="4.8" />
      <circle cx="-5" cy="2.2" r="4.6" />
      <circle cx="5" cy="2.2" r="4.6" />
      <polygon points="0,0 -3.5,10 3.5,10" />
    </g>
  );
};

/**
 * Traditional symmetrical pip coordinates [x, y, inverted] inside 140x200 card viewBox.
 */
const PIP_LAYOUTS: Record<string, Array<[number, number, boolean]>> = {
  A: [[70, 100, false]],
  '2': [
    [70, 44, false],
    [70, 156, true],
  ],
  '3': [
    [70, 44, false],
    [70, 100, false],
    [70, 156, true],
  ],
  '4': [
    [47, 46, false],
    [93, 46, false],
    [47, 154, true],
    [93, 154, true],
  ],
  '5': [
    [47, 46, false],
    [93, 46, false],
    [70, 100, false],
    [47, 154, true],
    [93, 154, true],
  ],
  '6': [
    [47, 44, false],
    [93, 44, false],
    [47, 100, false],
    [93, 100, false],
    [47, 156, true],
    [93, 156, true],
  ],
  '7': [
    [47, 44, false],
    [93, 44, false],
    [70, 72, false],
    [47, 100, false],
    [93, 100, false],
    [47, 156, true],
    [93, 156, true],
  ],
  '8': [
    [47, 44, false],
    [93, 44, false],
    [70, 72, false],
    [47, 100, false],
    [93, 100, false],
    [70, 128, true],
    [47, 156, true],
    [93, 156, true],
  ],
  '9': [
    [47, 40, false],
    [93, 40, false],
    [47, 78, false],
    [93, 78, false],
    [70, 100, false],
    [47, 122, true],
    [93, 122, true],
    [47, 160, true],
    [93, 160, true],
  ],
  '10': [
    [47, 40, false],
    [93, 40, false],
    [70, 60, false],
    [47, 78, false],
    [93, 78, false],
    [47, 122, true],
    [93, 122, true],
    [70, 140, true],
    [47, 160, true],
    [93, 160, true],
  ],
};

/**
 * Custom mirrored Royal Court figure SVG for Jack (J), Queen (Q), and King (K)
 * styled after classic red/cobalt-blue/gold Bicycle playing cards.
 */
const CourtIllustrationHalf: React.FC<{
  rank: 'J' | 'Q' | 'K';
  suit: CardSuit;
  suitColor: string;
}> = ({ rank, suit, suitColor }) => {
  const isRed = suit === 'hearts' || suit === 'diamonds';
  const primaryGarb = isRed ? '#DC2626' : '#1D4ED8';
  const secondaryGarb = isRed ? '#1D4ED8' : '#DC2626';

  return (
    <g>
      {/* Ornate background medallion */}
      <rect x="30" y="26" width="80" height="74" fill="#FFFBEB" />
      <path d="M 30 98 L 70 72 L 110 98 Z" fill={secondaryGarb} fillOpacity="0.16" />

      {/* Suit crest in court corner */}
      <g transform="translate(42, 42)">
        <SuitPipGlyph suit={suit} fill={suitColor} scale={0.75} />
      </g>

      {/* Robes / Shoulders */}
      <path d="M 42 100 L 52 70 H 88 L 98 100 Z" fill={primaryGarb} stroke="#0F172A" strokeWidth="1.6" />
      <path d="M 57 70 L 70 100 L 83 70 Z" fill="#F59E0B" stroke="#0F172A" strokeWidth="1.4" />
      <circle cx="70" cy="83" r="3.5" fill={secondaryGarb} stroke="#0F172A" strokeWidth="1" />

      {/* Weapon / Flower on right side */}
      {rank === 'K' && (
        <g>
          <rect x="93" y="34" width="4" height="58" rx="1.5" fill="#E2E8F0" stroke="#0F172A" strokeWidth="1.3" />
          <rect x="88" y="76" width="14" height="4" rx="1.5" fill="#F59E0B" stroke="#0F172A" strokeWidth="1.1" />
        </g>
      )}
      {rank === 'Q' && (
        <g>
          <line x1="94" y1="54" x2="90" y2="96" stroke="#15803D" strokeWidth="2" />
          <circle cx="95" cy="50" r="6" fill="#EF4444" stroke="#0F172A" strokeWidth="1.2" />
          <circle cx="95" cy="50" r="2.2" fill="#FACC15" />
        </g>
      )}
      {rank === 'J' && (
        <g>
          <line x1="95" y1="36" x2="92" y2="96" stroke="#78350F" strokeWidth="2.2" />
          <polygon points="95,30 101,42 89,42" fill="#94A3B8" stroke="#0F172A" strokeWidth="1.2" />
        </g>
      )}

      {/* Royal Face */}
      <circle cx="70" cy="57" r="12" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.6" />
      {/* Eyes */}
      <circle cx="66" cy="56" r="1.4" fill="#0F172A" />
      <circle cx="74" cy="56" r="1.4" fill="#0F172A" />
      {/* Beard / Hair */}
      {rank === 'K' && (
        <path d="M 60 60 Q 70 72 80 60 L 76 68 Q 70 72 64 68 Z" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1" />
      )}
      {rank === 'Q' && (
        <path d="M 57 52 Q 55 66 61 70 M 83 52 Q 85 66 79 70" fill="none" stroke="#92400E" strokeWidth="3" strokeLinecap="round" />
      )}

      {/* Crown / Cap */}
      {rank === 'J' ? (
        <path d="M 56 48 Q 70 32 84 48 Z" fill={secondaryGarb} stroke="#0F172A" strokeWidth="1.5" />
      ) : (
        <polygon
          points="57,48 59,34 65,42 70,31 75,42 81,34 83,48"
          fill="#FACC15"
          stroke="#0F172A"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
};

export const TraditionalPlayingCardSvg: React.FC<TraditionalPlayingCardSvgProps> = ({
  suit,
  rank,
  isKomi = false,
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/:/g, '');
  const komiBgId = `komi_bg_${uid}`;
  const courtClipTop = `court_top_${uid}`;
  const courtClipBottom = `court_bot_${uid}`;

  const isRed = suit === 'hearts' || suit === 'diamonds';
  const inkColor = isRed ? '#DC2626' : '#0F172A';
  const isCourt = rank === 'J' || rank === 'Q' || rank === 'K';

  return (
    <svg
      viewBox="0 0 140 200"
      className={className}
      role="img"
      aria-label={`${rank} ${suit}${isKomi ? ' السبعة الكومي' : ''}`}
    >
      <defs>
        <linearGradient id={komiBgId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="45%" stopColor="#FEF3C7" />
          <stop offset="100%" stopColor="#FDE047" />
        </linearGradient>
        <clipPath id={courtClipTop}>
          <rect x="28" y="24" width="84" height="76" />
        </clipPath>
        <clipPath id={courtClipBottom}>
          <rect x="28" y="100" width="84" height="76" />
        </clipPath>
      </defs>

      {/* Card Base */}
      <rect
        x="1"
        y="1"
        width="138"
        height="198"
        rx="12"
        fill={isKomi ? `url(#${komiBgId})` : '#FFFFFF'}
        stroke={isKomi ? '#D97706' : '#CBD5E1'}
        strokeWidth={isKomi ? '3' : '2'}
      />

      {/* Extra golden inner frame + sparkles for Komi 7♦ */}
      {isKomi && (
        <>
          <rect
            x="6"
            y="6"
            width="128"
            height="188"
            rx="9"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="1.5"
            strokeDasharray="5 3"
          />
          <polygon points="108,22 110,27 115,29 110,31 108,36 106,31 101,29 106,27" fill="#D97706" />
          <polygon points="32,164 34,169 39,171 34,173 32,178 30,173 25,171 30,169" fill="#D97706" />
        </>
      )}

      {/* Top-Left Corner Index */}
      <g>
        <text
          x="15"
          y="25"
          textAnchor="middle"
          fontSize={rank === '10' ? '15' : '18'}
          fontWeight="900"
          fontFamily="Cairo, system-ui, sans-serif"
          letterSpacing={rank === '10' ? '-1' : '0'}
          fill={inkColor}
        >
          {rank}
        </text>
        <g transform="translate(15, 38)">
          <SuitPipGlyph suit={suit} fill={inkColor} scale={0.62} />
        </g>
      </g>

      {/* Bottom-Right Mirrored Corner Index */}
      <g transform="translate(140, 200) rotate(180)">
        <text
          x="15"
          y="25"
          textAnchor="middle"
          fontSize={rank === '10' ? '15' : '18'}
          fontWeight="900"
          fontFamily="Cairo, system-ui, sans-serif"
          letterSpacing={rank === '10' ? '-1' : '0'}
          fill={inkColor}
        >
          {rank}
        </text>
        <g transform="translate(15, 38)">
          <SuitPipGlyph suit={suit} fill={inkColor} scale={0.62} />
        </g>
      </g>

      {/* Center Content: Royal Court Art OR Pip Grid */}
      {isCourt ? (
        <g>
          <rect
            x="28"
            y="24"
            width="84"
            height="152"
            rx="4"
            fill="#FFFBEB"
            stroke="#1E293B"
            strokeWidth="1.6"
          />
          <g clipPath={`url(#${courtClipTop})`}>
            <CourtIllustrationHalf rank={rank as 'J' | 'Q' | 'K'} suit={suit} suitColor={inkColor} />
          </g>
          <g clipPath={`url(#${courtClipBottom})`}>
            <g transform="translate(140, 200) rotate(180)">
              <CourtIllustrationHalf rank={rank as 'J' | 'Q' | 'K'} suit={suit} suitColor={inkColor} />
            </g>
          </g>
          <line x1="28" y1="100" x2="112" y2="100" stroke="#0F172A" strokeWidth="1" strokeOpacity="0.4" />
        </g>
      ) : (
        <g>
          {(PIP_LAYOUTS[rank] ?? PIP_LAYOUTS.A).map(([x, y, inv], idx) => (
            <g
              key={idx}
              transform={`translate(${x}, ${y}) ${inv ? 'rotate(180)' : ''}`}
            >
              <SuitPipGlyph
                suit={suit}
                fill={inkColor}
                scale={rank === 'A' ? 2.15 : 1.05}
              />
            </g>
          ))}
        </g>
      )}

      {/* Komi 7♦ Ribbon Banner */}
      {isKomi && (
        <g transform="translate(70, 181)">
          <rect x="-32" y="-9" width="64" height="17" rx="8.5" fill="#B45309" stroke="#FEF9C3" strokeWidth="1.2" />
          <text
            x="0"
            y="3"
            textAnchor="middle"
            fontSize="10"
            fontWeight="900"
            fontFamily="Cairo, sans-serif"
            fill="#FEF9C3"
          >
            الكومي
          </text>
        </g>
      )}
    </svg>
  );
};
