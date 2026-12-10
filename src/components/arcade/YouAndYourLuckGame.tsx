import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Compass,
  Crown,
  Footprints,
  Sparkles,
  Users,
} from 'lucide-react';
import { useGoHome } from '../../contexts/NavigationContext';
import { useArcadeTouchLock } from '../../hooks/useArcadeTouchLock';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import {
  ARCADE_COLORS,
  ArcadeColorId,
  ArcadeDelta,
  ArcadePlayer,
  TURN_ARCADE_COLOR_ORDER,
} from '../../types/arcade';
import { Player, RoundDelta } from '../../types/game';
import { formatNumber } from '../../utils/formatNumber';
import { GameFX } from '../../utils/gameFX';
import { recordArcadeWin } from '../../utils/sessionStats';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { ConfirmModal } from '../ConfirmModal';
import { HomeLogoBadge } from '../HomeLogoBadge';
import { LeaderboardScreen } from '../LeaderboardScreen';
import { ArcadeFloatingHud } from './ArcadeFloatingHud';
import { ArcadePreGameSetup } from './ArcadePreGameSetup';
import { ArcadeSeriesOverlay } from './ArcadeSeriesOverlay';
import { ArcadeWinnerSpotlight } from './ArcadeWinnerSpotlight';

interface YouAndYourLuckGameProps {
  players: Array<Player | ArcadePlayer>;
  onApplyDeltas: (deltas: RoundDelta[]) => void;
  onExitToArcadeHub: () => void;
  onTournamentFinish?: (deltas: RoundDelta[]) => void;
  onEditPlayers?: () => void;
}

type LuckSubMode = 'glass_bridge' | 'memory_path' | 'maze_luck';
type MatchPhase =
  | 'SETUP'
  | 'PLAYING'
  | 'INTER_ROUND'
  | 'WINNER_SPOTLIGHT'
  | 'LEADERBOARD';

const LUCK_MODES: Array<{
  id: LuckSubMode;
  title: string;
  desc: string;
  emoji: string;
  badgeColor: string;
}> = [
  {
    id: 'glass_bridge',
    title: 'جسر الأزاز',
    desc: '8 صفوف أزاز قدامك.. اختار يمين ولا شمال قبل ما ينكسر وتقع في المية!',
    emoji: '🪟',
    badgeColor: 'bg-[#0EA5E9]',
  },
  {
    id: 'memory_path',
    title: 'طريق الذاكرة',
    desc: 'احفظ الطريق الآمن في 3.5 ثانية واجري قبل ما الصدمة ترجعك للبداية!',
    emoji: '🧠',
    badgeColor: 'bg-[#8B5CF6]',
  },
  {
    id: 'maze_luck',
    title: 'متاهة الحظ',
    desc: 'كشاف ضلمة وأفخاخ وبوابات سحرية.. أول واحد يوصل للتاج في المتاهة يكسب!',
    emoji: '🌀',
    badgeColor: 'bg-[#F59E0B]',
  },
];

// ---- Helpers ----
function normalizeToArcade(players: Array<Player | ArcadePlayer>): ArcadePlayer[] {
  return players.map((p, idx) => {
    const colorId: ArcadeColorId =
      'colorId' in p && p.colorId
        ? p.colorId
        : TURN_ARCADE_COLOR_ORDER[idx % TURN_ARCADE_COLOR_ORDER.length];
    return {
      id: p.id,
      name: p.name,
      colorId,
      score: p.score,
    };
  });
}

function normalizeToPartyPlayers(players: Array<Player | ArcadePlayer>): Player[] {
  const bannerMap: Record<ArcadeColorId, Player['color']> = {
    red: 'coral',
    blue: 'blue',
    green: 'green',
    yellow: 'orange',
    purple: 'plum',
    orange: 'orange',
  };
  return players.map((p, idx) => {
    if ('avatarId' in p && 'color' in p) {
      return p;
    }
    return {
      id: p.id,
      name: p.name,
      score: p.score,
      avatarId: idx % 8,
      color: bannerMap[p.colorId] ?? 'blue',
    };
  });
}

// Glass Bridge State
interface GlassRow {
  safeSide: 'left' | 'right';
  leftState: 'intact' | 'safe_lit' | 'broken';
  rightState: 'intact' | 'safe_lit' | 'broken';
}

interface ShardParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  size: number;
  color: string;
  alpha: number;
}

// Memory Path State
const MEM_COLS = 6;
const MEM_ROWS = 10;

interface MemPlayerState {
  playerId: string;
  col: number;
  row: number;
  stunUntil: number;
  flashWrongUntil: number;
  reachedGoal: boolean;
}

function generateMemoryPath(): Set<string> {
  const safe = new Set<string>();
  let c = Math.floor(Math.random() * MEM_COLS);
  safe.add(`${MEM_ROWS - 1},${c}`);
  let r = MEM_ROWS - 1;
  while (r > 0) {
    const roll = Math.random();
    if (roll < 0.45) {
      r -= 1;
    } else if (roll < 0.72 && c > 0) {
      c -= 1;
    } else if (c < MEM_COLS - 1) {
      c += 1;
    } else {
      r -= 1;
    }
    safe.add(`${r},${c}`);
    // Ensure progress doesn't stall by adding upward link occasionally
    if (r > 0 && Math.random() < 0.25) {
      r -= 1;
      safe.add(`${r},${c}`);
    }
  }
  return safe;
}

// Maze of Luck State
const MAZE_COLS = 11;
const MAZE_ROWS = 13;

interface MazeCell {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
  trap?: 'stun' | 'teleport' | 'torch';
  used?: boolean;
}

interface MazePlayerState {
  playerId: string;
  col: number;
  row: number;
  stunUntil: number;
  torchBoostUntil: number;
  lastBanner?: string;
  lastBannerUntil?: number;
}

function generateMaze(): { grid: MazeCell[][]; goal: { col: number; row: number } } {
  const grid: MazeCell[][] = Array.from({ length: MAZE_ROWS }, () =>
    Array.from({ length: MAZE_COLS }, () => ({
      top: true,
      right: true,
      bottom: true,
      left: true,
    }))
  );
  const visited = Array.from({ length: MAZE_ROWS }, () =>
    Array.from({ length: MAZE_COLS }, () => false)
  );
  const stack: Array<{ r: number; c: number }> = [{ r: MAZE_ROWS - 1, c: Math.floor(MAZE_COLS / 2) }];
  visited[MAZE_ROWS - 1][Math.floor(MAZE_COLS / 2)] = true;

  const dirs = [
    { dr: -1, dc: 0, wall: 'top' as const, opp: 'bottom' as const },
    { dr: 0, dc: 1, wall: 'right' as const, opp: 'left' as const },
    { dr: 1, dc: 0, wall: 'bottom' as const, opp: 'top' as const },
    { dr: 0, dc: -1, wall: 'left' as const, opp: 'right' as const },
  ];

  while (stack.length > 0) {
    const curr = stack[stack.length - 1];
    const neighbors = dirs
      .map((d) => ({ ...d, nr: curr.r + d.dr, nc: curr.c + d.dc }))
      .filter(
        (n) =>
          n.nr >= 0 &&
          n.nr < MAZE_ROWS &&
          n.nc >= 0 &&
          n.nc < MAZE_COLS &&
          !visited[n.nr][n.nc]
      );
    if (neighbors.length === 0) {
      stack.pop();
    } else {
      const pick = neighbors[Math.floor(Math.random() * neighbors.length)];
      grid[curr.r][curr.c][pick.wall] = false;
      grid[pick.nr][pick.nc][pick.opp] = false;
      visited[pick.nr][pick.nc] = true;
      stack.push({ r: pick.nr, c: pick.nc });
    }
  }

  // Carve a few extra loops so multiple routes exist
  for (let i = 0; i < 16; i++) {
    const r = 1 + Math.floor(Math.random() * (MAZE_ROWS - 2));
    const c = 1 + Math.floor(Math.random() * (MAZE_COLS - 2));
    const d = dirs[Math.floor(Math.random() * dirs.length)];
    const nr = r + d.dr;
    const nc = c + d.dc;
    if (nr >= 0 && nr < MAZE_ROWS && nc >= 0 && nc < MAZE_COLS) {
      grid[r][c][d.wall] = false;
      grid[nr][nc][d.opp] = false;
    }
  }

  const goal = { col: Math.floor(MAZE_COLS / 2), row: 0 };

  // Scatter traps/boosts (avoid start row and goal cell)
  let trapsPlaced = 0;
  for (let tries = 0; tries < 60 && trapsPlaced < 12; tries++) {
    const r = 1 + Math.floor(Math.random() * (MAZE_ROWS - 3));
    const c = Math.floor(Math.random() * MAZE_COLS);
    if (r === goal.row && c === goal.col) continue;
    if (grid[r][c].trap) continue;
    const roll = Math.random();
    grid[r][c].trap = roll < 0.42 ? 'stun' : roll < 0.78 ? 'teleport' : 'torch';
    trapsPlaced += 1;
  }

  return { grid, goal };
}

