import React, { useId } from 'react';

/**
 * Neo-classical Bank building SVG & classic Arabic "بنك الحظ" emblem
 * inspired by the classic Egyptian Bank El-Hazz board center.
 */
export const BankElHazzBuildingSvg: React.FC<{ className?: string }> = ({
  className = 'w-32 h-24',
}) => {
  const uid = useId().replace(/:/g, '');
  const wallGrad = `bank_wall_${uid}`;

  return (
    <svg viewBox="0 0 220 148" className={className} role="img" aria-label="مبنى بنك الحظ">
      <defs>
        <linearGradient id={wallGrad} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
      </defs>

      {/* Soft ground shadow & trees */}
      <ellipse cx="110" cy="134" rx="92" ry="9" fill="#B45309" fillOpacity="0.28" />
      <circle cx="28" cy="112" r="14" fill="#15803D" stroke="#0F172A" strokeWidth="2" />
      <circle cx="192" cy="112" r="14" fill="#15803D" stroke="#0F172A" strokeWidth="2" />
      <circle cx="38" cy="120" r="10" fill="#22C55E" stroke="#0F172A" strokeWidth="1.8" />
      <circle cx="182" cy="120" r="10" fill="#22C55E" stroke="#0F172A" strokeWidth="1.8" />

      {/* Stepped base */}
      <rect x="34" y="122" width="152" height="10" rx="2" fill="#CBD5E1" stroke="#0F172A" strokeWidth="2" />
      <rect x="42" y="114" width="136" height="8" rx="1" fill="#F1F5F9" stroke="#0F172A" strokeWidth="2" />

      {/* Main building facade */}
      <rect x="46" y="52" width="128" height="62" fill={`url(#${wallGrad})`} stroke="#0F172A" strokeWidth="2.2" />

      {/* 4 Classical Columns */}
      {[56, 80, 128, 152].map((x) => (
        <g key={x}>
          <rect x={x} y="54" width="12" height="60" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.8" />
          <line x1={x + 4} y1="58" x2={x + 4} y2="110" stroke="#94A3B8" strokeWidth="1" />
          <line x1={x + 8} y1="58" x2={x + 8} y2="110" stroke="#94A3B8" strokeWidth="1" />
        </g>
      ))}

      {/* Arched Entrance Door */}
      <path d="M 96 114 V 80 A 14 14 0 0 1 124 80 V 114 Z" fill="#334155" stroke="#0F172A" strokeWidth="2" />
      <path d="M 101 114 V 82 A 9 9 0 0 1 119 82 V 114 Z" fill="#64748B" />

      {/* Pediment & Signboard ("BANK ELHAZ") */}
      <rect x="40" y="34" width="140" height="20" rx="2" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
      <rect x="46" y="38" width="128" height="12" fill="#FEE2E2" />
      <text
        x="110"
        y="47.5"
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="900"
        fontFamily="Cairo, sans-serif"
        fill="#991B1B"
        letterSpacing="0.8"
      >
        BANK ELHAZ
      </text>

      {/* Triangle roof pediment */}
      <polygon points="34,34 110,12 186,34" fill="#E2E8F0" stroke="#0F172A" strokeWidth="2.2" />
      <polygon points="56,31 110,17 164,31" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.2" />

      {/* Arabic Banner "بنك الحظ" over steps */}
      <g transform="translate(110, 128)">
        <rect x="-48" y="-12" width="96" height="24" rx="6" fill="#991B1B" stroke="#FEF08A" strokeWidth="1.8" />
        <text
          x="0"
          y="5"
          textAnchor="middle"
          fontSize="14"
          fontWeight="900"
          fontFamily="Cairo, sans-serif"
          fill="#FEF9C3"
        >
          بنك الحظ
        </text>
      </g>
    </svg>
  );
};

/**
 * Tilted mini banknote stack graphic for the classic yellow board hub.
 */
export const BanknoteStackSvg: React.FC<{
  tint?: 'pink' | 'green' | 'blue';
  className?: string;
}> = ({ tint = 'green', className = 'w-14 h-9' }) => {
  const palette =
    tint === 'pink'
      ? { bg: '#FECDD3', border: '#9F1239', accent: '#FDA4AF' }
      : tint === 'blue'
        ? { bg: '#BAE6FD', border: '#075985', accent: '#7DD3FC' }
        : { bg: '#D9F99D', border: '#3F6212', accent: '#BEF264' };

  return (
    <svg viewBox="0 0 80 48" className={className} aria-hidden="true">
      <rect x="6" y="7" width="68" height="36" rx="4" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
      <rect x="2" y="3" width="68" height="36" rx="4" fill={palette.bg} stroke="#1E293B" strokeWidth="1.8" />
      <rect x="7" y="8" width="58" height="26" rx="2" fill="none" stroke={palette.border} strokeWidth="1.2" strokeDasharray="3 2" />
      <circle cx="36" cy="21" r="10" fill={palette.accent} stroke={palette.border} strokeWidth="1.4" />
      <text x="36" y="25" textAnchor="middle" fontSize="11" fontWeight="900" fontFamily="Cairo, sans-serif" fill={palette.border}>
        ١ ج
      </text>
    </svg>
  );
};

/**
 * Classic glossy 3D-style plastic board pawn icon.
 */
