export type ArcadeColorId = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange';

export interface ArcadeColorTheme {
  id: ArcadeColorId;
  name: string;
  hex: string;
  darkHex: string;
  lightHex: string;
  textOnColor: string;
  bgClass: string;
  borderClass: string;
  shadowClass: string;
}

export const ARCADE_COLORS: Record<ArcadeColorId, ArcadeColorTheme> = {
  red: {
    id: 'red',
    name: 'أحمر',
    hex: '#ef4444',
    darkHex: '#991b1b',
    lightHex: '#fca5a5',
    textOnColor: '#ffffff',
    bgClass: 'bg-[#ef4444]',
    borderClass: 'border-[#fca5a5]/50',
    shadowClass: 'shadow-[0_5px_0_#b91c1c,0_8px_16px_rgba(185,28,28,0.16)]',
  },
  blue: {
    id: 'blue',
    name: 'أزرق',
    hex: '#0ea5e9',
    darkHex: '#0369a1',
    lightHex: '#7dd3fc',
    textOnColor: '#ffffff',
    bgClass: 'bg-[#0ea5e9]',
    borderClass: 'border-[#7dd3fc]/50',
    shadowClass: 'shadow-[0_5px_0_#0369a1,0_8px_16px_rgba(3,105,161,0.16)]',
  },
  green: {
    id: 'green',
    name: 'أخضر',
    hex: '#10b981',
    darkHex: '#047857',
    lightHex: '#6ee7b7',
    textOnColor: '#ffffff',
    bgClass: 'bg-[#10b981]',
    borderClass: 'border-[#6ee7b7]/50',
    shadowClass: 'shadow-[0_5px_0_#047857,0_8px_16px_rgba(4,120,87,0.16)]',
  },
  yellow: {
    id: 'yellow',
    name: 'أصفر',
    hex: '#f59e0b',
    darkHex: '#b45309',
    lightHex: '#fde047',
    textOnColor: '#1e293b',
    bgClass: 'bg-[#f59e0b]',
    borderClass: 'border-[#fef08a]/60',
    shadowClass: 'shadow-[0_5px_0_#b45309,0_8px_16px_rgba(180,83,9,0.16)]',
  },
  purple: {
    id: 'purple',
    name: 'بنفسجي',
    hex: '#8b5cf6',
    darkHex: '#5b21b6',
    lightHex: '#c4b5fd',
    textOnColor: '#ffffff',
    bgClass: 'bg-[#8b5cf6]',
    borderClass: 'border-[#c4b5fd]/50',
    shadowClass: 'shadow-[0_5px_0_#5b21b6,0_8px_16px_rgba(91,33,182,0.16)]',
  },
  orange: {
    id: 'orange',
    name: 'برتقالي',
    hex: '#f97316',
    darkHex: '#c2410c',
    lightHex: '#fdba74',
    textOnColor: '#ffffff',
    bgClass: 'bg-[#f97316]',
    borderClass: 'border-[#fdba74]/50',
    shadowClass: 'shadow-[0_5px_0_#c2410c,0_8px_16px_rgba(194,65,12,0.16)]',
  },
};

export const ARCADE_COLOR_ORDER: ArcadeColorId[] = ['red', 'blue', 'green', 'yellow'];
export const TURN_ARCADE_COLOR_ORDER: ArcadeColorId[] = [
  'red',
  'blue',
  'green',
  'yellow',
  'purple',
  'orange',
];

export type CornerSlot = 'bottom-right' | 'top-left' | 'bottom-left' | 'top-right';

export interface ArcadePlayer {
  id: string;
  name: string;
  colorId: ArcadeColorId;
  score: number;
  seatSlot?: CornerSlot;
}

export interface ArcadeDelta {
  playerId: string;
  delta: number;
}

export interface CornerPlacement {
  slot: CornerSlot;
  label: string;
  isTop: boolean;
}

export const ALL_CORNER_SLOTS: CornerSlot[] = [
  'bottom-right',
  'top-left',
  'bottom-left',
  'top-right',
];

export const CORNER_SLOT_META: Record<CornerSlot, CornerPlacement> = {
  'bottom-right': { slot: 'bottom-right', label: 'أسفل اليمين', isTop: false },
  'top-left': { slot: 'top-left', label: 'أعلى اليسار', isTop: true },
  'bottom-left': { slot: 'bottom-left', label: 'أسفل اليسار', isTop: false },
  'top-right': { slot: 'top-right', label: 'أعلى اليمين', isTop: true },
};