export const YouAndYourLuckGame: React.FC<YouAndYourLuckGameProps> = ({
  players,
  onApplyDeltas,
  onExitToArcadeHub,
  onTournamentFinish,
  onEditPlayers,
}) => {
  const goHome = useGoHome();
  const arenaContainerRef = useRef<HTMLDivElement>(null);

  // Active selection up to 6 players if group is > 6
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    players.slice(0, 6).map((p) => p.id)
  );
  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => players.some((p) => p.id === id));
      if (valid.length >= 2) return valid.slice(0, 6);
      return players.slice(0, 6).map((p) => p.id);
    });
  }, [players]);

  const activeRawPlayers = useMemo(() => {
    const picked = players.filter((p) => selectedIds.includes(p.id));
    return picked.length >= 2 ? picked.slice(0, 6) : players.slice(0, 6);
  }, [players, selectedIds]);

  const arcadePlayers = useMemo(() => normalizeToArcade(activeRawPlayers), [activeRawPlayers]);
  const partyPlayers = useMemo(() => normalizeToPartyPlayers(players), [players]);

  const [subMode, setSubMode] = useState<LuckSubMode>('glass_bridge');
  const [phase, setPhase] = useState<MatchPhase>('SETUP');
  const [totalRounds, setTotalRounds] = useState<number>(3);
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [seriesScores, setSeriesScores] = useState<Record<string, number>>({});
  const [lastRoundDeltas, setLastRoundDeltas] = useState<ArcadeDelta[]>([]);
  const [lastRoundHeadline, setLastRoundHeadline] = useState<string>('');
  const [finalDeltas, setFinalDeltas] = useState<RoundDelta[]>([]);
  const [finalHeadline, setFinalHeadline] = useState<string>('');
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [muted, setMuted] = useState(() => GameFX.isMuted());

  useEffect(() => {
    return GameFX.subscribe(setMuted);
  }, []);

  const isPlaying = phase === 'PLAYING' || phase === 'INTER_ROUND';
  useArcadeTouchLock(isPlaying, arenaContainerRef);
  useNavigationGuard(isPlaying, () => setShowExitConfirm(true));

  // ---- Shared Round Ending Helper ----
  const seriesScoresRef = useRef<Record<string, number>>({});
  seriesScoresRef.current = seriesScores;
  const roundEndedRef = useRef(false);
  const interRoundTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (interRoundTimerRef.current !== null) {
      window.clearTimeout(interRoundTimerRef.current);
      interRoundTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const finalizeSeries = useCallback(
    (finalMap: Record<string, number>) => {
      const sorted = [...arcadePlayers].sort(
        (a, b) => (finalMap[b.id] ?? 0) - (finalMap[a.id] ?? 0)
      );
      const topScore = sorted[0] ? finalMap[sorted[0].id] ?? 0 : 0;
      const winners = sorted.filter((p) => (finalMap[p.id] ?? 0) === topScore && topScore > 0);
      winners.forEach((w) => recordArcadeWin(w.id));

      const deltas: RoundDelta[] = players.map((p) => ({
        playerId: p.id,
        delta: finalMap[p.id] ?? 0,
      }));
      onApplyDeltas(deltas);
      setFinalDeltas(deltas);

      const headline =
        winners.length === 1
          ? `🏆 ${winners[0].name} بطل الحظ والنجاة!`
          : winners.length > 1
            ? `🤝 تعادل بطولي بين ${winners.map((w) => w.name).join(' و ')}!`
            : 'انتهت جولات إنت ورزقك!';
      setFinalHeadline(headline);
      GameFX.play('victoryFanfare');
      setPhase('WINNER_SPOTLIGHT');
    },
    [arcadePlayers, onApplyDeltas, players]
  );

  const finishRound = useCallback(
    (winnerIds: string[], headline: string, bonusPerWinner = 3) => {
      if (roundEndedRef.current) return;
      roundEndedRef.current = true;
      soundManager.stopMusic();

      const roundDeltas: ArcadeDelta[] = arcadePlayers.map((p) => ({
        playerId: p.id,
        delta: winnerIds.includes(p.id) ? bonusPerWinner : 0,
      }));
      const nextSeries: Record<string, number> = { ...seriesScoresRef.current };
      roundDeltas.forEach((d) => {
        nextSeries[d.playerId] = (nextSeries[d.playerId] ?? 0) + d.delta;
      });
      seriesScoresRef.current = nextSeries;
      setSeriesScores(nextSeries);
      setLastRoundDeltas(roundDeltas);
      setLastRoundHeadline(headline);

      if (currentRound >= totalRounds) {
        finalizeSeries(nextSeries);
      } else {
        GameFX.play('victoryFanfare');
        setPhase('INTER_ROUND');
        clearTimers();
        interRoundTimerRef.current = window.setTimeout(() => {
          setCurrentRound((r) => r + 1);
          setPhase('PLAYING');
        }, 2900);
      }
    },
    [arcadePlayers, clearTimers, currentRound, finalizeSeries, totalRounds]
  );

  // =========================================================================
  // SUB-MODE 1: GLASS BRIDGE (جسر الأزاز)
  // =========================================================================
  const GLASS_ROW_COUNT = 8;
  const glassCanvasRef = useRef<HTMLCanvasElement>(null);
  const [glassRows, setGlassRows] = useState<GlassRow[]>([]);
  const [glassQueue, setGlassQueue] = useState<string[]>([]);
  const [glassFallenIds, setGlassFallenIds] = useState<string[]>([]);
  const [glassRowIdx, setGlassRowIdx] = useState<number>(-1);
  const [glassBusy, setGlassBusy] = useState<boolean>(false);
  const [glassBanner, setGlassBanner] = useState<string>('اختار يمين ولا شمال!');
  const [glassVisualX, setGlassVisualX] = useState<number>(0); // -1 left, 0 center, 1 right
  const [glassFallPct, setGlassFallPct] = useState<number>(0);
  const glassShardsRef = useRef<ShardParticle[]>([]);
  const glassBestRef = useRef<{ row: number; ids: string[] }>({ row: -1, ids: [] });
  const glassTokenPosRef = useRef<{ x: number; y: number; initialized: boolean }>({
    x: 0,
    y: 0,
    initialized: false,
  });

  // =========================================================================
  // SUB-MODE 2: MEMORY PATH (طريق الذاكرة)
  // =========================================================================
  const memCanvasRef = useRef<HTMLCanvasElement>(null);
  const memSafePathRef = useRef<Set<string>>(new Set());
  const memRevealUntilRef = useRef<number>(0);
  const memPlayersRef = useRef<MemPlayerState[]>([]);
  const [memCountdownLabel, setMemCountdownLabel] = useState<string>('احفظ الطريق!');
  const lastMemLabelRef = useRef<string>('احفظ الطريق!');

  // =========================================================================
  // SUB-MODE 3: MAZE OF LUCK (متاهة الحظ)
  // =========================================================================
  const mazeCanvasRef = useRef<HTMLCanvasElement>(null);
  const fogCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mazeDataRef = useRef<{ grid: MazeCell[][]; goal: { col: number; row: number } }>({
    grid: [],
    goal: { col: 5, row: 0 },
  });
  const mazePlayersRef = useRef<MazePlayerState[]>([]);
  const [mazeInfoBanner, setMazeInfoBanner] = useState<string>('استكشف المتاهة بالكشاف!');

  // Initialize a round whenever phase enters PLAYING or currentRound updates
  const initRound = useCallback(() => {
    roundEndedRef.current = false;
    glassShardsRef.current = [];
    glassBestRef.current = { row: -1, ids: [] };
    glassTokenPosRef.current = { x: 0, y: 0, initialized: false };

    if (subMode === 'glass_bridge') {
      const rows: GlassRow[] = Array.from({ length: GLASS_ROW_COUNT }, () => ({
        safeSide: Math.random() < 0.5 ? 'left' : 'right',
        leftState: 'intact',
        rightState: 'intact',
      }));
      const shuffledOrder = [...arcadePlayers]
        .sort(() => Math.random() - 0.5)
        .map((p) => p.id);
      setGlassRows(rows);
      setGlassQueue(shuffledOrder);
      setGlassFallenIds([]);
      setGlassRowIdx(-1);
      setGlassVisualX(0);
      setGlassFallPct(0);
      setGlassBusy(false);
      const first = arcadePlayers.find((p) => p.id === shuffledOrder[0]);
      setGlassBanner(`دور ${first?.name ?? ''} — اختار قزازة!`);
    } else if (subMode === 'memory_path') {
      memSafePathRef.current = generateMemoryPath();
      memRevealUntilRef.current = performance.now() + 3600;
      const spacing = Math.max(1, Math.floor(MEM_COLS / arcadePlayers.length));
      memPlayersRef.current = arcadePlayers.map((p, idx) => ({
        playerId: p.id,
        col: Math.min(MEM_COLS - 1, idx * spacing),
        row: MEM_ROWS - 1,
        stunUntil: 0,
        flashWrongUntil: 0,
        reachedGoal: false,
      }));
      lastMemLabelRef.current = 'احفظ الطريق المنور!';
      setMemCountdownLabel('احفظ الطريق المنور!');
      GameFX.play('countdownTick');
    } else {
      const generated = generateMaze();
      mazeDataRef.current = generated;
      mazePlayersRef.current = arcadePlayers.map((p, idx) => ({
        playerId: p.id,
        col: Math.min(MAZE_COLS - 1, Math.max(0, Math.floor(MAZE_COLS / 2) + (idx % 3) - 1)),
        row: MAZE_ROWS - 1,
        stunUntil: 0,
        torchBoostUntil: 0,
      }));
      setMazeInfoBanner('اتحرك في الضلمة ووصل للتاج الذهبي 👑');
    }
  }, [arcadePlayers, subMode]);

  useEffect(() => {
    if (phase === 'PLAYING') {
      initRound();
    }
  }, [phase, currentRound, initRound]);

  // =========================================================================
  // GLASS BRIDGE ACTION HANDLER
  // =========================================================================
  const handleGlassStep = useCallback(
    (side: 'left' | 'right') => {
      if (phase !== 'PLAYING' || subMode !== 'glass_bridge' || glassBusy || roundEndedRef.current) {
        return;
      }
      const nextRow = glassRowIdx + 1;
      if (nextRow >= GLASS_ROW_COUNT) return;

      const activeId = glassQueue[0];
      const activePlayer = arcadePlayers.find((p) => p.id === activeId);
      const targetRow = glassRows[nextRow];
      const chosenState = side === 'left' ? targetRow.leftState : targetRow.rightState;
      if (chosenState === 'broken') {
        GameFX.play('failBuzz');
        setGlassBanner('اللوح ده مكسور بالفعل! اختار الناحية التانية!');
        return;
      }

      setGlassBusy(true);
      setGlassVisualX(side === 'left' ? -1 : 1);
      setGlassRowIdx(nextRow);

      const isSafe = targetRow.safeSide === side;
      if (isSafe) {
        GameFX.play('click');
        triggerHaptic(18);
        if (nextRow > glassBestRef.current.row) {
          glassBestRef.current = { row: nextRow, ids: [activeId] };
        } else if (
          nextRow === glassBestRef.current.row &&
          !glassBestRef.current.ids.includes(activeId)
        ) {
          glassBestRef.current.ids.push(activeId);
        }
        setGlassRows((prev) =>
          prev.map((r, i) =>
            i === nextRow
              ? {
                  ...r,
                  leftState: side === 'left' ? 'safe_lit' : r.leftState,
                  rightState: side === 'right' ? 'safe_lit' : r.rightState,
                }
              : r
          )
        );

        if (nextRow === GLASS_ROW_COUNT - 1) {
          setGlassBanner(`🎉 ${activePlayer?.name ?? ''} عبر جسر الأزاز كامل!`);
          window.setTimeout(() => {
            finishRound([activeId], `🪟 ${activePlayer?.name ?? 'البطل'} عبر جسر الأزاز بسلام!`, 3);
          }, 700);
        } else {
          setGlassBanner(`أمان! ${activePlayer?.name ?? ''} كمل للصف ${formatNumber(nextRow + 2)}!`);
          window.setTimeout(() => setGlassBusy(false), 320);
        }
      } else {
        // Shatter!
        GameFX.play('explosion');
        GameFX.shake(arenaContainerRef.current, 360);
        GameFX.vibrate([40, 30, 60]);

        const canvas = glassCanvasRef.current;
        const w = canvas ? canvas.clientWidth : 340;
        const h = canvas ? canvas.clientHeight : 360;
        const t = nextRow / (GLASS_ROW_COUNT - 1);
        const scale = 1 - t * 0.28;
        const py = h * (0.76 - t * 0.59);
        const paneW = w * 0.27 * scale;
        const gap = w * 0.08 * scale;
        const px =
          side === 'left' ? w / 2 - gap / 2 - paneW / 2 : w / 2 + gap / 2 + paneW / 2;

        const shards: ShardParticle[] = [];
        for (let s = 0; s < 26; s++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 60 + Math.random() * 190;
          shards.push({
            x: px + (Math.random() - 0.5) * 28,
            y: py + (Math.random() - 0.5) * 18,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 60,
            rot: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 10,
            size: 5 + Math.random() * 9,
            color: s % 3 === 0 ? '#E0F2FE' : s % 3 === 1 ? '#7DD3FC' : '#38BDF8',
            alpha: 1,
          });
        }
        glassShardsRef.current.push(...shards);

        setGlassRows((prev) =>
          prev.map((r, i) =>
            i === nextRow
              ? {
                  ...r,
                  leftState: side === 'left' ? 'broken' : r.leftState,
                  rightState: side === 'right' ? 'broken' : r.rightState,
                }
              : r
          )
        );
        setGlassFallPct(1);
        setGlassBanner(`💥 طراااخ! ${activePlayer?.name ?? ''} وقع!`);

        window.setTimeout(() => {
          const remaining = glassQueue.slice(1);
          setGlassFallenIds((prev) => (prev.includes(activeId) ? prev : [...prev, activeId]));
          if (remaining.length === 0) {
            const bestIds =
              glassBestRef.current.ids.length > 0 ? glassBestRef.current.ids : [activeId];
            const bestRow = Math.max(0, glassBestRef.current.row);
            const bestNames = bestIds
              .map((id) => arcadePlayers.find((p) => p.id === id)?.name)
              .filter(Boolean)
              .join(' و ');
            finishRound(
              bestIds,
              bestIds.length > 1
                ? `💥 الكل وقع! ${bestNames} وصلوا لأبعد صف (${formatNumber(bestRow + 1)})!`
                : `💥 الكل وقع! ${bestNames || activePlayer?.name || ''} وصل لأبعد صف (${formatNumber(bestRow + 1)})!`,
              2
            );
          } else {
            const nextPlayer = arcadePlayers.find((p) => p.id === remaining[0]);
            glassTokenPosRef.current.initialized = false;
            setGlassQueue(remaining);
            setGlassRowIdx(-1);
            setGlassVisualX(0);
            setGlassFallPct(0);
            setGlassBusy(false);
            setGlassBanner(`دور ${nextPlayer?.name ?? ''} — الصفوف المنورة أمان!`);
          }
        }, 1000);
      }
    },
    [arcadePlayers, finishRound, glassBusy, glassQueue, glassRowIdx, glassRows, phase, subMode]
  );

  // Render Glass Bridge loop
  useEffect(() => {
    if (phase !== 'PLAYING' || subMode !== 'glass_bridge') return;
    let rafId = 0;
    let last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const canvas = glassCanvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
        canvas.width = Math.floor(cw * dpr);
        canvas.height = Math.floor(ch * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Deep abyss water backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, ch);
      bgGrad.addColorStop(0, '#070B19');
      bgGrad.addColorStop(0.55, '#0F172A');
      bgGrad.addColorStop(1, '#082F49');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cw, ch);

      // Subtle glowing depth side rails with cross-beam supports
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cw * 0.22, ch * 0.08);
      ctx.lineTo(cw * 0.11, ch * 0.86);
      ctx.moveTo(cw * 0.78, ch * 0.08);
      ctx.lineTo(cw * 0.89, ch * 0.86);
      ctx.stroke();

      // Finish gold platform at top with warm glow
      const finW = cw * 0.5;
      const finH = 24;
      const finY = 8;
      ctx.save();
      ctx.shadowColor = 'rgba(245, 158, 11, 0.45)';
      ctx.shadowBlur = 12;
      const finGrad = ctx.createLinearGradient(0, finY, 0, finY + finH);
      finGrad.addColorStop(0, '#FBBF24');
      finGrad.addColorStop(1, '#D97706');
      ctx.fillStyle = finGrad;
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(cw / 2 - finW / 2, finY, finW, finH, 10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 12px Cairo, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👑 خط النهاية', cw / 2, finY + finH / 2 + 1);

      // Starting dock platform at bottom
      const startDockY = ch * 0.855;
      const startDockH = Math.max(38, ch - startDockY - 6);
      const startDockW = cw * 0.84;
      const dockGrad = ctx.createLinearGradient(0, startDockY, 0, startDockY + startDockH);
      dockGrad.addColorStop(0, '#1E293B');
      dockGrad.addColorStop(1, '#0F172A');
      ctx.fillStyle = dockGrad;
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cw / 2 - startDockW / 2, startDockY, startDockW, startDockH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
      ctx.font = 'bold 10px Cairo, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('منصة البداية', cw / 2, startDockY + 3);

      // 8 rows rendered from far (index 7) near top to close (index 0) near start dock
      const nextStepRow = glassRowIdx + 1;
      for (let i = GLASS_ROW_COUNT - 1; i >= 0; i--) {
        const t = i / (GLASS_ROW_COUNT - 1); // 0 = bottom closest, 1 = top farthest
        const y = ch * (0.76 - t * 0.59);
        const scale = 1 - t * 0.28;
        const paneW = cw * 0.27 * scale;
        const paneH = Math.min(30, ch * 0.068) * scale;
        const gap = cw * 0.08 * scale;
        const row = glassRows[i];
        const isCurrentTargetRow = i === nextStepRow && !glassBusy;

        const drawPane = (side: 'left' | 'right', px: number) => {
          const st = row ? (side === 'left' ? row.leftState : row.rightState) : 'intact';
          if (st === 'broken') {
            ctx.save();
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(px - paneW / 2, y - paneH / 2, paneW, paneH);
            ctx.setLineDash([]);
            // Broken shard stubs in corners
            ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
            ctx.beginPath();
            ctx.moveTo(px - paneW / 2, y - paneH / 2);
            ctx.lineTo(px - paneW / 2 + 10 * scale, y - paneH / 2);
            ctx.lineTo(px - paneW / 2, y - paneH / 2 + 8 * scale);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
            return;
          }
          ctx.save();
          if (st === 'safe_lit') {
            ctx.fillStyle = 'rgba(16, 185, 129, 0.56)';
            ctx.strokeStyle = '#6EE7B7';
            ctx.shadowColor = '#10B981';
            ctx.shadowBlur = 14;
          } else if (isCurrentTargetRow) {
            ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
            ctx.strokeStyle = '#38BDF8';
            ctx.shadowColor = '#38BDF8';
            ctx.shadowBlur = 10;
          } else {
            ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
            ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
          }
          ctx.lineWidth = isCurrentTargetRow ? 2.5 : 1.8;
          ctx.beginPath();
          ctx.roundRect(px - paneW / 2, y - paneH / 2, paneW, paneH, 8 * scale);
          ctx.fill();
          ctx.stroke();

          // Tempered glass rim highlight + double diagonal gleam
          ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
          ctx.beginPath();
          ctx.moveTo(px - paneW * 0.36, y - paneH * 0.36);
          ctx.lineTo(px - paneW * 0.14, y - paneH * 0.36);
          ctx.lineTo(px - paneW * 0.32, y + paneH * 0.36);
          ctx.lineTo(px - paneW * 0.44, y + paneH * 0.36);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
          ctx.beginPath();
          ctx.moveTo(px - paneW * 0.04, y - paneH * 0.36);
          ctx.lineTo(px + paneW * 0.06, y - paneH * 0.36);
          ctx.lineTo(px - paneW * 0.1, y + paneH * 0.36);
          ctx.lineTo(px - paneW * 0.2, y + paneH * 0.36);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        };

        drawPane('left', cw / 2 - gap / 2 - paneW / 2);
        drawPane('right', cw / 2 + gap / 2 + paneW / 2);
      }

      // Draw all players standing on the Start Dock (waiting & fallen players)
      const activeId = glassQueue[0];
      const dockPlayers = arcadePlayers.filter(
        (p) => p.id !== activeId || glassRowIdx < 0
      );
      const dockCount = Math.max(1, arcadePlayers.length);
      const getDockSpot = (playerId: string) => {
        const idx = arcadePlayers.findIndex((p) => p.id === playerId);
        const usableW = startDockW * 0.84;
        const stepX = dockCount > 1 ? usableW / (dockCount - 1) : 0;
        const dx =
          dockCount > 1 ? cw / 2 - usableW / 2 + idx * stepX : cw / 2;
        const dy = startDockY + startDockH * 0.63;
        return { x: dx, y: dy };
      };

      dockPlayers.forEach((p) => {
        if (p.id === activeId) return; // Active player drawn with smooth tween below
        const spot = getDockSpot(p.id);
        const theme = ARCADE_COLORS[p.colorId];
        const hasFallen = glassFallenIds.includes(p.id);

        ctx.save();
        ctx.globalAlpha = hasFallen ? 0.38 : 0.92;
        ctx.fillStyle = theme.hex;
        ctx.strokeStyle = hasFallen ? '#F43F5E' : '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.textOnColor;
        ctx.font = 'bold 9px Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(hasFallen ? '✕' : p.name.slice(0, 3), spot.x, spot.y);
        ctx.restore();
      });

      // Draw active player token with smooth 60fps interpolation onto left/right glass tile
      const activeP = arcadePlayers.find((p) => p.id === activeId);
      if (activeP) {
        const theme = ARCADE_COLORS[activeP.colorId];
        let targetX = getDockSpot(activeP.id).x;
        let targetY = getDockSpot(activeP.id).y;
        let scale = 1;

        if (glassRowIdx >= 0) {
          const t = glassRowIdx / (GLASS_ROW_COUNT - 1);
          scale = Math.max(0.65, 1 - t * 0.28);
          const gap = cw * 0.08 * scale;
          const paneW = cw * 0.27 * scale;
          targetY = ch * (0.76 - t * 0.59) + glassFallPct * 72;
          targetX =
            glassVisualX < 0
              ? cw / 2 - gap / 2 - paneW / 2
              : glassVisualX > 0
                ? cw / 2 + gap / 2 + paneW / 2
                : cw / 2;
          if (glassFallPct > 0) {
            scale *= Math.max(0.45, 1 - glassFallPct * 0.45);
          }
        }

        const tokenPos = glassTokenPosRef.current;
        if (!tokenPos.initialized) {
          tokenPos.x = targetX;
          tokenPos.y = targetY;
          tokenPos.initialized = true;
        } else {
          const smooth = 1 - Math.exp(-16 * dt);
          tokenPos.x += (targetX - tokenPos.x) * smooth;
          tokenPos.y += (targetY - tokenPos.y) * smooth;
        }

        const hopLift = glassFallPct === 0 ? Math.min(12, Math.abs(targetY - tokenPos.y) * 0.22) : 0;
        const drawY = tokenPos.y - hopLift;

        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - glassFallPct * 0.85);
        ctx.fillStyle = theme.hex;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.shadowColor = theme.hex;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(tokenPos.x, drawY, 15 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.textOnColor;
        ctx.font = `bold ${Math.round(10.5 * scale)}px Cairo, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(activeP.name.slice(0, 4), tokenPos.x, drawY);
        ctx.restore();
      }

      // Update & draw shards
      const aliveShards: ShardParticle[] = [];
      for (const s of glassShardsRef.current) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 420 * dt;
        s.rot += s.vRot * dt;
        s.alpha -= dt * 1.1;
        if (s.alpha > 0.02) {
          aliveShards.push(s);
          ctx.save();
          ctx.globalAlpha = s.alpha;
          ctx.translate(s.x, s.y);
          ctx.rotate(s.rot);
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.moveTo(0, -s.size);
          ctx.lineTo(s.size * 0.7, s.size * 0.5);
          ctx.lineTo(-s.size * 0.6, s.size * 0.7);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
      glassShardsRef.current = aliveShards;
      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [
    arcadePlayers,
    glassBusy,
    glassFallPct,
    glassFallenIds,
    glassQueue,
    glassRowIdx,
    glassRows,
    glassVisualX,
    phase,
    subMode,
  ]);

  // =========================================================================
  // SIMULTANEOUS GRID MOVEMENT FOR MEMORY PATH & MAZE OF LUCK
  // =========================================================================
  const handleGridStep = useCallback(
    (playerId: string, dr: number, dc: number) => {
      if (phase !== 'PLAYING' || roundEndedRef.current) return;
      const now = performance.now();

      if (subMode === 'memory_path') {
        if (now < memRevealUntilRef.current) return;
        const list = memPlayersRef.current;
        const pState = list.find((m) => m.playerId === playerId);
        if (!pState || pState.reachedGoal || now < pState.stunUntil) return;

        const nr = Math.max(0, Math.min(MEM_ROWS - 1, pState.row + dr));
        const nc = Math.max(0, Math.min(MEM_COLS - 1, pState.col + dc));
        if (nr === pState.row && nc === pState.col) return;

        if (memSafePathRef.current.has(`${nr},${nc}`) || nr === MEM_ROWS - 1) {
          pState.row = nr;
          pState.col = nc;
          GameFX.play('countdownTick');
          triggerHaptic(12);
          if (nr === 0 && memSafePathRef.current.has(`${nr},${nc}`)) {
            pState.reachedGoal = true;
            const winner = arcadePlayers.find((ap) => ap.id === playerId);
            finishRound([playerId], `🧠 ${winner?.name ?? 'البطل'} افتكر الطريق ووصل الأول!`, 3);
          }
        } else {
          // Wrong tile shock!
          pState.flashWrongUntil = now + 550;
          pState.stunUntil = now + 650;
          pState.row = MEM_ROWS - 1;
          GameFX.play('failBuzz');
          GameFX.shake(arenaContainerRef.current, 240);
          triggerHaptic(45);
        }
      } else if (subMode === 'maze_luck') {
        const list = mazePlayersRef.current;
        const pState = list.find((m) => m.playerId === playerId);
        if (!pState || now < pState.stunUntil) return;
        const { grid, goal } = mazeDataRef.current;
        const cell = grid[pState.row]?.[pState.col];
        if (!cell) return;

        if (dr === -1 && cell.top) {
          GameFX.play('countdownTick');
          return;
        }
        if (dr === 1 && cell.bottom) {
          GameFX.play('countdownTick');
          return;
        }
        if (dc === 1 && cell.right) {
          GameFX.play('countdownTick');
          return;
        }
        if (dc === -1 && cell.left) {
          GameFX.play('countdownTick');
          return;
        }

        const nr = Math.max(0, Math.min(MAZE_ROWS - 1, pState.row + dr));
        const nc = Math.max(0, Math.min(MAZE_COLS - 1, pState.col + dc));
        pState.row = nr;
        pState.col = nc;
        GameFX.play('countdownTick');

        if (nr === goal.row && nc === goal.col) {
          const winner = arcadePlayers.find((ap) => ap.id === playerId);
          finishRound([playerId], `🌀 ${winner?.name ?? 'البطل'} لقى التاج في متاهة الحظ!`, 3);
          return;
        }

        const landed = grid[nr][nc];
        if (landed.trap && !landed.used) {
          landed.used = true;
          if (landed.trap === 'stun') {
            pState.stunUntil = now + 1800;
            pState.lastBanner = '⚡ فخ صدمة!';
            pState.lastBannerUntil = now + 1600;
            GameFX.play('failBuzz');
            triggerHaptic(50);
          } else if (landed.trap === 'teleport') {
            pState.row = Math.min(MAZE_ROWS - 1, Math.max(3, Math.floor(Math.random() * MAZE_ROWS)));
            pState.col = Math.floor(Math.random() * MAZE_COLS);
            pState.lastBanner = '🌀 بوابة سحرية!';
            pState.lastBannerUntil = now + 1600;
            soundManager.play('whoosh');
            triggerHaptic(25);
          } else if (landed.trap === 'torch') {
            pState.torchBoostUntil = now + 4500;
            pState.lastBanner = '🔦 كشاف عملاق!';
            pState.lastBannerUntil = now + 1600;
            GameFX.play('successChime');
            triggerHaptic(20);
          }
          const who = arcadePlayers.find((ap) => ap.id === playerId)?.name ?? '';
          setMazeInfoBanner(`${who}: ${pState.lastBanner}`);
        }
      }
    },
    [arcadePlayers, finishRound, phase, subMode]
  );

  // Render Memory Path Loop
  useEffect(() => {
    if (phase !== 'PLAYING' || subMode !== 'memory_path') return;
    let rafId = 0;

    const draw = (now: number) => {
      const canvas = memCanvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
        canvas.width = Math.floor(cw * dpr);
        canvas.height = Math.floor(ch * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const revealing = now < memRevealUntilRef.current;
      const nextLabel = revealing
        ? `احفظ الطريق: ${formatNumber(Math.max(1, Math.ceil((memRevealUntilRef.current - now) / 1000)))}ث 👀`
        : 'انطلق! دوس ع البلاطات الصح 🏃‍♂️';
      if (nextLabel !== lastMemLabelRef.current) {
        lastMemLabelRef.current = nextLabel;
        setMemCountdownLabel(nextLabel);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const memBg = ctx.createLinearGradient(0, 0, 0, ch);
      memBg.addColorStop(0, '#0B1222');
      memBg.addColorStop(1, '#111C33');
      ctx.fillStyle = memBg;
      ctx.fillRect(0, 0, cw, ch);

      const pad = 10;
      const cellW = (cw - pad * 2) / MEM_COLS;
      const cellH = (ch - pad * 2) / MEM_ROWS;

      for (let r = 0; r < MEM_ROWS; r++) {
        for (let c = 0; c < MEM_COLS; c++) {
          const x = pad + c * cellW + 2;
          const y = pad + r * cellH + 2;
          const w = cellW - 4;
          const h = cellH - 4;
          const key = `${r},${c}`;
          const isSafe = memSafePathRef.current.has(key);
          const isStart = r === MEM_ROWS - 1;
          const isGoal = r === 0 && isSafe;

          ctx.save();
          if (isGoal) {
            ctx.shadowColor = '#F59E0B';
            ctx.shadowBlur = 10;
            ctx.fillStyle = '#F59E0B';
            ctx.strokeStyle = '#FEF08A';
          } else if (revealing && isSafe) {
            ctx.shadowColor = '#10B981';
            ctx.shadowBlur = 8;
            ctx.fillStyle = '#10B981';
            ctx.strokeStyle = '#A7F3D0';
          } else if (isStart) {
            ctx.fillStyle = '#1E293B';
            ctx.strokeStyle = '#64748B';
          } else {
            ctx.fillStyle = '#1E293B';
            ctx.strokeStyle = '#334155';
          }
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 7);
          ctx.fill();
          ctx.stroke();

          // Subtle top bevel shine on tiles
          ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
          ctx.fillRect(x + 4, y + 2, Math.max(4, w - 8), 3);
          ctx.restore();

          if (isGoal) {
            ctx.font = `${Math.round(Math.min(cellW, cellH) * 0.5)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('👑', x + w / 2, y + h / 2 + 1);
          }
        }
      }

      // Draw players
      memPlayersRef.current.forEach((mp, idx) => {
        const ap = arcadePlayers.find((p) => p.id === mp.playerId);
        if (!ap) return;
        const theme = ARCADE_COLORS[ap.colorId];
        const offsetX = ((idx % 3) - 1) * 5;
        const offsetY = (Math.floor(idx / 3) - 0.5) * 4;
        const cx = pad + (mp.col + 0.5) * cellW + offsetX;
        const cy = pad + (mp.row + 0.5) * cellH + offsetY;
        const stunned = now < mp.stunUntil;

        ctx.save();
        if (now < mp.flashWrongUntil) {
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.arc(cx, cy, 18, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = stunned ? '#64748B' : theme.hex;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(cellW, cellH) * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.textOnColor;
        ctx.font = 'bold 9px Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(stunned ? '⚡' : ap.name.slice(0, 2), cx, cy);
        ctx.restore();
      });

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [arcadePlayers, phase, subMode]);

  // Render Maze of Luck Loop (with Radial Fog-of-War!)
  useEffect(() => {
    if (phase !== 'PLAYING' || subMode !== 'maze_luck') return;
    let rafId = 0;

    const draw = (now: number) => {
      const canvas = mazeCanvasRef.current;
      const { grid, goal } = mazeDataRef.current;
      if (!canvas || grid.length === 0) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
        canvas.width = Math.floor(cw * dpr);
        canvas.height = Math.floor(ch * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#090F1E';
      ctx.fillRect(0, 0, cw, ch);

      const pad = 10;
      const cellW = (cw - pad * 2) / MAZE_COLS;
      const cellH = (ch - pad * 2) / MAZE_ROWS;

      // Subtle floor tile dots
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      for (let r = 0; r < MAZE_ROWS; r++) {
        for (let c = 0; c < MAZE_COLS; c++) {
          ctx.beginPath();
          ctx.arc(pad + (c + 0.5) * cellW, pad + (r + 0.5) * cellH, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw glowing cyan maze walls & traps
      ctx.save();
      ctx.strokeStyle = '#38BDF8';
      ctx.shadowColor = 'rgba(56, 189, 248, 0.45)';
      ctx.shadowBlur = 6;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let r = 0; r < MAZE_ROWS; r++) {
        for (let c = 0; c < MAZE_COLS; c++) {
          const cell = grid[r][c];
          const x = pad + c * cellW;
          const y = pad + r * cellH;
          if (cell.top) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + cellW, y);
            ctx.stroke();
          }
          if (cell.right) {
            ctx.beginPath();
            ctx.moveTo(x + cellW, y);
            ctx.lineTo(x + cellW, y + cellH);
            ctx.stroke();
          }
          if (cell.bottom) {
            ctx.beginPath();
            ctx.moveTo(x, y + cellH);
            ctx.lineTo(x + cellW, y + cellH);
            ctx.stroke();
          }
          if (cell.left) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + cellH);
            ctx.stroke();
          }
          if (cell.trap && !cell.used) {
            ctx.shadowBlur = 0;
            ctx.font = `${Math.round(Math.min(cellW, cellH) * 0.48)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(
              cell.trap === 'stun' ? '⚡' : cell.trap === 'teleport' ? '🌀' : '🔦',
              x + cellW / 2,
              y + cellH / 2
            );
            ctx.shadowBlur = 6;
          }
        }
      }
      ctx.restore();

      // Goal crown
      const gx = pad + (goal.col + 0.5) * cellW;
      const gy = pad + (goal.row + 0.5) * cellH;
      ctx.save();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.beginPath();
      ctx.arc(gx, gy, Math.min(cellW, cellH) * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `${Math.round(Math.min(cellW, cellH) * 0.6)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👑', gx, gy);
      ctx.restore();

      // Fog of War overlay (punches torch holes around every player & faint glow at goal)
      if (!fogCanvasRef.current) {
        fogCanvasRef.current = document.createElement('canvas');
      }
      const fogCanvas = fogCanvasRef.current;
      if (fogCanvas.width !== cw || fogCanvas.height !== ch) {
        fogCanvas.width = cw;
        fogCanvas.height = ch;
      }
      const fctx = fogCanvas.getContext('2d');
      if (fctx) {
        fctx.globalCompositeOperation = 'source-over';
        fctx.clearRect(0, 0, cw, ch);
        fctx.fillStyle = 'rgba(3, 6, 14, 0.92)';
        fctx.fillRect(0, 0, cw, ch);
        fctx.globalCompositeOperation = 'destination-out';

        // Subtle crown beacon
        const gGrad = fctx.createRadialGradient(gx, gy, 4, gx, gy, Math.min(cellW, cellH) * 1.4);
        gGrad.addColorStop(0, 'rgba(0,0,0,0.85)');
        gGrad.addColorStop(1, 'rgba(0,0,0,0)');
        fctx.fillStyle = gGrad;
        fctx.beginPath();
        fctx.arc(gx, gy, Math.min(cellW, cellH) * 1.4, 0, Math.PI * 2);
        fctx.fill();

        mazePlayersRef.current.forEach((mp) => {
          const px = pad + (mp.col + 0.5) * cellW;
          const py = pad + (mp.row + 0.5) * cellH;
          const rad =
            now < mp.torchBoostUntil
              ? Math.min(cellW, cellH) * 3.4
              : Math.min(cellW, cellH) * 2.1;
          const pGrad = fctx.createRadialGradient(px, py, rad * 0.2, px, py, rad);
          pGrad.addColorStop(0, 'rgba(0,0,0,1)');
          pGrad.addColorStop(1, 'rgba(0,0,0,0)');
          fctx.fillStyle = pGrad;
          fctx.beginPath();
          fctx.arc(px, py, rad, 0, Math.PI * 2);
          fctx.fill();
        });
        ctx.drawImage(fogCanvas, 0, 0);
      }

      // Draw players on top
      mazePlayersRef.current.forEach((mp, idx) => {
        const ap = arcadePlayers.find((p) => p.id === mp.playerId);
        if (!ap) return;
        const theme = ARCADE_COLORS[ap.colorId];
        const px = pad + (mp.col + 0.5) * cellW + ((idx % 2) - 0.5) * 4;
        const py = pad + (mp.row + 0.5) * cellH;
        const stunned = now < mp.stunUntil;

        ctx.fillStyle = stunned ? '#64748B' : theme.hex;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, Math.min(cellW, cellH) * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.textOnColor;
        ctx.font = 'bold 9px Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(stunned ? '⚡' : ap.name.slice(0, 2), px, py);
      });

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [arcadePlayers, phase, subMode]);

  // =========================================================================
  // RENDER PHASES
  // =========================================================================
  if (phase === 'SETUP') {
    return (
      <ArcadePreGameSetup
        title="إنت ورزقك 🎲"
        subtitle="3 ألعاب حظ وتركيز وذكاء.. جسر الأزاز، طريق الذاكرة، ومتاهة الحظ!"
        players={arcadePlayers}
        accentBgClass="bg-gradient-to-br from-[#0EA5E9] via-[#6366F1] to-[#F59E0B]"
        icon={<Compass className="w-14 h-14 text-white" />}
        roundOptions={[3, 5, 7]}
        defaultRounds={3}
        onEditPlayers={onEditPlayers}
        customConfigSlot={
          <div className="pt-3 border-t border-[#F1E8DA] dark:border-[#334155] flex flex-col gap-3">
            <div>
              <div className="text-xs sm:text-sm font-extrabold text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-2 mb-2">
                <Sparkles className="w-4 h-4 text-[#F59E0B]" />
                <span>اختار التحدي:</span>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {LUCK_MODES.map((m) => {
                  const active = subMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        soundManager.play('click');
                        setSubMode(m.id);
                      }}
                      className={`w-full rounded-2xl p-2.5 border-2 text-right flex items-center gap-2.5 transition-all ${
                        active
                          ? 'border-[#0EA5E9] bg-[#F0F9FF] dark:bg-sky-950/50 shadow-sm'
                          : 'border-[#E7DEC8] dark:border-[#334155] bg-[#FFF9F0] dark:bg-[#0F172A]'
                      }`}
                    >
                      <span
                        className={`w-10 h-10 rounded-xl ${m.badgeColor} text-white text-xl flex items-center justify-center shrink-0`}
                      >
                        {m.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-black text-[#1E293B] dark:text-[#F8FAFC]">
                          {m.title}
                        </div>
                        <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] leading-snug">
                          {m.desc}
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 text-[#0EA5E9] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {players.length > 6 && (
              <div className="pt-2 border-t border-[#F1E8DA] dark:border-[#334155]">
                <div className="text-xs font-extrabold text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-1.5 mb-2">
                  <Users className="w-4 h-4 text-[#8B5CF6]" />
                  <span>اختر من 2 إلى 6 لاعبين للجولة ({formatNumber(selectedIds.length)}/6):</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {players.map((p) => {
                    const picked = selectedIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          soundManager.play('click');
                          setSelectedIds((prev) => {
                            if (prev.includes(p.id)) {
                              return prev.length > 2 ? prev.filter((id) => id !== p.id) : prev;
                            }
                            if (prev.length >= 6) return prev;
                            return [...prev, p.id];
                          });
                        }}
                        className={`px-2.5 py-1 rounded-xl text-xs font-black border transition-all ${
                          picked
                            ? 'bg-[#8B5CF6] text-white border-[#C4B5FD]'
                            : 'bg-white dark:bg-[#0F172A] text-[#64748B] border-[#E7DEC8] dark:border-[#334155]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        }
        onStartSeries={(rounds) => {
          setTotalRounds(rounds);
          setCurrentRound(1);
          const initScores: Record<string, number> = {};
          arcadePlayers.forEach((p) => {
            initScores[p.id] = 0;
          });
          seriesScoresRef.current = initScores;
          setSeriesScores(initScores);
          setPhase('PLAYING');
        }}
        onBack={onExitToArcadeHub}
      />
    );
  }

  if (phase === 'WINNER_SPOTLIGHT') {
    const sorted = [...arcadePlayers].sort(
      (a, b) => (seriesScores[b.id] ?? 0) - (seriesScores[a.id] ?? 0)
    );
    const top = sorted[0] ? seriesScores[sorted[0].id] ?? 0 : 0;
    const winners = sorted.filter((p) => (seriesScores[p.id] ?? 0) === top && top > 0);
    return (
      <ArcadeWinnerSpotlight
        winners={winners}
        seriesScores={seriesScores}
        headline={finalHeadline}
        onContinueToLeaderboard={() => setPhase('LEADERBOARD')}
      />
    );
  }

  if (phase === 'LEADERBOARD') {
    return (
      <div className="min-h-[100dvh] w-full flex flex-col">
        <header className="w-full max-w-xl mx-auto px-4 pt-3 pb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              soundManager.play('click');
              onExitToArcadeHub();
            }}
            className="min-h-[42px] px-3 rounded-2xl qada-glass-pill flex items-center gap-1.5 text-sm font-black text-[#1E293B] dark:text-[#F8FAFC]"
          >
            <ArrowRight className="w-4 h-4" />
            <span>ألعاب 2D</span>
          </button>
          {goHome && <HomeLogoBadge onClick={goHome} />}
        </header>
        <main className="flex-1 flex flex-col justify-center">
          <LeaderboardScreen
            players={partyPlayers}
            deltas={finalDeltas}
            summaryHeadline={finalHeadline}
            isTournamentMode={Boolean(onTournamentFinish)}
            onNewRound={() => setPhase('SETUP')}
            onFinishGame={() =>
              onTournamentFinish ? onTournamentFinish(finalDeltas) : onExitToArcadeHub()
            }
          />
        </main>
      </div>
    );
  }

  const activeGlassPlayer = arcadePlayers.find((p) => p.id === glassQueue[0]);
  const modeTitle = LUCK_MODES.find((m) => m.id === subMode)?.title ?? 'إنت ورزقك';

  return (
    <div
      ref={arenaContainerRef}
      dir="rtl"
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 w-screen h-[100dvh] z-20 flex flex-col bg-[#090F1E] text-white overflow-hidden select-none"
      style={{ touchAction: 'none', userSelect: 'none' }}
    >
      <ArcadeFloatingHud
        stageLabel={`${modeTitle} · ج ${formatNumber(currentRound)}/${formatNumber(totalRounds)}`}
        muted={muted}
        onRequestExit={() => setShowExitConfirm(true)}
      />

      {/* GLASS BRIDGE UI */}
      {subMode === 'glass_bridge' && (
        <div className="flex-1 min-h-0 flex flex-col pt-12 pb-3 px-3 max-w-md mx-auto w-full gap-2 overflow-hidden">
          <div className="shrink-0 rounded-2xl bg-slate-900/90 border border-white/15 px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {activeGlassPlayer && (
                <span
                  style={{ backgroundColor: ARCADE_COLORS[activeGlassPlayer.colorId].hex }}
                  className="w-3.5 h-3.5 rounded-full border border-white shrink-0"
                />
              )}
              <span className="text-xs sm:text-sm font-black truncate">{glassBanner}</span>
            </div>
            <span className="text-xs font-black text-sky-300 tabular-nums shrink-0">
              صف {formatNumber(Math.max(0, glassRowIdx + 1))}/{formatNumber(GLASS_ROW_COUNT)}
            </span>
          </div>

          <div className="relative flex-1 min-h-0 rounded-3xl overflow-hidden border-2 border-white/15 shadow-2xl">
            <canvas
              ref={glassCanvasRef}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                if (glassBusy) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const localX = e.clientX - rect.left;
                handleGlassStep(localX < rect.width / 2 ? 'left' : 'right');
              }}
              style={{ touchAction: 'none', userSelect: 'none' }}
              className="w-full h-full block cursor-pointer"
            />
          </div>

          <div className="shrink-0 grid grid-cols-2 gap-3 pt-0.5">
            <button
              type="button"
              disabled={glassBusy}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                handleGlassStep('right');
              }}
              style={{ touchAction: 'none', userSelect: 'none' }}
              className="min-h-[60px] rounded-2xl bg-gradient-to-b from-[#0EA5E9] to-[#0284C7] border-b-[5px] border-[#0369A1] text-white text-lg font-black flex items-center justify-center gap-2 active:translate-y-1 transition-transform disabled:opacity-50"
            >
              <ArrowRight className="w-6 h-6" />
              <span>يمين</span>
            </button>
            <button
              type="button"
              disabled={glassBusy}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                handleGlassStep('left');
              }}
              style={{ touchAction: 'none', userSelect: 'none' }}
              className="min-h-[60px] rounded-2xl bg-gradient-to-b from-[#8B5CF6] to-[#6D28D9] border-b-[5px] border-[#5B21B6] text-white text-lg font-black flex items-center justify-center gap-2 active:translate-y-1 transition-transform disabled:opacity-50"
            >
              <span>شمال</span>
              <ArrowLeft className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}

      {/* SIMULTANEOUS MEMORY PATH OR MAZE OF LUCK UI */}
      {(subMode === 'memory_path' || subMode === 'maze_luck') && (
        <div className="flex-1 min-h-0 flex flex-col pt-11 pb-2 px-2 max-w-lg mx-auto w-full gap-1.5 overflow-hidden">
          {/* Top D-Pads (up to 3 players) */}
          <div className="shrink-0 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {arcadePlayers
              .filter((_, i) => i % 2 === 1)
              .map((p) => (
                <MiniDPad
                  key={p.id}
                  player={p}
                  inverted={arcadePlayers.length === 2}
                  onStep={(dr, dc) => handleGridStep(p.id, dr, dc)}
                />
              ))}
          </div>

          <div className="shrink-0 text-center text-xs font-black text-amber-300 truncate px-2">
            {subMode === 'memory_path' ? (
              <span className="inline-flex items-center gap-1">
                <Footprints className="w-3.5 h-3.5" />
                {memCountdownLabel}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Crown className="w-3.5 h-3.5 text-amber-400" />
                {mazeInfoBanner}
              </span>
            )}
          </div>

          <div className="relative flex-1 min-h-0 rounded-2xl overflow-hidden border-2 border-white/15">
            {subMode === 'memory_path' ? (
              <canvas
                ref={memCanvasRef}
                style={{ touchAction: 'none', userSelect: 'none' }}
                className="w-full h-full block"
              />
            ) : (
              <canvas
                ref={mazeCanvasRef}
                style={{ touchAction: 'none', userSelect: 'none' }}
                className="w-full h-full block"
              />
            )}
          </div>

          {/* Bottom D-Pads (up to 3 players) */}
          <div className="shrink-0 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {arcadePlayers
              .filter((_, i) => i % 2 === 0)
              .map((p) => (
                <MiniDPad
                  key={p.id}
                  player={p}
                  onStep={(dr, dc) => handleGridStep(p.id, dr, dc)}
                />
              ))}
          </div>
        </div>
      )}

      {phase === 'INTER_ROUND' && (
        <ArcadeSeriesOverlay
          players={arcadePlayers}
          seriesScores={seriesScores}
          roundDeltas={lastRoundDeltas}
          roundNum={currentRound}
          totalRounds={totalRounds}
          headline={lastRoundHeadline}
          durationMs={2900}
        />
      )}

      <ConfirmModal
        open={showExitConfirm}
        title="متأكد إنك عايز تخرج؟"
        message="التحدي شغال دلوقتي! لو خرجت هتخسر نقاط الجولة الحالية."
        confirmLabel="نعم، اخرج"
        cancelLabel="كمّل لعب"
        onConfirm={() => {
          clearTimers();
          setShowExitConfirm(false);
          onExitToArcadeHub();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
};

interface MiniDPadProps {
  player: ArcadePlayer;
  inverted?: boolean;
  onStep: (dr: number, dc: number) => void;
}

const MiniDPad: React.FC<MiniDPadProps> = ({ player, inverted = false, onStep }) => {
  const theme = ARCADE_COLORS[player.colorId];

  const trigger = (e: React.PointerEvent, dr: number, dc: number) => {
    e.preventDefault();
    e.stopPropagation();
    const m = inverted ? -1 : 1;
    onStep(dr * m, dc * m);
  };

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      style={{
        borderColor: theme.hex,
        transform: inverted ? 'rotate(180deg)' : undefined,
        touchAction: 'none',
        userSelect: 'none',
      }}
      className="rounded-2xl bg-slate-900/90 border-2 px-2 py-1 flex items-center justify-between gap-1.5"
    >
      <div className="flex items-center gap-1 min-w-0">
        <span
          style={{ backgroundColor: theme.hex }}
          className="w-2.5 h-2.5 rounded-full border border-white shrink-0"
        />
        <span className="text-[11px] font-black truncate max-w-[60px]">{player.name}</span>
      </div>
      <div className="grid grid-cols-3 gap-1 shrink-0" dir="ltr">
        <div />
        <button
          type="button"
          aria-label="فوق"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => trigger(e, -1, 0)}
          style={{ touchAction: 'none' }}
          className="w-9 h-8 rounded-lg bg-white/15 active:bg-white/40 flex items-center justify-center"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <div />
        <button
          type="button"
          aria-label="شمال"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => trigger(e, 0, -1)}
          style={{ touchAction: 'none' }}
          className="w-9 h-8 rounded-lg bg-white/15 active:bg-white/40 flex items-center justify-center"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="تحت"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => trigger(e, 1, 0)}
          style={{ touchAction: 'none' }}
          className="w-9 h-8 rounded-lg bg-white/15 active:bg-white/40 flex items-center justify-center"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="يمين"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => trigger(e, 0, 1)}
          style={{ touchAction: 'none' }}
          className="w-9 h-8 rounded-lg bg-white/15 active:bg-white/40 flex items-center justify-center"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