export const ClassicBoardPawn: React.FC<{
  colorHex: string;
  sizeClass?: string;
}> = ({ colorHex, sizeClass = 'w-4 h-5 sm:w-5 sm:h-6' }) => (
  <svg viewBox="0 0 24 30" className={`${sizeClass} drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]`} aria-hidden="true">
    {/* Base */}
    <ellipse cx="12" cy="25.5" rx="8.5" ry="3.2" fill={colorHex} stroke="#FFFFFF" strokeWidth="1.6" />
    {/* Cone body */}
    <path d="M 5.5 24 L 9.5 11 H 14.5 L 18.5 24 Z" fill={colorHex} stroke="#FFFFFF" strokeWidth="1.4" strokeLinejoin="round" />
    {/* Head sphere */}
    <circle cx="12" cy="7.5" r="5.2" fill={colorHex} stroke="#FFFFFF" strokeWidth="1.5" />
    {/* Specular shine */}
    <circle cx="10.4" cy="6" r="1.4" fill="#FFFFFF" fillOpacity="0.65" />
  </svg>
);

/**
 * Corner & special tile mini SVG illustrations matching classic Bank El-Hazz art.
 */
export const TileCornerIllustration: React.FC<{
  type: 'go' | 'jail' | 'rest' | 'gotojail' | 'luck' | 'tax';
}> = ({ type }) => {
  if (type === 'go') {
    return (
      <svg viewBox="0 0 40 24" className="w-6 h-4 sm:w-8 sm:h-5 mx-auto" aria-hidden="true">
        <path d="M 6 12 H 30" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        <polygon points="35,12 25,6 25,18" fill="#FEF08A" />
      </svg>
    );
  }
  if (type === 'jail') {
    return (
      <svg viewBox="0 0 40 32" className="w-6 h-5 sm:w-7 sm:h-6 mx-auto" aria-hidden="true">
        <rect x="5" y="3" width="30" height="26" rx="4" fill="#475569" stroke="#0F172A" strokeWidth="1.8" />
        <circle cx="20" cy="15" r="6.5" fill="#FDE68A" />
        <circle cx="18" cy="14" r="1" fill="#0F172A" />
        <circle cx="22" cy="14" r="1" fill="#0F172A" />
        {[11, 17, 23, 29].map((x) => (
          <line key={x} x1={x} y1="4" x2={x} y2="28" stroke="#0F172A" strokeWidth="2.2" />
        ))}
      </svg>
    );
  }
  if (type === 'rest') {
    return (
      <svg viewBox="0 0 40 30" className="w-6 h-5 sm:w-7 sm:h-6 mx-auto" aria-hidden="true">
        <rect x="6" y="12" width="28" height="14" rx="3" fill="#92400E" stroke="#0F172A" strokeWidth="1.6" />
        <path d="M 6 13 C 6 5, 34 5, 34 13 Z" fill="#B45309" stroke="#0F172A" strokeWidth="1.6" />
        <rect x="17" y="11" width="6" height="6" rx="1" fill="#FACC15" stroke="#0F172A" strokeWidth="1" />
      </svg>
    );
  }
  if (type === 'gotojail') {
    return (
      <svg viewBox="0 0 40 30" className="w-6 h-5 sm:w-7 sm:h-6 mx-auto" aria-hidden="true">
        <rect x="8" y="13" width="24" height="11" rx="3" fill="#1D4ED8" stroke="#0F172A" strokeWidth="1.6" />
        <rect x="13" y="8" width="14" height="7" rx="2" fill="#60A5FA" stroke="#0F172A" strokeWidth="1.4" />
        <rect x="17" y="4" width="6" height="4" rx="1" fill="#EF4444" />
        <circle cx="13" cy="24" r="3" fill="#0F172A" />
        <circle cx="27" cy="24" r="3" fill="#0F172A" />
      </svg>
    );
  }
  if (type === 'luck') {
    return (
      <svg viewBox="0 0 36 26" className="w-5 h-3.5 sm:w-7 sm:h-5 mx-auto" aria-hidden="true">
        <rect x="3" y="5" width="14" height="14" rx="3" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.6" transform="rotate(-10 10 12)" />
        <circle cx="10" cy="12" r="1.6" fill="#DC2626" />
        <rect x="18" y="7" width="14" height="14" rx="3" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.6" transform="rotate(10 25 14)" />
        <circle cx="22" cy="11" r="1.3" fill="#0F172A" />
        <circle cx="28" cy="17" r="1.3" fill="#0F172A" />
      </svg>
    );
  }
  // tax / court scales
  return (
    <svg viewBox="0 0 36 28" className="w-5 h-4 sm:w-6 sm:h-5 mx-auto" aria-hidden="true">
      <line x1="18" y1="4" x2="18" y2="24" stroke="#78350F" strokeWidth="2.2" />
      <line x1="8" y1="8" x2="28" y2="8" stroke="#78350F" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M 6 17 Q 10 21 14 17 Z" fill="#D97706" stroke="#78350F" strokeWidth="1.2" />
      <path d="M 22 17 Q 26 21 30 17 Z" fill="#D97706" stroke="#78350F" strokeWidth="1.2" />
      <line x1="10" y1="8" x2="6" y2="17" stroke="#78350F" strokeWidth="1.2" />
      <line x1="10" y1="8" x2="14" y2="17" stroke="#78350F" strokeWidth="1.2" />
      <line x1="26" y1="8" x2="22" y2="17" stroke="#78350F" strokeWidth="1.2" />
      <line x1="26" y1="8" x2="30" y2="17" stroke="#78350F" strokeWidth="1.2" />
    </svg>
  );
};
