import React, { useId } from 'react';
import { ZoomItem } from '../../data/zoomData';

interface ZoomIllustrationProps {
  item: ZoomItem;
  className?: string;
}

export const ZoomIllustration: React.FC<ZoomIllustrationProps> = ({
  item,
  className = 'w-full h-full',
}) => {
  const uid = useId();

  const renderArtwork = () => {
    switch (item.id) {
      case 'koshari':
        return (
          <>
            {/* Tablecloth check pattern */}
            <rect x="0" y="168" width="240" height="72" fill="#DC2626" opacity="0.16" />
            {[20, 60, 100, 140, 180, 220].map((x, i) => (
              <rect key={i} x={x} y="168" width="18" height="72" fill="#DC2626" opacity="0.12" />
            ))}
            <line x1="0" y1="168" x2="240" y2="168" stroke="#D97706" strokeWidth="3" />
            {/* Traditional ceramic bowl with glazed highlight */}
            <path d="M40 122 H200 L180 186 C174 198 158 204 120 204 C82 204 66 198 60 186 Z" fill="#1E3A8A" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M48 128 L66 184 C70 192 80 196 92 197" fill="none" stroke="#60A5FA" strokeWidth="3" opacity="0.4" strokeLinecap="round" />
            <path d="M50 138 H190" stroke="#FBBF24" strokeWidth="3" strokeDasharray="8 6" />
            <path d="M62 162 H178" stroke="#93C5FD" strokeWidth="1.6" opacity="0.45" />
            {/* Base rice & lentils mound */}
            <ellipse cx="120" cy="120" rx="76" ry="26" fill="#FDE68A" stroke="#0F172A" strokeWidth="3" />
            {/* Rice grain micro-speckles */}
            {[[68, 124], [84, 130], [112, 134], [140, 132], [164, 126], [174, 120], [58, 118]].map(([cx, cy], i) => (
              <ellipse key={i} cx={cx} cy={cy} rx="3.4" ry="1.4" transform={`rotate(${i * 35} ${cx} ${cy})`} fill="#FEF9C3" stroke="#D97706" strokeWidth="0.6" />
            ))}
            {/* Pasta curls */}
            <path d="M62 115 Q72 102 82 114 Q92 100 104 114 Q116 98 128 113 Q142 100 156 113 Q168 102 178 115" fill="none" stroke="#F59E0B" strokeWidth="7" strokeLinecap="round" />
            <path d="M64 114 Q73 104 82 114" fill="none" stroke="#FEF08A" strokeWidth="1.8" strokeLinecap="round" />
            {/* Black lentils dots */}
            {[74, 88, 102, 118, 134, 150, 165, 95, 126, 145].map((cx, i) => (
              <circle key={i} cx={cx} cy={122 + (i % 3) * 5} r="3.2" fill="#451A03" />
            ))}
            {/* Rich red tomato sauce with specular shine */}
            <path d="M74 108 C88 88 152 88 166 108 C154 124 86 124 74 108 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="2.5" />
            <ellipse cx="102" cy="100" rx="14" ry="3.5" fill="#FCA5A5" opacity="0.55" />
            {/* Chickpeas ring */}
            {[82, 98, 114, 130, 146, 158].map((cx, i) => (
              <g key={i}>
                <circle cx={cx} cy={104 + (i % 2) * 7} r="4.5" fill="#FDE047" stroke="#92400E" strokeWidth="1.4" />
                <circle cx={cx - 1.2} cy={102.8 + (i % 2) * 7} r="1.3" fill="#FEF9C3" />
              </g>
            ))}
            {/* Crispy fried onions crown (Taqleya) */}
            <path d="M90 96 C96 76 144 76 150 96 Z" fill="#92400E" stroke="#451A03" strokeWidth="2.2" />
            <path d="M96 92 Q108 82 120 90 Q132 80 144 92" fill="none" stroke="#D97706" strokeWidth="3" strokeLinecap="round" />
            <path d="M104 86 Q116 78 134 86" fill="none" stroke="#FDE68A" strokeWidth="1.5" opacity="0.7" strokeLinecap="round" />
            {/* Daka / Shata small side bottles with caps */}
            <rect x="24" y="138" width="14" height="32" rx="4" fill="#EF4444" stroke="#0F172A" strokeWidth="2" />
            <rect x="27" y="133" width="8" height="6" rx="2" fill="#1E293B" />
            <rect x="202" y="138" width="14" height="32" rx="4" fill="#F59E0B" stroke="#0F172A" strokeWidth="2" />
            <rect x="205" y="133" width="8" height="6" rx="2" fill="#1E293B" />
          </>
        );

      case 'watermelon':
        return (
          <>
            {/* Whole striped melon in background */}
            <circle cx="152" cy="112" r="56" fill="#16A34A" stroke="#0F172A" strokeWidth="3.5" />
            <path d="M132 60 Q146 112 132 164 M156 58 Q170 112 156 166 M176 66 Q188 112 176 158" fill="none" stroke="#14532D" strokeWidth="6" strokeLinecap="round" />
            <ellipse cx="136" cy="82" rx="10" ry="4" fill="#86EFAC" opacity="0.45" transform="rotate(-35 136 82)" />
            {/* Front big juicy slice */}
            <path d="M32 154 A88 88 0 0 0 184 154 L108 66 Z" fill="#15803D" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M44 150 A76 76 0 0 0 172 150 L108 76 Z" fill="#DCFCE7" />
            <path d="M52 146 A68 68 0 0 0 164 146 L108 82 Z" fill="#EF4444" stroke="#B91C1C" strokeWidth="1.5" />
            {/* Crisp red flesh cellular texture + specular */}
            <path d="M68 140 A54 54 0 0 0 148 140" fill="none" stroke="#FCA5A5" strokeWidth="1.6" strokeDasharray="4 6" opacity="0.55" />
            {/* Juicy black seeds with micro catchlights */}
            {[
              [96, 118], [120, 116], [82, 138], [108, 134], [134, 138],
              [72, 152], [96, 155], [122, 154], [146, 150],
            ].map(([cx, cy], i) => (
              <g key={i} transform={`rotate(${(i - 4) * 8} ${cx} ${cy})`}>
                <ellipse cx={cx} cy={cy} rx="3.2" ry="5.5" fill="#0F172A" />
                <circle cx={cx - 1} cy={cy - 2} r="0.9" fill="#FFFFFF" opacity="0.7" />
              </g>
            ))}
            <ellipse cx="94" cy="106" rx="10" ry="3.5" fill="#FCA5A5" opacity="0.6" transform="rotate(-32 94 106)" />
          </>
        );

      case 'ice_cream':
        return (
          <>
            {/* Waffle Cone */}
            <polygon points="82,118 158,118 120,214" fill="#D97706" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="120,118 158,118 120,214" fill="#B45309" opacity="0.28" />
            <line x1="94" y1="138" x2="146" y2="138" stroke="#92400E" strokeWidth="2.5" />
            <line x1="102" y1="160" x2="138" y2="160" stroke="#92400E" strokeWidth="2.5" />
            <line x1="110" y1="182" x2="130" y2="182" stroke="#92400E" strokeWidth="2.5" />
            <line x1="104" y1="118" x2="134" y2="180" stroke="#92400E" strokeWidth="2" />
            <line x1="136" y1="118" x2="106" y2="180" stroke="#92400E" strokeWidth="2" />
            {/* Scoops with glossy highlights */}
            <circle cx="96" cy="104" r="28" fill="#FDE047" stroke="#0F172A" strokeWidth="3" />
            <circle cx="144" cy="104" r="28" fill="#6EE7B7" stroke="#0F172A" strokeWidth="3" />
            <circle cx="120" cy="74" r="32" fill="#F472B6" stroke="#0F172A" strokeWidth="3" />
            <ellipse cx="105" cy="60" rx="8" ry="4" fill="#FFFFFF" opacity="0.55" transform="rotate(-30 105 60)" />
            {/* Chocolate sauce drizzle */}
            <path d="M92 66 Q104 82 114 66 Q126 86 138 68 Q146 84 150 72" fill="none" stroke="#451A03" strokeWidth="5" strokeLinecap="round" />
            <path d="M94 65 Q104 79 114 65" fill="none" stroke="#92400E" strokeWidth="1.6" strokeLinecap="round" />
            {/* Sprinkles & Cherry */}
            <circle cx="106" cy="58" r="2.5" fill="#FFFFFF" />
            <circle cx="134" cy="60" r="2.5" fill="#FDE047" />
            <circle cx="120" cy="40" r="10" fill="#DC2626" stroke="#0F172A" strokeWidth="2.5" />
            <circle cx="116" cy="36" r="2.5" fill="#FCA5A5" />
            <path d="M122 31 Q130 18 140 20" fill="none" stroke="#15803D" strokeWidth="3" strokeLinecap="round" />
          </>
        );

      case 'pizza':
        return (
          <>
            {/* Wooden Pizza Board */}
            <circle cx="120" cy="126" r="88" fill={`url(#${uid}-wood)`} stroke="#78350F" strokeWidth="4" />
            <circle cx="120" cy="126" r="78" fill="#D97706" opacity="0.32" />
            {/* Big Hero Slice */}
            <path d="M52 68 Q120 42 188 68 L120 198 Z" fill="#F59E0B" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            {/* Thick golden crust with toasted blisters */}
            <path d="M48 68 Q120 38 192 68 Q196 80 184 84 Q120 58 56 84 Q44 80 48 68 Z" fill="#D97706" stroke="#0F172A" strokeWidth="3" />
            <ellipse cx="82" cy="60" rx="6" ry="2.5" fill="#92400E" opacity="0.55" transform="rotate(-14 82 60)" />
            <ellipse cx="144" cy="58" rx="7" ry="2.5" fill="#92400E" opacity="0.55" transform="rotate(14 144 58)" />
            {/* Melted mozzarella cheese */}
            <path d="M62 84 Q120 62 178 84 L120 190 Z" fill="#FDE047" />
            {/* Pepperoni slices with fat speckles */}
            {[
              [96, 102, 12],
              [142, 98, 12],
              [118, 128, 13],
              [98, 148, 10],
              [132, 154, 10],
            ].map(([cx, cy, r], i) => (
              <g key={i}>
                <circle cx={cx} cy={cy} r={r} fill="#DC2626" stroke="#7F1D1D" strokeWidth="2" />
                <circle cx={cx - 3} cy={cy - 2} r="2" fill="#FCA5A5" opacity="0.75" />
                <circle cx={cx + 3} cy={cy + 3} r="1.4" fill="#FEE2E2" opacity="0.65" />
              </g>
            ))}
            {/* Basil leaves & olives */}
            <ellipse cx="120" cy="96" rx="8" ry="4" transform="rotate(-25 120 96)" fill="#16A34A" stroke="#14532D" strokeWidth="1.5" />
            <line x1="114" y1="98" x2="126" y2="94" stroke="#86EFAC" strokeWidth="1" />
            <ellipse cx="146" cy="124" rx="7" ry="4" transform="rotate(35 146 124)" fill="#16A34A" stroke="#14532D" strokeWidth="1.5" />
            <circle cx="84" cy="124" r="5" fill="none" stroke="#1E293B" strokeWidth="3.5" />
          </>
        );

      case 'shawarma':
        return (
          <>
            {/* Metal Rotisserie Stand */}
            <rect x="64" y="28" width="8" height="168" rx="4" fill="#64748B" stroke="#0F172A" strokeWidth="2.5" />
            <rect x="40" y="190" width="56" height="14" rx="5" fill="#475569" stroke="#0F172A" strokeWidth="2.5" />
            {/* Stacked Meat Cone */}
            <path d="M36 62 C36 46 100 46 100 62 L88 158 C86 168 50 168 48 158 Z" fill="#92400E" stroke="#0F172A" strokeWidth="3.5" />
            {[74, 92, 110, 128, 144].map((y, i) => (
              <path key={i} d={`M${40 + i * 2} ${y} Q68 ${y + 7} ${96 - i * 2} ${y}`} fill="none" stroke="#F59E0B" strokeWidth="4" opacity="0.65" />
            ))}
            {/* Roasted Tomato & Onion on top */}
            <circle cx="68" cy="48" r="11" fill="#EF4444" stroke="#0F172A" strokeWidth="2.5" />
            {/* Wrapped Saj Sandwich */}
            <g transform="rotate(-18 164 138)">
              <rect x="136" y="88" width="54" height="106" rx="20" fill="#FDE68A" stroke="#0F172A" strokeWidth="3.5" />
              <path d="M138 112 L188 124 M138 138 L188 150 M138 164 L188 176" stroke="#B45309" strokeWidth="3" />
              <circle cx="152" cy="96" r="8" fill="#22C55E" stroke="#0F172A" strokeWidth="2" />
              <circle cx="172" cy="98" r="7" fill="#EF4444" stroke="#0F172A" strokeWidth="2" />
            </g>
          </>
        );

      case 'taamiya':
        return (
          <>
            {/* Serving plate */}
            <ellipse cx="120" cy="148" rx="92" ry="52" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3.5" />
            <ellipse cx="120" cy="148" rx="74" ry="40" fill="#FEF9C3" stroke="#EAB308" strokeWidth="2" />
            {/* Fresh Green Herbs */}
            <circle cx="66" cy="142" r="16" fill="#22C55E" stroke="#14532D" strokeWidth="2.5" />
            <circle cx="174" cy="142" r="16" fill="#22C55E" stroke="#14532D" strokeWidth="2.5" />
            {/* Golden Crispy Falafel Patties */}
            <ellipse cx="90" cy="126" rx="30" ry="22" fill="#B45309" stroke="#0F172A" strokeWidth="3" />
            <ellipse cx="150" cy="126" rx="30" ry="22" fill="#D97706" stroke="#0F172A" strokeWidth="3" />
            {/* Bitten/Cut Patty showing green parsley inside */}
            <ellipse cx="120" cy="150" rx="34" ry="24" fill="#92400E" stroke="#0F172A" strokeWidth="3" />
            <ellipse cx="120" cy="150" rx="22" ry="14" fill="#15803D" />
            {/* Sesame Seeds */}
            {[
              [82, 120], [92, 114], [100, 124], [86, 132],
              [142, 118], [154, 122], [148, 130], [160, 118],
              [112, 132], [128, 132], [106, 162], [134, 162],
            ].map(([cx, cy], i) => (
              <ellipse key={i} cx={cx} cy={cy} rx="3" ry="1.6" fill="#FEF3C7" transform={`rotate(${i * 25} ${cx} ${cy})`} />
            ))}
          </>
        );

      case 'mango':
        return (
          <>
            {/* Green Leaf */}
            <path d="M134 52 C158 34 186 46 176 72 C158 76 140 66 134 52 Z" fill="#16A34A" stroke="#0F172A" strokeWidth="3" />
            {/* Whole Mango Body */}
            <defs>
              <linearGradient id={`${uid}-mg`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#EF4444" />
                <stop offset="55%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#FDE047" />
              </linearGradient>
            </defs>
            <path d="M126 54 C168 58 184 106 168 152 C154 190 104 202 82 184 C60 166 72 134 80 110 C90 78 96 52 126 54 Z" fill={`url(#${uid}-mg)`} stroke="#0F172A" strokeWidth="3.5" />
            <ellipse cx="104" cy="96" rx="9" ry="20" fill="#FFFFFF" opacity="0.32" transform="rotate(20 104 96)" />
            {/* Diced Mango Cheek */}
            <ellipse cx="158" cy="164" rx="44" ry="26" fill="#FACC15" stroke="#0F172A" strokeWidth="3" transform="rotate(-12 158 164)" />
            <path d="M132 152 L176 144 M128 166 L184 156 M140 178 L182 170 M144 144 L142 182 M162 142 L160 182" stroke="#D97706" strokeWidth="2.2" />
          </>
        );

      case 'popcorn':
        return (
          <>
            {/* Popcorn Clouds */}
            {[
              [82, 72, 22], [108, 60, 26], [138, 62, 25], [160, 76, 21],
              [92, 88, 22], [122, 84, 24], [148, 90, 20],
            ].map(([cx, cy, r], i) => (
              <g key={i}>
                <circle cx={cx} cy={cy} r={r} fill="#FEF9C3" stroke="#0F172A" strokeWidth="3" />
                <circle cx={cx - 4} cy={cy - 4} r={r * 0.45} fill="#FFFFFF" opacity="0.7" />
              </g>
            ))}
            {/* Classic Red & White Striped Bucket */}
            <polygon points="62,96 178,96 162,206 78,206" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="74,96 94,96 98,206 84,206" fill="#DC2626" />
            <polygon points="110,96 130,96 130,206 110,206" fill="#DC2626" />
            <polygon points="146,96 166,96 156,206 142,206" fill="#DC2626" />
            <rect x="58" y="92" width="124" height="12" rx="4" fill="#FDE047" stroke="#0F172A" strokeWidth="3" />
            <rect x="92" y="134" width="56" height="30" rx="6" fill="#FEF3C7" stroke="#0F172A" strokeWidth="2.5" />
          </>
        );

      case 'donut':
        return (
          <>
            {/* Fried Dough Base */}
            <circle cx="120" cy="122" r="78" fill="#D97706" stroke="#0F172A" strokeWidth="4" />
            {/* Strawberry Pink Glaze */}
            <path d="M50 110 C54 62 94 46 120 46 C146 46 188 66 190 114 C182 134 168 122 156 134 C144 146 136 126 120 138 C104 150 94 128 80 138 C66 146 48 130 50 110 Z" fill="#F472B6" stroke="#9D174D" strokeWidth="2.5" />
            {/* Center Hole */}
            <circle cx="120" cy="122" r="24" fill="#FAF5FF" stroke="#0F172A" strokeWidth="3.5" />
            {/* Sprinkles */}
            {[
              [84, 82, -25, '#38BDF8'], [114, 68, 18, '#FDE047'], [148, 78, 42, '#4ADE80'],
              [70, 112, 55, '#FFFFFF'], [166, 106, -30, '#FDE047'], [98, 96, 12, '#A78BFA'],
              [142, 102, 70, '#38BDF8'], [120, 82, -55, '#FFFFFF'],
            ].map(([x, y, rot, col], i) => (
              <rect key={i} x={Number(x) - 6} y={Number(y) - 2.5} width="12" height="5" rx="2.5" fill={String(col)} transform={`rotate(${rot} ${x} ${y})`} stroke="#0F172A" strokeWidth="1" />
            ))}
          </>
        );

      case 'coffee':
        return (
          <>
            {/* Brass Kanaka (Turkish coffee pot) */}
            <path d="M138 68 L178 68 L188 134 C188 144 130 144 130 134 Z" fill={`url(#${uid}-gold)`} stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M146 74 L140 128" stroke="#FEF9C3" strokeWidth="3" opacity="0.55" strokeLinecap="round" />
            <line x1="184" y1="88" x2="224" y2="70" stroke="#78350F" strokeWidth="8" strokeLinecap="round" />
            {/* Saucer */}
            <ellipse cx="92" cy="176" rx="64" ry="18" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
            <ellipse cx="92" cy="175" rx="54" ry="13" fill="none" stroke="#F59E0B" strokeWidth="1.5" opacity="0.7" />
            {/* Cup Body */}
            <path d="M52 114 H132 L120 172 C116 180 68 180 64 172 Z" fill="#F8FAFC" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M62 124 L69 166" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
            <path d="M130 124 C148 124 148 156 124 156" fill="none" stroke="#0F172A" strokeWidth="4" strokeLinecap="round" />
            {/* Foam Surface with micro bubbles */}
            <ellipse cx="92" cy="114" rx="40" ry="12" fill="#451A03" stroke="#0F172A" strokeWidth="2.5" />
            <ellipse cx="86" cy="114" rx="20" ry="6" fill="#B45309" opacity="0.8" />
            <circle cx="76" cy="114" r="1.8" fill="#FDE68A" />
            <circle cx="96" cy="111" r="1.4" fill="#FDE68A" />
            <circle cx="106" cy="116" r="1.6" fill="#FEF3C7" />
            {/* Steam Swirls */}
            <path d="M76 94 Q68 78 78 64 M96 92 Q106 74 96 56" fill="none" stroke="#94A3B8" strokeWidth="3.5" strokeLinecap="round" />
          </>
        );

      case 'molokhia':
        return (
          <>
            {/* Earthenware Clay Pot (Tagen) */}
            <path d="M40 116 H200 L182 182 C176 196 156 202 120 202 C84 202 64 196 58 182 Z" fill="#B45309" stroke="#0F172A" strokeWidth="3.5" />
            <ellipse cx="120" cy="116" rx="80" ry="26" fill="#78350F" stroke="#0F172A" strokeWidth="3.5" />
            {/* Rich Green Molokhia */}
            <ellipse cx="120" cy="116" rx="70" ry="21" fill="#15803D" />
            <ellipse cx="110" cy="114" rx="44" ry="11" fill="#22C55E" opacity="0.55" />
            {/* Garlic & Coriander Tasha Swirl */}
            <path d="M90 114 Q112 104 134 114 Q146 120 124 126 Q102 128 96 118" fill="none" stroke="#FEF08A" strokeWidth="5" strokeLinecap="round" />
            {[104, 118, 134, 126].map((cx, i) => (
              <circle key={i} cx={cx} cy={116 + (i % 2) * 4} r="3" fill="#FDE047" />
            ))}
            {/* Wooden Spoon */}
            <path d="M168 62 L198 44 L204 52 L174 70 Z" fill="#D97706" stroke="#0F172A" strokeWidth="2.5" />
            <line x1="138" y1="112" x2="178" y2="62" stroke="#D97706" strokeWidth="6" strokeLinecap="round" />
          </>
        );

      case 'lion':
        return (
          <>
            {/* Outer Spiky Golden Mane */}
            <circle cx="120" cy="122" r="76" fill="#B45309" stroke="#0F172A" strokeWidth="4" />
            <circle cx="120" cy="122" r="64" fill="#D97706" />
            {/* Ears */}
            <circle cx="76" cy="74" r="14" fill="#FBBF24" stroke="#0F172A" strokeWidth="3" />
            <circle cx="164" cy="74" r="14" fill="#FBBF24" stroke="#0F172A" strokeWidth="3" />
            {/* Face */}
            <circle cx="120" cy="126" r="48" fill="#FCD34D" stroke="#0F172A" strokeWidth="3.5" />
            {/* Eyes */}
            <circle cx="101" cy="116" r="6" fill="#0F172A" />
            <circle cx="139" cy="116" r="6" fill="#0F172A" />
            <circle cx="99" cy="114" r="2" fill="#FFFFFF" />
            <circle cx="137" cy="114" r="2" fill="#FFFFFF" />
            {/* Snout & Nose */}
            <ellipse cx="120" cy="142" rx="22" ry="15" fill="#FEF3C7" />
            <polygon points="110,130 130,130 120,141" fill="#451A03" stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" />
            <path d="M120 141 V148 M112 148 Q120 155 128 148" fill="none" stroke="#0F172A" strokeWidth="2.8" strokeLinecap="round" />
            {/* Whiskers */}
            <line x1="74" y1="136" x2="96" y2="140" stroke="#451A03" strokeWidth="2.2" />
            <line x1="74" y1="146" x2="96" y2="145" stroke="#451A03" strokeWidth="2.2" />
            <line x1="166" y1="136" x2="144" y2="140" stroke="#451A03" strokeWidth="2.2" />
            <line x1="166" y1="146" x2="144" y2="145" stroke="#451A03" strokeWidth="2.2" />
          </>
        );

      case 'giraffe':
        return (
          <>
            {/* Acacia tree branch */}
            <path d="M148 56 Q190 52 212 72" fill="none" stroke="#15803D" strokeWidth="10" strokeLinecap="round" />
            <circle cx="188" cy="52" r="18" fill="#22C55E" stroke="#14532D" strokeWidth="2.5" />
            <circle cx="212" cy="64" r="14" fill="#4ADE80" stroke="#14532D" strokeWidth="2.5" />
            {/* Long Neck & Body */}
            <path d="M84 220 L92 104 L126 106 L138 220 Z" fill="#FACC15" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            {/* Giraffe Spots */}
            {[
              [104, 132, 9], [116, 154, 10], [98, 174, 11], [120, 196, 12], [100, 206, 9],
            ].map(([cx, cy, r], i) => (
              <circle key={i} cx={cx} cy={cy} r={r} fill="#92400E" />
            ))}
            {/* Ossicones (horns) & Ears */}
            <line x1="98" y1="54" x2="94" y2="34" stroke="#92400E" strokeWidth="5" strokeLinecap="round" />
            <circle cx="94" cy="34" r="5" fill="#78350F" />
            <line x1="120" y1="54" x2="124" y2="34" stroke="#92400E" strokeWidth="5" strokeLinecap="round" />
            <circle cx="124" cy="34" r="5" fill="#78350F" />
            <ellipse cx="76" cy="70" rx="14" ry="7" fill="#FDE047" stroke="#0F172A" strokeWidth="2.5" transform="rotate(-25 76 70)" />
            {/* Head */}
            <path d="M86 64 C86 48 134 48 136 68 L154 88 C158 98 144 112 128 110 L92 106 Z" fill="#FDE047" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <circle cx="114" cy="74" r="5" fill="#0F172A" />
            <circle cx="144" cy="92" r="3" fill="#451A03" />
          </>
        );

      case 'elephant':
        return (
          <>
            {/* Big Ears */}
            <ellipse cx="64" cy="112" rx="34" ry="48" fill="#94A3B8" stroke="#0F172A" strokeWidth="3.5" />
            <ellipse cx="64" cy="114" rx="20" ry="32" fill="#FDA4AF" opacity="0.65" />
            <ellipse cx="176" cy="112" rx="34" ry="48" fill="#94A3B8" stroke="#0F172A" strokeWidth="3.5" />
            <ellipse cx="176" cy="114" rx="20" ry="32" fill="#FDA4AF" opacity="0.65" />
            {/* Body & Head */}
            <circle cx="120" cy="112" r="50" fill="#CBD5E1" stroke="#0F172A" strokeWidth="3.5" />
            {/* Tusks */}
            <path d="M92 134 Q72 152 84 168 Q94 154 102 140 Z" fill="#FEF9C3" stroke="#0F172A" strokeWidth="2.5" />
            <path d="M148 134 Q168 152 156 168 Q146 154 138 140 Z" fill="#FEF9C3" stroke="#0F172A" strokeWidth="2.5" />
            {/* Curved Trunk */}
            <path d="M108 118 C108 158 114 190 144 190 C158 190 162 174 150 172" fill="none" stroke="#94A3B8" strokeWidth="22" strokeLinecap="round" />
            <path d="M108 118 C108 158 114 190 144 190 C158 190 162 174 150 172" fill="none" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
            {/* Eyes */}
            <circle cx="98" cy="100" r="5" fill="#0F172A" />
            <circle cx="142" cy="100" r="5" fill="#0F172A" />
            {/* Water Splash */}
            <circle cx="168" cy="158" r="5" fill="#38BDF8" />
            <circle cx="178" cy="146" r="4" fill="#38BDF8" />
          </>
        );

      case 'penguin':
        return (
          <>
            {/* Ice Floe */}
            <ellipse cx="120" cy="194" rx="84" ry="22" fill="#FFFFFF" stroke="#0EA5E9" strokeWidth="3" />
            {/* Tuxedo Body */}
            <ellipse cx="120" cy="126" rx="56" ry="70" fill="#0F172A" />
            <ellipse cx="120" cy="136" rx="38" ry="52" fill="#FFFFFF" />
            {/* Flippers */}
            <ellipse cx="58" cy="130" rx="14" ry="34" transform="rotate(20 58 130)" fill="#1E293B" stroke="#0F172A" strokeWidth="3" />
            <ellipse cx="182" cy="130" rx="14" ry="34" transform="rotate(-20 182 130)" fill="#1E293B" stroke="#0F172A" strokeWidth="3" />
            {/* Red Scarf */}
            <rect x="78" y="96" width="84" height="16" rx="8" fill="#EF4444" stroke="#0F172A" strokeWidth="2.5" />
            <rect x="134" y="106" width="16" height="34" rx="6" fill="#DC2626" stroke="#0F172A" strokeWidth="2.5" />
            {/* Eyes & Orange Beak */}
            <circle cx="102" cy="76" r="5.5" fill="#FFFFFF" />
            <circle cx="138" cy="76" r="5.5" fill="#FFFFFF" />
            <circle cx="102" cy="76" r="2.8" fill="#0F172A" />
            <circle cx="138" cy="76" r="2.8" fill="#0F172A" />
            <polygon points="108,84 132,84 120,98" fill="#F97316" stroke="#0F172A" strokeWidth="2.5" strokeLinejoin="round" />
            {/* Feet */}
            <ellipse cx="98" cy="192" rx="16" ry="8" fill="#F97316" stroke="#0F172A" strokeWidth="2.5" />
            <ellipse cx="142" cy="192" rx="16" ry="8" fill="#F97316" stroke="#0F172A" strokeWidth="2.5" />
          </>
        );

      case 'peacock':
        return (
          <>
            {/* Fanned Tail Feathers with iridescent barbs */}
            {[-60, -40, -20, 0, 20, 40, 60].map((angle, i) => (
              <g key={i} transform={`rotate(${angle} 120 162)`}>
                <line x1="120" y1="162" x2="120" y2="48" stroke="#059669" strokeWidth="6" strokeLinecap="round" />
                <line x1="120" y1="130" x2="110" y2="112" stroke="#34D399" strokeWidth="2" />
                <line x1="120" y1="130" x2="130" y2="112" stroke="#34D399" strokeWidth="2" />
                <line x1="120" y1="100" x2="110" y2="82" stroke="#34D399" strokeWidth="2" />
                <line x1="120" y1="100" x2="130" y2="82" stroke="#34D399" strokeWidth="2" />
                <ellipse cx="120" cy="48" rx="14" ry="18" fill="#10B981" stroke="#0F172A" strokeWidth="2" />
                <circle cx="120" cy="48" r="8" fill="#2563EB" />
                <circle cx="120" cy="48" r="4" fill="#FDE047" />
                <circle cx="118.5" cy="46.5" r="1.4" fill="#FFFFFF" opacity="0.7" />
              </g>
            ))}
            {/* Peacock Crest Crown */}
            <line x1="120" y1="70" x2="114" y2="54" stroke="#0F172A" strokeWidth="1.8" />
            <line x1="120" y1="70" x2="126" y2="54" stroke="#0F172A" strokeWidth="1.8" />
            <circle cx="114" cy="54" r="2.5" fill="#FDE047" />
            <circle cx="126" cy="54" r="2.5" fill="#FDE047" />
            {/* Peacock Body & Neck */}
            <ellipse cx="120" cy="158" rx="28" ry="38" fill="#1D4ED8" stroke="#0F172A" strokeWidth="3" />
            <path d="M110 132 C108 106 112 88 120 84 C128 88 132 106 130 132 Z" fill="#2563EB" stroke="#0F172A" strokeWidth="2.5" />
            <circle cx="120" cy="84" r="14" fill="#2563EB" stroke="#0F172A" strokeWidth="2.5" />
            <polygon points="116,86 124,86 120,96" fill="#F59E0B" />
            <circle cx="115" cy="80" r="2.2" fill="#FFFFFF" />
            <circle cx="125" cy="80" r="2.2" fill="#FFFFFF" />
          </>
        );

      case 'octopus':
        return (
          <>
            {/* Tentacles */}
            {[
              'M84 134 C56 150 42 182 62 192',
              'M98 142 C82 174 74 202 96 204',
              'M120 144 C118 176 116 206 132 204',
              'M142 142 C158 174 166 202 146 204',
              'M156 134 C184 150 198 182 178 192',
            ].map((d, i) => (
              <path key={i} d={d} fill="none" stroke="#F43F5E" strokeWidth="15" strokeLinecap="round" />
            ))}
            {/* Head */}
            <ellipse cx="120" cy="98" rx="48" ry="44" fill="#FB7185" stroke="#0F172A" strokeWidth="3.5" />
            {/* Suction Spots */}
            {[62, 88, 124, 152, 176].map((cx, i) => (
              <circle key={i} cx={cx} cy={176 + (i % 2) * 10} r="4" fill="#FFE4E6" />
            ))}
            {/* Cute Big Eyes */}
            <circle cx="102" cy="102" r="10" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
            <circle cx="138" cy="102" r="10" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
            <circle cx="104" cy="102" r="5" fill="#0F172A" />
            <circle cx="136" cy="102" r="5" fill="#0F172A" />
            {/* Bubbles */}
            <circle cx="52" cy="64" r="7" fill="#FFFFFF" opacity="0.6" />
            <circle cx="188" cy="54" r="5" fill="#FFFFFF" opacity="0.6" />
          </>
        );

      case 'camel':
        return (
          <>
            {/* Desert Sun & Dunes */}
            <circle cx="184" cy="54" r="22" fill="#FDE047" />
            <path d="M0 174 Q70 148 140 174 T240 168 L240 240 L0 240 Z" fill="#F59E0B" opacity="0.55" />
            {/* Legs */}
            <line x1="88" y1="146" x2="82" y2="202" stroke="#B45309" strokeWidth="10" strokeLinecap="round" />
            <line x1="108" y1="146" x2="106" y2="202" stroke="#D97706" strokeWidth="10" strokeLinecap="round" />
            <line x1="148" y1="146" x2="146" y2="202" stroke="#B45309" strokeWidth="10" strokeLinecap="round" />
            <line x1="166" y1="146" x2="172" y2="202" stroke="#D97706" strokeWidth="10" strokeLinecap="round" />
            {/* Camel Body & Hump */}
            <path d="M68 124 C74 106 94 110 106 86 C118 66 138 66 148 92 C158 112 178 112 178 134 C178 154 78 158 68 124 Z" fill="#D97706" stroke="#0F172A" strokeWidth="3.5" />
            {/* Neck & Head */}
            <path d="M74 130 C54 128 46 104 48 80 L66 76 C68 98 76 112 90 118 Z" fill="#D97706" stroke="#0F172A" strokeWidth="3.5" />
            <ellipse cx="48" cy="76" rx="18" ry="11" fill="#F59E0B" stroke="#0F172A" strokeWidth="3" />
            <circle cx="44" cy="74" r="3" fill="#0F172A" />
            {/* Colorful Saddle Blanket */}
            <path d="M104 88 Q126 74 148 92 L152 126 L100 126 Z" fill="#DC2626" stroke="#0F172A" strokeWidth="2.5" />
            <line x1="104" y1="110" x2="148" y2="110" stroke="#FDE047" strokeWidth="4" />
          </>
        );

      case 'falcon':
        return (
          <>
            {/* Spread Wings */}
            <path d="M120 112 L24 64 L44 106 L74 116 L54 134 L120 126 Z" fill="#78350F" stroke="#0F172A" strokeWidth="3" strokeLinejoin="round" />
            <path d="M120 112 L216 64 L196 106 L166 116 L186 134 L120 126 Z" fill="#78350F" stroke="#0F172A" strokeWidth="3" strokeLinejoin="round" />
            {/* Wing Stripe Feathers */}
            <line x1="48" y1="86" x2="98" y2="108" stroke="#FDE68A" strokeWidth="3" />
            <line x1="192" y1="86" x2="142" y2="108" stroke="#FDE68A" strokeWidth="3" />
            {/* Tail Fan */}
            <polygon points="104,154 136,154 148,196 92,196" fill="#92400E" stroke="#0F172A" strokeWidth="3" />
            {/* Torso */}
            <ellipse cx="120" cy="126" rx="26" ry="38" fill="#FEF3C7" stroke="#0F172A" strokeWidth="3.5" />
            <path d="M106 118 H134 M104 132 H136 M108 146 H132" stroke="#78350F" strokeWidth="3" strokeDasharray="4 4" />
            {/* Head & Hooked Golden Beak */}
            <circle cx="120" cy="80" r="20" fill="#78350F" stroke="#0F172A" strokeWidth="3" />
            <polygon points="116,80 124,80 120,96" fill="#FACC15" stroke="#0F172A" strokeWidth="2" />
            <circle cx="112" cy="74" r="3" fill="#FFFFFF" />
            <circle cx="128" cy="74" r="3" fill="#FFFFFF" />
          </>
        );

      case 'owl':
        return (
          <>
            {/* Crescent Moon & Stars */}
            <circle cx="186" cy="52" r="20" fill="#FDE047" />
            <circle cx="194" cy="48" r="16" fill="#1E1B4B" />
            <circle cx="48" cy="48" r="3" fill="#FFFFFF" />
            <circle cx="76" cy="34" r="2.5" fill="#FDE047" />
            {/* Tree Branch */}
            <line x1="20" y1="184" x2="220" y2="176" stroke="#78350F" strokeWidth="14" strokeLinecap="round" />
            {/* Owl Body */}
            <ellipse cx="120" cy="124" rx="50" ry="58" fill="#92400E" stroke="#0F172A" strokeWidth="3.5" />
            <ellipse cx="120" cy="144" rx="34" ry="32" fill="#FEF3C7" />
            {/* Ear Tufts */}
            <polygon points="74,76 92,82 80,58" fill="#78350F" stroke="#0F172A" strokeWidth="2.5" />
            <polygon points="166,76 148,82 160,58" fill="#78350F" stroke="#0F172A" strokeWidth="2.5" />
            {/* Huge Amber Eyes */}
            <circle cx="100" cy="96" r="18" fill="#FEF08A" stroke="#0F172A" strokeWidth="3" />
            <circle cx="140" cy="96" r="18" fill="#FEF08A" stroke="#0F172A" strokeWidth="3" />
            <circle cx="100" cy="96" r="8" fill="#0F172A" />
            <circle cx="140" cy="96" r="8" fill="#0F172A" />
            <circle cx="97" cy="93" r="2.5" fill="#FFFFFF" />
            <circle cx="137" cy="93" r="2.5" fill="#FFFFFF" />
            <polygon points="114,106 126,106 120,120" fill="#F97316" stroke="#0F172A" strokeWidth="2" />
          </>
        );

      case 'turtle':
        return (
          <>
            {/* Flippers */}
            <ellipse cx="64" cy="100" rx="22" ry="12" transform="rotate(-35 64 100)" fill="#22C55E" stroke="#0F172A" strokeWidth="3" />
            <ellipse cx="176" cy="100" rx="22" ry="12" transform="rotate(35 176 100)" fill="#22C55E" stroke="#0F172A" strokeWidth="3" />
            <ellipse cx="76" cy="170" rx="18" ry="10" transform="rotate(35 76 170)" fill="#22C55E" stroke="#0F172A" strokeWidth="3" />
            <ellipse cx="164" cy="170" rx="18" ry="10" transform="rotate(-35 164 170)" fill="#22C55E" stroke="#0F172A" strokeWidth="3" />
            {/* Head */}
            <circle cx="120" cy="64" r="20" fill="#4ADE80" stroke="#0F172A" strokeWidth="3.5" />
            <circle cx="112" cy="58" r="3" fill="#0F172A" />
            <circle cx="128" cy="58" r="3" fill="#0F172A" />
            {/* Patterned Shell */}
            <ellipse cx="120" cy="134" rx="54" ry="62" fill="#15803D" stroke="#0F172A" strokeWidth="4" />
            <polygon points="120,96 144,114 136,148 104,148 96,114" fill="#F59E0B" stroke="#0F172A" strokeWidth="2.8" />
            <line x1="120" y1="72" x2="120" y2="96" stroke="#0F172A" strokeWidth="2.5" />
            <line x1="68" y1="122" x2="96" y2="114" stroke="#0F172A" strokeWidth="2.5" />
            <line x1="172" y1="122" x2="144" y2="114" stroke="#0F172A" strokeWidth="2.5" />
            <line x1="84" y1="178" x2="104" y2="148" stroke="#0F172A" strokeWidth="2.5" />
            <line x1="156" y1="178" x2="136" y2="148" stroke="#0F172A" strokeWidth="2.5" />
          </>
        );

      case 'butterfly':
        return (
          <>
            {/* Upper Wings */}
            <path d="M116 114 C72 48 26 58 34 106 C40 132 80 134 116 124 Z" fill="#F97316" stroke="#0F172A" strokeWidth="4" />
            <path d="M124 114 C168 48 214 58 206 106 C200 132 160 134 124 124 Z" fill="#F97316" stroke="#0F172A" strokeWidth="4" />
            {/* Lower Wings */}
            <path d="M116 128 C76 132 52 174 74 188 C94 200 112 166 116 142 Z" fill="#F59E0B" stroke="#0F172A" strokeWidth="4" />
            <path d="M124 128 C164 132 188 174 166 188 C146 200 128 166 124 142 Z" fill="#F59E0B" stroke="#0F172A" strokeWidth="4" />
            {/* Wing Eye Dots */}
            <circle cx="68" cy="96" r="12" fill="#FEF08A" stroke="#0F172A" strokeWidth="2.5" />
            <circle cx="172" cy="96" r="12" fill="#FEF08A" stroke="#0F172A" strokeWidth="2.5" />
            <circle cx="84" cy="164" r="8" fill="#38BDF8" stroke="#0F172A" strokeWidth="2" />
            <circle cx="156" cy="164" r="8" fill="#38BDF8" stroke="#0F172A" strokeWidth="2" />
            {/* Body & Antennae */}
            <ellipse cx="120" cy="124" rx="8" ry="38" fill="#1E293B" stroke="#0F172A" strokeWidth="2.5" />
            <path d="M116 86 Q104 62 94 58 M124 86 Q136 62 146 58" fill="none" stroke="#0F172A" strokeWidth="2.8" strokeLinecap="round" />
          </>
        );

      case 'pyramids':
        return (
          <>
            {/* Sun */}
            <circle cx="186" cy="54" r="24" fill="#F59E0B" />
            {/* Desert Floor */}
            <rect x="0" y="166" width="240" height="74" fill="#D97706" opacity="0.45" />
            {/* Great Pyramid */}
            <polygon points="34,168 106,68 178,168" fill="#F59E0B" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="106,68 178,168 128,168" fill="#D97706" />
            {/* Brick lines */}
            {[94, 114, 134, 152].map((y, i) => (
              <line key={i} x1={94 - i * 13} y1={y} x2={122 + i * 11} y2={y} stroke="#92400E" strokeWidth="2" opacity="0.5" />
            ))}
            {/* Second Pyramid */}
            <polygon points="122,168 174,94 226,168" fill="#FBBF24" stroke="#0F172A" strokeWidth="3" strokeLinejoin="round" />
            {/* Sphinx Silhouette */}
            <path d="M140 192 H202 V176 H178 L174 156 C174 146 156 146 156 156 L152 174 H140 Z" fill="#B45309" stroke="#0F172A" strokeWidth="2.8" />
          </>
        );

      case 'cairo_tower':
        return (
          <>
            {/* Nile Water Base */}
            <rect x="0" y="186" width="240" height="54" fill="#0284C7" opacity="0.35" />
            {/* Tower Shaft */}
            <rect x="102" y="64" width="36" height="128" fill="#F8FAFC" stroke="#0F172A" strokeWidth="3.5" />
            {/* Iconic Lotus Lattice Mesh */}
            {[74, 92, 110, 128, 146, 164].map((y, i) => (
              <g key={i}>
                <line x1="102" y1={y} x2="138" y2={y + 18} stroke="#64748B" strokeWidth="2" />
                <line x1="138" y1={y} x2="102" y2={y + 18} stroke="#64748B" strokeWidth="2" />
              </g>
            ))}
            {/* Lotus Crown & Observation Deck */}
            <path d="M90 64 L102 44 H138 L150 64 Z" fill="#E2E8F0" stroke="#0F172A" strokeWidth="3" />
            <rect x="94" y="40" width="52" height="10" rx="4" fill="#F59E0B" stroke="#0F172A" strokeWidth="2.5" />
            <line x1="120" y1="40" x2="120" y2="18" stroke="#0F172A" strokeWidth="3" />
            <circle cx="120" cy="18" r="4" fill="#EF4444" />
            {/* Base Pedestal */}
            <rect x="86" y="184" width="68" height="14" rx="4" fill="#CBD5E1" stroke="#0F172A" strokeWidth="3" />
          </>
        );

      case 'eiffel_tower':
        return (
          <>
            {/* Clouds */}
            <circle cx="52" cy="64" r="16" fill="#FFFFFF" />
            <circle cx="68" cy="68" r="14" fill="#FFFFFF" />
            <circle cx="186" cy="78" r="16" fill="#FFFFFF" />
            {/* Tower Iron Structure */}
            <path d="M114 26 L126 26 L138 122 L176 202 L150 202 C142 178 134 166 120 166 C106 166 98 178 90 202 L64 202 L102 122 Z" fill="#78350F" stroke="#0F172A" strokeWidth="3.2" strokeLinejoin="round" />
            <rect x="94" y="122" width="52" height="10" rx="2" fill="#92400E" stroke="#0F172A" strokeWidth="2.5" />
            <rect x="104" y="84" width="32" height="8" rx="2" fill="#92400E" stroke="#0F172A" strokeWidth="2.5" />
            <line x1="120" y1="26" x2="120" y2="10" stroke="#0F172A" strokeWidth="3" />
            {/* Cross Lattice */}
            <line x1="104" y1="122" x2="136" y2="92" stroke="#FDE68A" strokeWidth="1.8" />
            <line x1="136" y1="122" x2="104" y2="92" stroke="#FDE68A" strokeWidth="1.8" />
          </>
        );

      case 'citadel':
        return (
          <>
            {/* Fortified Battlements Base */}
            <rect x="26" y="154" width="188" height="48" fill="#D6D3D1" stroke="#0F172A" strokeWidth="3.5" />
            {[34, 58, 82, 106, 130, 154, 178, 200].map((x, i) => (
              <rect key={i} x={x} y="142" width="14" height="14" fill="#D6D3D1" stroke="#0F172A" strokeWidth="2.5" />
            ))}
            {/* Main Dome & Side Domes */}
            <path d="M78 142 A42 42 0 0 1 162 142 Z" fill="#94A3B8" stroke="#0F172A" strokeWidth="3.5" />
            <path d="M56 142 A22 22 0 0 1 100 142 Z" fill="#CBD5E1" stroke="#0F172A" strokeWidth="2.5" />
            <path d="M140 142 A22 22 0 0 1 184 142 Z" fill="#CBD5E1" stroke="#0F172A" strokeWidth="2.5" />
            {/* Twin Slender Minarets */}
            <rect x="64" y="44" width="14" height="98" fill="#FEF3C7" stroke="#0F172A" strokeWidth="3" />
            <polygon points="64,44 78,44 71,22" fill="#64748B" stroke="#0F172A" strokeWidth="2.5" />
            <rect x="162" y="44" width="14" height="98" fill="#FEF3C7" stroke="#0F172A" strokeWidth="3" />
            <polygon points="162,44 176,44 169,22" fill="#64748B" stroke="#0F172A" strokeWidth="2.5" />
          </>
        );

      case 'nile_felucca':
        return (
          <>
            {/* Golden Sunset Sky & Sun */}
            <circle cx="176" cy="64" r="24" fill="#FDE047" />
            {/* Blue Nile Waves */}
            <rect x="0" y="154" width="240" height="86" fill="#0284C7" />
            <path d="M10 174 Q40 164 70 174 T130 174 T190 174 T230 174" fill="none" stroke="#7DD3FC" strokeWidth="3.5" strokeLinecap="round" />
            {/* Felucca Wooden Hull */}
            <path d="M52 146 H178 L160 168 H70 Z" fill="#78350F" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            {/* Mast & Iconic White Triangular Sail */}
            <line x1="112" y1="42" x2="112" y2="146" stroke="#451A03" strokeWidth="5" />
            <polygon points="112,38 176,126 112,138" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="112,56 76,128 112,132" fill="#F1F5F9" stroke="#0F172A" strokeWidth="2.8" strokeLinejoin="round" />
          </>
        );

      case 'cinema':
        return (
          <>
            {/* Big Screen */}
            <rect x="34" y="34" width="172" height="106" rx="8" fill="#F8FAFC" stroke="#475569" strokeWidth="5" />
            {/* Film Reel & Star on Screen */}
            <circle cx="120" cy="86" r="28" fill="#F59E0B" stroke="#0F172A" strokeWidth="3" />
            <polygon points="112,72 134,86 112,100" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
            {/* Red Velvet Curtains */}
            <path d="M22 24 H56 C48 74 48 114 34 152 H22 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="2.5" />
            <path d="M218 24 H184 C192 74 192 114 206 152 H218 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="2.5" />
            {/* Red Cinema Seats Row */}
            {[48, 86, 124, 162].map((x, i) => (
              <rect key={i} x={x} y="168" width="28" height="32" rx="6" fill="#EF4444" stroke="#7F1D1D" strokeWidth="2.5" />
            ))}
          </>
        );

      case 'metro':
        return (
          <>
            {/* Underground Tunnel Arch */}
            <path d="M36 184 V98 A84 84 0 0 1 204 98 V184 Z" fill="#334155" stroke="#0F172A" strokeWidth="4" />
            {/* Metro "M" Sign */}
            <circle cx="120" cy="48" r="20" fill="#DC2626" stroke="#FFFFFF" strokeWidth="3" />
            <path d="M111 56 V40 L120 50 L129 40 V56" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            {/* Modern Metro Train Front */}
            <rect x="74" y="84" width="92" height="94" rx="18" fill="#E2E8F0" stroke="#0F172A" strokeWidth="3.5" />
            <rect x="84" y="96" width="72" height="36" rx="8" fill="#0284C7" stroke="#0F172A" strokeWidth="2.5" />
            <rect x="74" y="142" width="92" height="12" fill="#EF4444" />
            <circle cx="92" cy="166" r="7" fill="#FDE047" stroke="#0F172A" strokeWidth="2" />
            <circle cx="148" cy="166" r="7" fill="#FDE047" stroke="#0F172A" strokeWidth="2" />
            {/* Tracks */}
            <line x1="60" y1="208" x2="96" y2="178" stroke="#475569" strokeWidth="5" />
            <line x1="180" y1="208" x2="144" y2="178" stroke="#475569" strokeWidth="5" />
          </>
        );

      case 'amusement_park':
        return (
          <>
            {/* Ferris Wheel Legs */}
            <line x1="120" y1="108" x2="72" y2="206" stroke="#475569" strokeWidth="7" strokeLinecap="round" />
            <line x1="120" y1="108" x2="168" y2="206" stroke="#475569" strokeWidth="7" strokeLinecap="round" />
            {/* Wheel Outer Ring */}
            <circle cx="120" cy="108" r="68" fill="none" stroke="#EC4899" strokeWidth="6" />
            <circle cx="120" cy="108" r="54" fill="none" stroke="#6366F1" strokeWidth="2.5" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => {
              const rad = (deg * Math.PI) / 180;
              const gx = 120 + Math.cos(rad) * 68;
              const gy = 108 + Math.sin(rad) * 68;
              const cols = ['#F59E0B', '#10B981', '#EF4444', '#3B82F6'];
              return (
                <g key={i}>
                  <line x1="120" y1="108" x2={gx} y2={gy} stroke="#94A3B8" strokeWidth="2.5" />
                  <rect x={gx - 10} y={gy - 6} width="20" height="14" rx="5" fill={cols[i % 4]} stroke="#0F172A" strokeWidth="2" />
                </g>
              );
            })}
            <circle cx="120" cy="108" r="10" fill="#FDE047" stroke="#0F172A" strokeWidth="2.5" />
          </>
        );

      case 'beach':
        return (
          <>
            {/* Sun & Sky */}
            <circle cx="54" cy="52" r="22" fill="#FDE047" />
            {/* Ocean */}
            <rect x="0" y="132" width="240" height="44" fill="#0EA5E9" />
            <path d="M0 144 Q30 138 60 144 T120 144 T180 144 T240 144" fill="none" stroke="#FFFFFF" strokeWidth="3" />
            {/* Golden Sand */}
            <path d="M0 166 Q120 150 240 166 V240 H0 Z" fill="#FDE68A" />
            {/* Palm Tree */}
            <path d="M54 174 Q64 114 48 66" fill="none" stroke="#92400E" strokeWidth="10" strokeLinecap="round" />
            <path d="M48 66 Q18 54 14 78 Q34 72 48 66 Z" fill="#16A34A" stroke="#14532D" strokeWidth="2" />
            <path d="M48 66 Q80 50 92 70 Q68 72 48 66 Z" fill="#22C55E" stroke="#14532D" strokeWidth="2" />
            {/* Striped Beach Umbrella */}
            <line x1="158" y1="102" x2="158" y2="180" stroke="#475569" strokeWidth="4.5" />
            <path d="M108 112 A50 38 0 0 1 208 112 Z" fill="#EF4444" stroke="#0F172A" strokeWidth="3" />
            <path d="M134 112 A24 38 0 0 1 182 112 Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
          </>
        );

      case 'saturn_space':
        return (
          <>
            {/* Stars */}
            {[[36, 44], [198, 46], [54, 178], [192, 186], [120, 32], [28, 120]].map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r={i % 2 === 0 ? 3.5 : 2.5} fill="#FEF08A" />
            ))}
            {/* Planet Sphere */}
            <circle cx="120" cy="120" r="46" fill="#F59E0B" stroke="#FDE68A" strokeWidth="2" />
            <path d="M76 110 Q120 120 164 110 M78 130 Q120 140 162 130" fill="none" stroke="#D97706" strokeWidth="5" />
            {/* Tilted Planetary Rings */}
            <ellipse cx="120" cy="120" rx="94" ry="24" transform="rotate(-22 120 120)" fill="none" stroke="#FDE047" strokeWidth="10" opacity="0.88" />
            <ellipse cx="120" cy="120" rx="76" ry="18" transform="rotate(-22 120 120)" fill="none" stroke="#38BDF8" strokeWidth="4" opacity="0.8" />
          </>
        );

      case 'stadium':
        return (
          <>
            {/* Outer Pitch Turf */}
            <rect x="20" y="40" width="200" height="160" rx="16" fill="#16A34A" stroke="#FFFFFF" strokeWidth="4" />
            {/* Turf Stripes */}
            <rect x="20" y="64" width="200" height="24" fill="#15803D" opacity="0.45" />
            <rect x="20" y="112" width="200" height="24" fill="#15803D" opacity="0.45" />
            <rect x="20" y="160" width="200" height="24" fill="#15803D" opacity="0.45" />
            {/* Pitch Markings */}
            <line x1="120" y1="40" x2="120" y2="200" stroke="#FFFFFF" strokeWidth="3.5" />
            <circle cx="120" cy="120" r="28" fill="none" stroke="#FFFFFF" strokeWidth="3.5" />
            <circle cx="120" cy="120" r="4" fill="#FFFFFF" />
            {/* Penalty Boxes */}
            <rect x="20" y="84" width="36" height="72" fill="none" stroke="#FFFFFF" strokeWidth="3.5" />
            <rect x="184" y="84" width="36" height="72" fill="none" stroke="#FFFFFF" strokeWidth="3.5" />
            {/* Ball at Center */}
            <circle cx="120" cy="120" r="9" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
          </>
        );

      case 'train':
        return (
          <>
            {/* Tracks */}
            <line x1="12" y1="186" x2="228" y2="186" stroke="#475569" strokeWidth="6" />
            {/* Steam Smoke */}
            <circle cx="66" cy="56" r="14" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2" />
            <circle cx="88" cy="42" r="18" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2" />
            <circle cx="116" cy="36" r="16" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2" />
            {/* Locomotive Body */}
            <rect x="44" y="102" width="106" height="62" rx="10" fill="#DC2626" stroke="#0F172A" strokeWidth="3.5" />
            <rect x="142" y="78" width="54" height="86" rx="8" fill="#B91C1C" stroke="#0F172A" strokeWidth="3.5" />
            <rect x="152" y="90" width="34" height="26" rx="4" fill="#BAE6FD" stroke="#0F172A" strokeWidth="2.5" />
            {/* Smokestack & Headlight */}
            <rect x="58" y="72" width="18" height="30" rx="3" fill="#1E293B" stroke="#0F172A" strokeWidth="3" />
            <circle cx="42" cy="128" r="10" fill="#FDE047" stroke="#0F172A" strokeWidth="2.5" />
            {/* Wheels */}
            {[74, 114, 166].map((cx, i) => (
              <g key={i}>
                <circle cx={cx} cy="170" r="18" fill="#1E293B" stroke="#0F172A" strokeWidth="3" />
                <circle cx={cx} cy="170" r="7" fill="#F59E0B" />
              </g>
            ))}
          </>
        );

      case 'wristwatch':
        return (
          <>
            {/* Stitched Leather Straps */}
            <rect x="92" y="18" width="56" height="58" rx="8" fill={`url(#${uid}-wood)`} stroke="#0F172A" strokeWidth="3.5" />
            <rect x="92" y="164" width="56" height="58" rx="8" fill={`url(#${uid}-wood)`} stroke="#0F172A" strokeWidth="3.5" />
            <line x1="98" y1="24" x2="98" y2="70" stroke="#FDE68A" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.7" />
            <line x1="142" y1="24" x2="142" y2="70" stroke="#FDE68A" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.7" />
            <line x1="98" y1="170" x2="98" y2="216" stroke="#FDE68A" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.7" />
            <line x1="142" y1="170" x2="142" y2="216" stroke="#FDE68A" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.7" />
            {[178, 190, 202].map((y, i) => (
              <circle key={i} cx="120" cy={y} r="2.4" fill="#0F172A" />
            ))}
            {/* Brushed Metallic Bezel */}
            <circle cx="120" cy="120" r="56" fill={`url(#${uid}-silver)`} stroke="#0F172A" strokeWidth="4" />
            <circle cx="120" cy="120" r="50" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity="0.6" />
            <rect x="174" y="112" width="10" height="16" rx="3" fill={`url(#${uid}-silver)`} stroke="#0F172A" strokeWidth="2.5" />
            {/* Clock Face */}
            <circle cx="120" cy="120" r="44" fill="#FFFFFF" stroke="#475569" strokeWidth="2.5" />
            {Array.from({ length: 60 }, (_, i) => {
              const rad = (i * 6 * Math.PI) / 180;
              const isHour = i % 5 === 0;
              const isQuarter = i % 15 === 0;
              const inner = isHour ? 33.5 : 37.5;
              return (
                <line
                  key={i}
                  x1={120 + Math.cos(rad) * inner}
                  y1={120 + Math.sin(rad) * inner}
                  x2={120 + Math.cos(rad) * 40.5}
                  y2={120 + Math.sin(rad) * 40.5}
                  stroke={isHour ? '#0F172A' : '#64748B'}
                  strokeWidth={isQuarter ? 3.5 : isHour ? 2.2 : 1}
                />
              );
            })}
            {/* Hands + Luminous Center */}
            <line x1="120" y1="120" x2="120" y2="88" stroke="#0F172A" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="120" y1="120" x2="144" y2="132" stroke="#EF4444" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="120" cy="120" r="5" fill="#F59E0B" stroke="#0F172A" strokeWidth="2" />
            <path d="M84 96 A44 44 0 0 1 154 94" fill="none" stroke={`url(#${uid}-glass)`} strokeWidth="6" strokeLinecap="round" opacity="0.55" />
          </>
        );

      case 'guitar':
        return (
          <>
            <g transform="rotate(-32 120 120)">
              {/* Headstock & Tuning Pegs */}
              <rect x="112" y="14" width="16" height="96" rx="3" fill={`url(#${uid}-wood)`} stroke="#0F172A" strokeWidth="3" />
              <rect x="108" y="8" width="24" height="22" rx="4" fill="#451A03" stroke="#0F172A" strokeWidth="3" />
              {[12, 19, 26].map((y, i) => (
                <g key={i}>
                  <line x1="103" y1={y} x2="108" y2={y} stroke="#CBD5E1" strokeWidth="2.5" />
                  <line x1="132" y1={y} x2="137" y2={y} stroke="#CBD5E1" strokeWidth="2.5" />
                </g>
              ))}
              {/* Brass Fret Wires */}
              {[38, 48, 58, 68, 78, 88, 98].map((y, i) => (
                <line key={i} x1="112.5" y1={y} x2="127.5" y2={y} stroke="#FDE047" strokeWidth="1.2" opacity="0.85" />
              ))}
              {/* Wooden Acoustic Body */}
              <path d="M84 114 C64 114 60 144 82 152 C60 164 56 206 94 216 L146 216 C184 206 180 164 158 152 C180 144 176 114 156 114 Z" fill="#D97706" stroke="#0F172A" strokeWidth="3.5" />
              <path d="M88 120 C74 122 72 138 84 146" fill="none" stroke="#FEF08A" strokeWidth="3" opacity="0.45" strokeLinecap="round" />
              {/* Pickguard + Soundhole Rosette */}
              <path d="M138 144 C156 146 164 166 146 174 C138 166 138 154 138 144 Z" fill="#78350F" opacity="0.75" />
              <circle cx="120" cy="144" r="18" fill="#1E293B" stroke="#FEF08A" strokeWidth="3.5" />
              <circle cx="120" cy="144" r="22" fill="none" stroke="#92400E" strokeWidth="1.6" strokeDasharray="3 3" />
              <rect x="100" y="182" width="40" height="10" rx="3" fill="#451A03" />
              {/* 6 Strings */}
              {[115, 117, 119, 121, 123, 125].map((x, i) => (
                <line key={i} x1={x} y1="28" x2={x} y2="182" stroke="#F8FAFC" strokeWidth="1" opacity="0.92" />
              ))}
            </g>
          </>
        );

      case 'bicycle':
        return (
          <>
            {/* Wheels */}
            {[64, 176].map((cx, i) => (
              <g key={i}>
                <circle cx={cx} cy="154" r="36" fill="none" stroke="#0F172A" strokeWidth="7" />
                <circle cx={cx} cy="154" r="30" fill="none" stroke="#94A3B8" strokeWidth="2" />
                {[0, 30, 60, 90, 120, 150].map((deg, j) => {
                  const rad = (deg * Math.PI) / 180;
                  return (
                    <line
                      key={j}
                      x1={cx - Math.cos(rad) * 30}
                      y1={154 - Math.sin(rad) * 30}
                      x2={cx + Math.cos(rad) * 30}
                      y2={154 + Math.sin(rad) * 30}
                      stroke="#64748B"
                      strokeWidth="1.6"
                    />
                  );
                })}
                <circle cx={cx} cy="154" r="5" fill={`url(#${uid}-silver)`} stroke="#0F172A" strokeWidth="1.5" />
              </g>
            ))}
            {/* Chain Drive */}
            <line x1="64" y1="150" x2="114" y2="145" stroke="#334155" strokeWidth="2.5" strokeDasharray="3 2" />
            <line x1="64" y1="158" x2="114" y2="163" stroke="#334155" strokeWidth="2.5" strokeDasharray="3 2" />
            {/* Red Frame */}
            <polygon points="64,154 114,154 154,104 94,104" fill="none" stroke="#EF4444" strokeWidth="7" strokeLinejoin="round" />
            <line x1="94" y1="88" x2="114" y2="154" stroke="#EF4444" strokeWidth="6" />
            <line x1="148" y1="82" x2="176" y2="154" stroke="#EF4444" strokeWidth="6" />
            {/* Seat & Handlebars */}
            <rect x="80" y="84" width="26" height="8" rx="4" fill="#1E293B" />
            <path d="M140 82 H164 Q172 82 170 92" fill="none" stroke="#1E293B" strokeWidth="6" strokeLinecap="round" />
            <circle cx="114" cy="154" r="10" fill={`url(#${uid}-silver)`} stroke="#0F172A" strokeWidth="2.5" />
          </>
        );

      case 'camera':
        return (
          <>
            {/* Flash / Viewfinder Prism */}
            <path d="M84 68 L96 46 H144 L156 68 Z" fill="#334155" stroke="#0F172A" strokeWidth="3.5" />
            <rect x="106" y="51" width="28" height="10" rx="2" fill="#E0F2FE" stroke="#0F172A" strokeWidth="1.5" />
            <rect x="44" y="58" width="24" height="12" rx="4" fill="#EF4444" stroke="#0F172A" strokeWidth="2.5" />
            {/* Camera Body */}
            <rect x="30" y="68" width="180" height="120" rx="18" fill="#1E293B" stroke="#0F172A" strokeWidth="4" />
            <rect x="30" y="86" width="180" height="16" fill={`url(#${uid}-silver)`} />
            {/* Multi-Ring Glass Lens + Aperture Blades */}
            <circle cx="126" cy="130" r="46" fill={`url(#${uid}-silver)`} stroke="#0F172A" strokeWidth="3.5" />
            <circle cx="126" cy="130" r="34" fill="#0F172A" />
            <circle cx="126" cy="130" r="22" fill="#0284C7" stroke="#38BDF8" strokeWidth="3" />
            <polygon points="126,115 139,122 139,138 126,145 113,138 113,122" fill="#0369A1" stroke="#7DD3FC" strokeWidth="1.2" opacity="0.85" />
            <circle cx="126" cy="130" r="8" fill="#0F172A" />
            <ellipse cx="116" cy="120" rx="8" ry="4" fill="#FFFFFF" opacity="0.72" transform="rotate(-35 116 120)" />
            <circle cx="136" cy="138" r="2.5" fill="#FFFFFF" opacity="0.5" />
            <circle cx="182" cy="112" r="8" fill="#FDE047" />
          </>
        );

      case 'rocket':
        return (
          <>
            {/* Stars */}
            <circle cx="44" cy="48" r="3" fill="#FFFFFF" />
            <circle cx="192" cy="64" r="3.5" fill="#FDE047" />
            <circle cx="48" cy="172" r="2.5" fill="#FFFFFF" />
            {/* Fiery Exhaust */}
            <polygon points="104,168 136,168 120,218" fill="#F97316" />
            <polygon points="110,168 130,168 120,202" fill="#FDE047" />
            {/* Side Fins */}
            <polygon points="88,136 58,176 92,168" fill="#EF4444" stroke="#0F172A" strokeWidth="3" strokeLinejoin="round" />
            <polygon points="152,136 182,176 148,168" fill="#EF4444" stroke="#0F172A" strokeWidth="3" strokeLinejoin="round" />
            {/* Rocket Hull */}
            <path d="M120 26 C152 56 156 124 146 168 H94 C84 124 88 56 120 26 Z" fill="#F8FAFC" stroke="#0F172A" strokeWidth="3.5" />
            <path d="M120 26 C138 44 144 66 146 72 H94 C96 66 102 44 120 26 Z" fill="#EF4444" />
            {/* Porthole Window */}
            <circle cx="120" cy="108" r="18" fill="#38BDF8" stroke="#475569" strokeWidth="5" />
            <ellipse cx="114" cy="102" rx="5" ry="3" fill="#FFFFFF" opacity="0.75" transform="rotate(-30 114 102)" />
          </>
        );

      case 'microphone':
        return (
          <>
            {/* Stand Base */}
            <ellipse cx="120" cy="204" rx="44" ry="12" fill="#334155" stroke="#0F172A" strokeWidth="3" />
            <rect x="115" y="148" width="10" height="56" fill="#475569" stroke="#0F172A" strokeWidth="2.5" />
            {/* Cradle Frame */}
            <path d="M74 96 C74 142 166 142 166 96" fill="none" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" />
            {/* Mic Capsule */}
            <rect x="90" y="34" width="60" height="94" rx="30" fill="#CBD5E1" stroke="#0F172A" strokeWidth="3.5" />
            <rect x="90" y="76" width="60" height="10" fill="#EC4899" stroke="#0F172A" strokeWidth="2" />
            {/* Grill Lines */}
            {[48, 58, 68, 96, 106].map((y, i) => (
              <line key={i} x1="98" y1={y} x2="142" y2={y} stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
            ))}
          </>
        );

      case 'airplane':
        return (
          <>
            {/* Fluffy Clouds */}
            <circle cx="52" cy="54" r="16" fill="#FFFFFF" opacity="0.8" />
            <circle cx="70" cy="58" r="14" fill="#FFFFFF" opacity="0.8" />
            <circle cx="186" cy="182" r="18" fill="#FFFFFF" opacity="0.8" />
            <g transform="rotate(-24 120 120)">
              {/* Swept Wings */}
              <polygon points="102,108 32,76 48,128 110,128" fill="#60A5FA" stroke="#0F172A" strokeWidth="3" strokeLinejoin="round" />
              <polygon points="102,132 32,164 48,112 110,112" fill="#3B82F6" stroke="#0F172A" strokeWidth="3" strokeLinejoin="round" />
              {/* Tail Fin */}
              <polygon points="34,110 18,74 44,104" fill="#EF4444" stroke="#0F172A" strokeWidth="2.8" />
              {/* Fuselage */}
              <path d="M28 120 C28 106 168 102 212 120 C168 138 28 134 28 120 Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3.5" />
              {/* Cockpit & Passenger Windows */}
              <path d="M178 112 L196 118 L178 124 Z" fill="#0F172A" />
              {[78, 96, 114, 132, 150].map((x, i) => (
                <circle key={i} cx={x} cy="118" r="3.5" fill="#0284C7" />
              ))}
            </g>
          </>
        );

      case 'telephone':
        return (
          <>
            {/* Retro Rotary Phone Body */}
            <path d="M46 184 L62 112 H178 L194 184 Z" fill="#DC2626" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            {/* Receiver Cradles */}
            <rect x="74" y="96" width="14" height="20" fill="#B91C1C" stroke="#0F172A" strokeWidth="2.5" />
            <rect x="152" y="96" width="14" height="20" fill="#B91C1C" stroke="#0F172A" strokeWidth="2.5" />
            {/* Classic Handset */}
            <path d="M46 84 C46 54 194 54 194 84 L190 98 L160 98 L156 80 L84 80 L80 98 L50 98 Z" fill="#EF4444" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            {/* Rotary Dial */}
            <circle cx="120" cy="148" r="28" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
            <circle cx="120" cy="148" r="10" fill="#FDE047" stroke="#0F172A" strokeWidth="2" />
            {[0, 40, 80, 120, 160, 200, 240, 280].map((deg, i) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <circle key={i} cx={120 + Math.cos(rad) * 19} cy={148 + Math.sin(rad) * 19} r="3.8" fill="#0F172A" />
              );
            })}
          </>
        );

      case 'hourglass':
        return (
          <>
            {/* Wooden Frame Top & Bottom */}
            <rect x="58" y="34" width="124" height="14" rx="5" fill="#78350F" stroke="#0F172A" strokeWidth="3" />
            <rect x="58" y="192" width="124" height="14" rx="5" fill="#78350F" stroke="#0F172A" strokeWidth="3" />
            <line x1="72" y1="48" x2="72" y2="192" stroke="#92400E" strokeWidth="6" />
            <line x1="168" y1="48" x2="168" y2="192" stroke="#92400E" strokeWidth="6" />
            {/* Glass Bulbs */}
            <path d="M84 48 H156 C156 96 126 110 126 120 C126 130 156 144 156 192 H84 C84 144 114 130 114 120 C114 110 84 96 84 48 Z" fill="#E0F2FE" fillOpacity="0.6" stroke="#0F172A" strokeWidth="3" />
            {/* Golden Flowing Sand */}
            <path d="M94 82 H146 C140 102 124 110 120 118 C116 110 100 102 94 82 Z" fill="#F59E0B" />
            <line x1="120" y1="120" x2="120" y2="164" stroke="#F59E0B" strokeWidth="3.5" strokeDasharray="4 3" />
            <path d="M90 190 C102 158 138 158 150 190 Z" fill="#F59E0B" />
          </>
        );

      case 'telescope':
        return (
          <>
            {/* Night Moon & Stars */}
            <circle cx="186" cy="48" r="18" fill="#FEF08A" />
            <circle cx="52" cy="48" r="3" fill="#FFFFFF" />
            <circle cx="96" cy="36" r="2.5" fill="#FDE047" />
            {/* Tripod Legs */}
            <line x1="118" y1="114" x2="74" y2="206" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" />
            <line x1="118" y1="114" x2="118" y2="206" stroke="#64748B" strokeWidth="7" strokeLinecap="round" />
            <line x1="118" y1="114" x2="162" y2="206" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" />
            {/* Optical Brass Barrel */}
            <g transform="rotate(-28 118 104)">
              <rect x="46" y="88" width="132" height="30" rx="6" fill="#F59E0B" stroke="#0F172A" strokeWidth="3.5" />
              <rect x="166" y="82" width="20" height="42" rx="4" fill="#B45309" stroke="#0F172A" strokeWidth="3" />
              <rect x="30" y="96" width="22" height="14" rx="3" fill="#334155" stroke="#0F172A" strokeWidth="2.5" />
              <ellipse cx="184" cy="103" rx="4" ry="16" fill="#38BDF8" />
            </g>
            <circle cx="118" cy="114" r="9" fill="#475569" stroke="#0F172A" strokeWidth="2.5" />
          </>
        );

      case 'compass':
        return (
          <>
            {/* Top Ring */}
            <circle cx="120" cy="30" r="14" fill="none" stroke="#B45309" strokeWidth="6" />
            <rect x="112" y="40" width="16" height="14" rx="3" fill="#D97706" stroke="#0F172A" strokeWidth="2.5" />
            {/* Brass Outer Case */}
            <circle cx="120" cy="128" r="76" fill="#F59E0B" stroke="#0F172A" strokeWidth="4" />
            <circle cx="120" cy="128" r="64" fill="#FFFBEB" stroke="#92400E" strokeWidth="3" />
            {/* Cardinal Ticks */}
            {[0, 90, 180, 270].map((deg, i) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <line
                  key={i}
                  x1={120 + Math.cos(rad) * 48}
                  y1={128 + Math.sin(rad) * 48}
                  x2={120 + Math.cos(rad) * 58}
                  y2={128 + Math.sin(rad) * 58}
                  stroke="#0F172A"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              );
            })}
            {/* Rotating Magnetic Needle */}
            <g transform="rotate(-35 120 128)">
              <polygon points="120,76 130,128 110,128" fill="#EF4444" stroke="#0F172A" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="120,180 130,128 110,128" fill="#E2E8F0" stroke="#0F172A" strokeWidth="2.5" strokeLinejoin="round" />
            </g>
            <circle cx="120" cy="128" r="8" fill="#F59E0B" stroke="#0F172A" strokeWidth="2.5" />
          </>
        );

      case 'ful_medames':
        return (
          <>
            {/* Copper Ful Qedra Pot */}
            <path d="M36 92 C28 118 32 146 60 150 C88 146 92 118 84 92 Z" fill="#D97706" stroke="#0F172A" strokeWidth="3.2" />
            <ellipse cx="60" cy="90" rx="22" ry="7" fill="#92400E" stroke="#0F172A" strokeWidth="2.8" />
            <path d="M46 66 L74 66 L70 90 L50 90 Z" fill="#B45309" stroke="#0F172A" strokeWidth="2.5" />
            {/* Creamy Ful Plate */}
            <ellipse cx="144" cy="144" rx="74" ry="44" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3.5" />
            <ellipse cx="144" cy="144" rx="60" ry="34" fill="#92400E" />
            {/* Individual Fava Beans */}
            {[[118, 138], [134, 152], [156, 134], [172, 148], [148, 160], [126, 156]].map(([cx, cy], i) => (
              <ellipse key={i} cx={cx} cy={cy} rx="6" ry="4" fill="#78350F" stroke="#451A03" strokeWidth="1.2" />
            ))}
            {/* Tahina Swirl & Olive Oil */}
            <path d="M114 142 Q138 124 156 144 Q166 156 138 156" fill="none" stroke="#FEF3C7" strokeWidth="7" strokeLinecap="round" />
            <circle cx="142" cy="142" r="9" fill="#84CC16" opacity="0.85" />
            {/* Parsley & Tomato Wedges */}
            <circle cx="168" cy="136" r="7" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.8" />
            <circle cx="122" cy="132" r="6" fill="#22C55E" stroke="#14532D" strokeWidth="1.5" />
            {/* Lemon Wedge */}
            <path d="M56 176 A22 22 0 0 0 98 176 Z" fill="#FACC15" stroke="#0F172A" strokeWidth="2.5" />
          </>
        );

      case 'kunafa':
        return (
          <>
            {/* Golden Copper Serving Tray */}
            <ellipse cx="120" cy="156" rx="90" ry="38" fill="#B45309" stroke="#0F172A" strokeWidth="3.5" />
            {/* Crispy Kunafa Base */}
            <ellipse cx="120" cy="138" rx="76" ry="30" fill="#F59E0B" stroke="#92400E" strokeWidth="3" />
            {/* Shredded Pastry Texture Lines */}
            {[128, 136, 144, 150].map((y, i) => (
              <path key={i} d={`M${56 + i * 4} ${y} Q120 ${y + 10} ${184 - i * 4} ${y}`} fill="none" stroke="#FDE047" strokeWidth="2.5" strokeDasharray="7 5" />
            ))}
            {/* Whipped Cream Middle Layer */}
            <ellipse cx="120" cy="116" rx="64" ry="22" fill="#FFFBEB" stroke="#E7DEC8" strokeWidth="2" />
            {/* Fresh Golden Mango Cubes Crown */}
            {[
              [84, 96], [106, 92], [130, 94], [150, 98],
              [96, 108], [120, 106], [142, 110],
            ].map(([x, y], i) => (
              <rect key={i} x={x} y={y} width="18" height="16" rx="4" fill={i % 2 === 0 ? '#FB923C' : '#FACC15'} stroke="#0F172A" strokeWidth="2" transform={`rotate(${(i - 3) * 7} ${x + 9} ${y + 8})`} />
            ))}
            {/* Crushed Pistachio Garnish */}
            {[[110, 90], [132, 88], [122, 104], [146, 102], [96, 102]].map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r="3.2" fill="#16A34A" />
            ))}
          </>
        );

      case 'cat':
        return (
          <>
            {/* Curled Tail */}
            <path d="M164 176 C198 174 206 132 184 126" fill="none" stroke="#EA580C" strokeWidth="14" strokeLinecap="round" />
            <path d="M164 176 C198 174 206 132 184 126" fill="none" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
            {/* Sitting Body & Belly */}
            <ellipse cx="120" cy="158" rx="46" ry="48" fill="#F97316" stroke="#0F172A" strokeWidth="3.5" />
            <ellipse cx="120" cy="166" rx="26" ry="34" fill="#FEF3C7" />
            {/* Triangular Cat Ears */}
            <polygon points="74,90 82,42 106,72" fill="#F97316" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="82,82 86,56 100,72" fill="#FDA4AF" />
            <polygon points="166,90 158,42 134,72" fill="#F97316" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="158,82 154,56 140,72" fill="#FDA4AF" />
            {/* Head */}
            <circle cx="120" cy="100" r="42" fill="#FB923C" stroke="#0F172A" strokeWidth="3.5" />
            {/* Forehead Tabby Stripes */}
            <line x1="120" y1="62" x2="120" y2="76" stroke="#9A3412" strokeWidth="4" strokeLinecap="round" />
            <line x1="110" y1="64" x2="112" y2="76" stroke="#9A3412" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="130" y1="64" x2="128" y2="76" stroke="#9A3412" strokeWidth="3.5" strokeLinecap="round" />
            {/* Bright Emerald Eyes */}
            <ellipse cx="102" cy="98" rx="7" ry="9" fill="#10B981" stroke="#0F172A" strokeWidth="2.2" />
            <ellipse cx="138" cy="98" rx="7" ry="9" fill="#10B981" stroke="#0F172A" strokeWidth="2.2" />
            <ellipse cx="102" cy="98" rx="2.5" ry="6.5" fill="#0F172A" />
            <ellipse cx="138" cy="98" rx="2.5" ry="6.5" fill="#0F172A" />
            {/* Pink Nose & Whiskers */}
            <polygon points="114,110 126,110 120,118" fill="#FB7185" stroke="#0F172A" strokeWidth="1.8" />
            <line x1="68" y1="108" x2="96" y2="112" stroke="#0F172A" strokeWidth="2" />
            <line x1="68" y1="118" x2="96" y2="117" stroke="#0F172A" strokeWidth="2" />
            <line x1="172" y1="108" x2="144" y2="112" stroke="#0F172A" strokeWidth="2" />
            <line x1="172" y1="118" x2="144" y2="117" stroke="#0F172A" strokeWidth="2" />
          </>
        );

      case 'zebra':
        return (
          <>
            {/* Savanna Grass Base */}
            <rect x="0" y="182" width="240" height="58" fill="#86EFAC" opacity="0.65" />
            {/* Legs */}
            <rect x="74" y="144" width="14" height="54" rx="5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
            <rect x="150" y="144" width="14" height="54" rx="5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
            {/* Zebra Body */}
            <rect x="64" y="102" width="112" height="56" rx="24" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3.5" />
            {/* Bold Black Stripes on Body */}
            {[80, 98, 116, 134, 152].map((x, i) => (
              <path key={i} d={`M${x} 104 Q${x + 6} 130 ${x - 2} 156`} fill="none" stroke="#0F172A" strokeWidth="7" strokeLinecap="round" />
            ))}
            {/* Neck & Spiky Mane */}
            <polygon points="68,120 44,58 76,56 96,112" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M74 56 L86 48 L88 64 L98 62 L94 78 L104 78 L98 94" fill="none" stroke="#0F172A" strokeWidth="6" strokeLinecap="round" />
            {/* Neck Stripes */}
            <line x1="56" y1="74" x2="80" y2="74" stroke="#0F172A" strokeWidth="5.5" />
            <line x1="60" y1="90" x2="86" y2="90" stroke="#0F172A" strokeWidth="5.5" />
            {/* Zebra Snout & Ears */}
            <polygon points="44,58 76,56 62,36" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
            <ellipse cx="42" cy="68" rx="22" ry="12" transform="rotate(-18 42 68)" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3.5" />
            <ellipse cx="26" cy="74" rx="8" ry="10" fill="#334155" />
            <circle cx="52" cy="60" r="4" fill="#0F172A" />
          </>
        );

      case 'headphones':
        return (
          <>
            {/* Padded Headband Arc */}
            <path d="M50 132 C50 48 190 48 190 132" fill="none" stroke="#1E293B" strokeWidth="18" strokeLinecap="round" />
            <path d="M70 76 C94 52 146 52 170 76" fill="none" stroke="#4F46E5" strokeWidth="10" strokeLinecap="round" />
            {/* Left Earcup & Soft Cushion */}
            <rect x="34" y="114" width="32" height="72" rx="14" fill="#4F46E5" stroke="#0F172A" strokeWidth="3.5" />
            <rect x="60" y="122" width="16" height="56" rx="8" fill="#1E293B" stroke="#0F172A" strokeWidth="2.5" />
            <circle cx="48" cy="150" r="10" fill="none" stroke="#38BDF8" strokeWidth="3.5" />
            {/* Right Earcup & Soft Cushion */}
            <rect x="174" y="114" width="32" height="72" rx="14" fill="#4F46E5" stroke="#0F172A" strokeWidth="3.5" />
            <rect x="164" y="122" width="16" height="56" rx="8" fill="#1E293B" stroke="#0F172A" strokeWidth="2.5" />
            <circle cx="192" cy="150" r="10" fill="none" stroke="#38BDF8" strokeWidth="3.5" />
            {/* Gaming Boom Mic */}
            <path d="M48 178 Q56 206 106 204" fill="none" stroke="#334155" strokeWidth="5" strokeLinecap="round" />
            <ellipse cx="110" cy="204" rx="10" ry="6" fill="#EC4899" stroke="#0F172A" strokeWidth="2.5" />
          </>
        );

      default:
        return (
          <g>
            <circle cx="120" cy="120" r="64" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="5" />
            <circle cx="110" cy="110" r="34" fill="none" stroke="#0F172A" strokeWidth="8" />
            <line x1="135" y1="135" x2="168" y2="168" stroke="#0F172A" strokeWidth="10" strokeLinecap="round" />
            <text
              x="110"
              y="122"
              textAnchor="middle"
              fontSize="36"
              fontWeight="900"
              fill="#D97706"
            >
              ؟
            </text>
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 240 240"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={item.bgFrom} />
          <stop offset="100%" stopColor={item.bgTo} />
        </linearGradient>
        <linearGradient id={`${uid}-silver`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F1F5F9" />
          <stop offset="48%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id={`${uid}-wood`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#B45309" />
          <stop offset="55%" stopColor="#92400E" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
        <linearGradient id={`${uid}-glass`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.15" />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.42" />
          <stop offset="65%" stopColor="#FFFFFF" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0.14" />
        </radialGradient>
        <pattern id={`${uid}-dots`} width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="1.1" fill="#0F172A" opacity="0.045" />
          <circle cx="12" cy="12" r="1.1" fill="#FFFFFF" opacity="0.09" />
        </pattern>
      </defs>
      <rect width="240" height="240" fill={`url(#${uid}-bg)`} />
      <rect width="240" height="240" fill={`url(#${uid}-dots)`} />
      <circle cx="120" cy="120" r="102" fill="#FFFFFF" opacity="0.14" />
      <g>{renderArtwork()}</g>
      <rect width="240" height="240" fill={`url(#${uid}-glow)`} pointerEvents="none" />
    </svg>
  );
};