/**
 * Returns physical corner slots (independent of RTL) for 2, 3, or 4 players
 * so opposite/diagonal corners maximize thumb room on a single phone.
 */
export function getCornerPlacements(count: number): CornerPlacement[] {
  if (count === 2) {
    return [CORNER_SLOT_META['bottom-right'], CORNER_SLOT_META['top-left']];
  }
  if (count === 3) {
    return [
      CORNER_SLOT_META['bottom-right'],
      CORNER_SLOT_META['top-left'],
      CORNER_SLOT_META['bottom-left'],
    ];
  }
  return [
    CORNER_SLOT_META['bottom-right'],
    CORNER_SLOT_META['top-left'],
    CORNER_SLOT_META['bottom-left'],
    CORNER_SLOT_META['top-right'],
  ];
}

/**
 * Resolves 1-to-1 corner placements for players while honoring each player's
 * persisted `seatSlot` and guaranteeing unique slots without scrambling.
 */
export function resolveCornerPlacements(
  players: ReadonlyArray<{ id?: string; seatSlot?: CornerSlot }>
): CornerPlacement[] {
  const count = Math.min(4, Math.max(0, players.length));
  if (count === 0) return [];

  const assigned: Array<CornerSlot | null> = new Array(count).fill(null);
  const used = new Set<CornerSlot>();

  for (let i = 0; i < count; i++) {
    const preferred = players[i]?.seatSlot;
    if (preferred && CORNER_SLOT_META[preferred] && !used.has(preferred)) {
      assigned[i] = preferred;
      used.add(preferred);
    }
  }

  const fallbackOrder = [
    ...getCornerPlacements(count).map((c) => c.slot),
    ...ALL_CORNER_SLOTS,
  ];
  for (let i = 0; i < count; i++) {
    if (!assigned[i]) {
      const next = fallbackOrder.find((slot) => !used.has(slot)) ?? ALL_CORNER_SLOTS[i % 4];
      assigned[i] = next;
      used.add(next);
    }
  }

  return assigned.map((slot) => CORNER_SLOT_META[slot as CornerSlot]);
}

const BANNER_TO_ARCADE_COLOR: Record<string, ArcadeColorId> = {
  coral: 'red',
  crimson: 'red',
  rose: 'red',
  pink: 'purple',
  fuchsia: 'purple',
  plum: 'purple',
  violet: 'purple',
  blue: 'blue',
  sky: 'blue',
  cyan: 'blue',
  indigo: 'blue',
  green: 'green',
  emerald: 'green',
  lime: 'green',
  orange: 'orange',
  amber: 'yellow',
};

/**
 * Deterministically maps any Player or ArcadePlayer into an ArcadePlayer,
 * preserving stable color identity bound to player.id / player.color rather
 * than scrambling on array offset.
 */
export function resolveStableArcadePlayers(
  players: ReadonlyArray<{
    id: string;
    name: string;
    score: number;
    color?: string;
    colorId?: ArcadeColorId;
    seatSlot?: CornerSlot;
  }>,
  palette: ArcadeColorId[] = TURN_ARCADE_COLOR_ORDER
): ArcadePlayer[] {
  const used = new Set<ArcadeColorId>();
  return players.map((p, idx) => {
    let colorId: ArcadeColorId =
      p.colorId ?? (p.color ? BANNER_TO_ARCADE_COLOR[p.color] : undefined) ?? palette[idx % palette.length];
    if (used.has(colorId) && used.size < palette.length) {
      colorId = palette.find((c) => !used.has(c)) ?? colorId;
    }
    used.add(colorId);
    return {
      id: p.id,
      name: p.name,
      colorId,
      score: p.score,
      seatSlot: p.seatSlot,
    };
  });
}

export const DEFAULT_ARCADE_PLAYERS: ArcadePlayer[] = [
  { id: 'arc_1', name: 'مينا منصور', colorId: 'red', score: 0, seatSlot: 'bottom-right' },
  { id: 'arc_2', name: 'كيرلس عصام', colorId: 'blue', score: 0, seatSlot: 'top-left' },
  { id: 'arc_3', name: 'مينا عاطف', colorId: 'green', score: 0, seatSlot: 'bottom-left' },
  { id: 'arc_4', name: 'مينا عماد', colorId: 'yellow', score: 0, seatSlot: 'top-right' },
];
