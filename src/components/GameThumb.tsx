import React, { useState } from 'react';
import { GAME_THUMBNAILS } from '../utils/assetManifest';

interface GameThumbProps {
  gameId: string;
  size?: 'md' | 'lg';
  floatDelay?: number;
  className?: string;
  children: React.ReactNode; // icon fallback when no illustrated asset exists / fails
}

/**
 * Illustrated thumbnail from existing public/assets art, in the shared
 * design-system frame: navy surface, category-accent edge (inherited
 * --qada-accent from the card), token radius. Gold is reserved for the
 * primary action, so the frame never uses it decoratively.
 * Falls back to the rich SVG icon badge content.
 */
export const GameThumb: React.FC<GameThumbProps> = ({
  gameId,
  size = 'lg',
  className = '',
  children,
}) => {
  const src = GAME_THUMBNAILS[gameId];
  const [failed, setFailed] = useState(false);
  const sizeCls = size === 'lg' ? 'w-[72px] h-[72px]' : 'w-14 h-14';

  if (!src || failed) return <>{children}</>;

  return (
    <div
      className={`relative shrink-0 ${sizeCls} overflow-hidden rounded-[var(--qada-radius-lg)] bg-[var(--qada-navy-900)] border-2 border-[color-mix(in_srgb,var(--qada-accent,var(--qada-accent-party))_70%,transparent)] shadow-[0_6px_0_rgba(9,16,32,0.55),0_10px_18px_rgba(15,23,42,0.3)] ${className}`}
    >
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[var(--qada-navy-950)]/35 via-transparent to-white/10"
      />
    </div>
  );
};
