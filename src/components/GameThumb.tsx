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
 * navy + gold frame. Falls back to the rich SVG icon badge content.
 */
export const GameThumb: React.FC<GameThumbProps> = ({
  gameId,
  size = 'lg',
  floatDelay = 0,
  className = '',
  children,
}) => {
  const src = GAME_THUMBNAILS[gameId];
  const [failed, setFailed] = useState(false);
  const sizeCls =
    size === 'lg' ? 'w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl' : 'w-12 h-12 rounded-2xl';

  if (!src || failed) return <>{children}</>;

  return (
    <div
      style={{ animationDelay: `${floatDelay}s` }}
      className={`relative shrink-0 ${sizeCls} overflow-hidden bg-[#0F172A] border-2 border-[#F59E0B]/80 shadow-[0_6px_0_rgba(15,23,42,0.28),0_10px_18px_rgba(15,23,42,0.25)] animate-float-icon ${className}`}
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
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F172A]/35 via-transparent to-white/15"
      />
    </div>
  );
};
