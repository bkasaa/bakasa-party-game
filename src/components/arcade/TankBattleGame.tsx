import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Shield, Sparkles } from 'lucide-react';
import { useArcadeTouchLock } from '../../hooks/useArcadeTouchLock';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import {
  ARCADE_COLORS,
  ArcadeDelta,
  ArcadePlayer,
  CornerSlot,
  resolveCornerPlacements,
} from '../../types/arcade';
import { formatNumber } from '../../utils/formatNumber';
import { GameFX } from '../../utils/gameFX';
import { recordArcadeWin } from '../../utils/sessionStats';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { ConfirmModal } from '../ConfirmModal';
import { ArcadeFloatingHud } from './ArcadeFloatingHud';
import { ArcadeLeaderboardScreen } from './ArcadeLeaderboardScreen';
import { ArcadePreGameSetup } from './ArcadePreGameSetup';
import { ArcadeSeriesOverlay } from './ArcadeSeriesOverlay';
import { ArcadeWinnerSpotlight } from './ArcadeWinnerSpotlight';

interface TankBattleGameProps {
  players: ArcadePlayer[];
  onApplyDeltas: (deltas: ArcadeDelta[]) => void;
  onExitToArcadeHub: () => void;
  onTournamentFinish?: (deltas: ArcadeDelta[]) => void;
  onUpdatePlayerName?: (id: string, name: string) => void;
  onAssignSeat?: (playerId: string, slot: CornerSlot) => void;
  onEditPlayers?: () => void;
}

type MatchPhase =
  | 'SETUP'
  | 'COUNTDOWN'
  | 'PLAYING'
  | 'INTER_ROUND'
  | 'WINNER_SPOTLIGHT'
  | 'LEADERBOARD';

type HpMode = '3hp' | '1hit';
type PowerUpKind = 'shield' | 'triple' | 'rapid';

const ARENA_W = 800;
const ARENA_H = 520;
const TANK_RADIUS = 19;
const BULLET_RADIUS = 5.5;
const BULLET_SPEED = 365;

interface RectObstacle {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface WoodCrate {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
}

interface TankPowerUp {
  id: number;
  x: number;
  y: number;
  kind: PowerUpKind;
  bornAt: number;
}

interface TankEntity {
  playerId: string;
  playerIdx: number;
  x: number;
  y: number;
  angle: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  fireCooldownUntil: number;
  fireCooldownTotal: number;
  shieldUntil: number;
  tripleUntil: number;
  rapidUntil: number;
  muzzleFlashUntil: number;
  hitFlashUntil: number;
  recoilUntil: number;
  lastTreadAt: number;
}

interface Bullet {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bouncesLeft: number;
  color: string;
  bornAt: number;
}

interface TreadMark {
  x: number;
  y: number;
  angle: number;
  alpha: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
}

const STEEL_WALL_TEMPLATES: RectObstacle[][] = [
  // Symmetric Tactical Cross
  [
    { x: 220, y: 120, w: 32, h: 110 },
    { x: 548, y: 120, w: 32, h: 110 },
    { x: 220, y: 290, w: 32, h: 110 },
    { x: 548, y: 290, w: 32, h: 110 },
    { x: 355, y: 236, w: 90, h: 48 },
  ],
  // Bunker Twin Lanes
  [
    { x: 185, y: 220, w: 95, h: 32 },
    { x: 520, y: 268, w: 95, h: 32 },
    { x: 384, y: 95, w: 32, h: 105 },
    { x: 384, y: 320, w: 32, h: 105 },
  ],
  // Ricochet Fortress
  [
    { x: 245, y: 155, w: 105, h: 28 },
    { x: 450, y: 337, w: 105, h: 28 },
    { x: 245, y: 337, w: 105, h: 28 },
    { x: 450, y: 155, w: 105, h: 28 },
  ],
];

function circleRectResolve(
  cx: number,
  cy: number,
  r: number,
  rect: RectObstacle
): { hit: boolean; x: number; y: number; nx: number; ny: number } {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= r * r) {
    return { hit: false, x: cx, y: cy, nx: 0, ny: 0 };
  }
  const dist = Math.sqrt(distSq);
  if (dist > 0.001) {
    const nx = dx / dist;
    const ny = dy / dist;
    return {
      hit: true,
      x: closestX + nx * r,
      y: closestY + ny * r,
      nx,
      ny,
    };
  }
  // Inside rect center push out nearest face
  const leftPen = cx - rect.x;
  const rightPen = rect.x + rect.w - cx;
  const topPen = cy - rect.y;
  const botPen = rect.y + rect.h - cy;
  const minPen = Math.min(leftPen, rightPen, topPen, botPen);
  if (minPen === leftPen) return { hit: true, x: rect.x - r, y: cy, nx: -1, ny: 0 };
  if (minPen === rightPen) return { hit: true, x: rect.x + rect.w + r, y: cy, nx: 1, ny: 0 };
  if (minPen === topPen) return { hit: true, x: cx, y: rect.y - r, nx: 0, ny: -1 };
  return { hit: true, x: cx, y: rect.y + rect.h + r, nx: 0, ny: 1 };
}

export const TankBattleGame: React.FC<TankBattleGameProps> = ({
  players,
  onApplyDeltas,
  onExitToArcadeHub,
  onTournamentFinish,
  onUpdatePlayerName,
  onAssignSeat,
  onEditPlayers,
}) => {
  const arenaWrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [hpMode, setHpMode] = useState<HpMode>('3hp');
  const [phase, setPhase] = useState<MatchPhase>('SETUP');
  const [totalRounds, setTotalRounds] = useState<number>(3);
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [seriesScores, setSeriesScores] = useState<Record<string, number>>({});
  const [lastRoundDeltas, setLastRoundDeltas] = useState<ArcadeDelta[]>([]);
  const [lastRoundHeadline, setLastRoundHeadline] = useState<string>('');
  const [finalDeltas, setFinalDeltas] = useState<ArcadeDelta[]>([]);
  const [finalHeadline, setFinalHeadline] = useState<string>('');
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(() => GameFX.isMuted());

  useEffect(() => GameFX.subscribe(setMuted), []);

  const isPlaying = phase === 'COUNTDOWN' || phase === 'PLAYING' || phase === 'INTER_ROUND';
  useArcadeTouchLock(phase === 'PLAYING', arenaWrapperRef);
  useNavigationGuard(isPlaying, () => setShowExitConfirm(true));

  // Input vectors keyed by playerId
  const joyVecRef = useRef<
    Record<string, { dx: number; dy: number; active: boolean; pull: number }>
  >({});
  const fireQueueRef = useRef<Record<string, boolean>>({});

  // Game world refs
  const tanksRef = useRef<TankEntity[]>([]);
  const wallsRef = useRef<RectObstacle[]>([]);
  const cratesRef = useRef<WoodCrate[]>([]);
  const powerUpsRef = useRef<TankPowerUp[]>([]);
  const bulletsRef = useRef<Bullet[]>([]);
  const treadsRef = useRef<TreadMark[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const shockwavesRef = useRef<Shockwave[]>([]);
  const popupsRef = useRef<Array<{ x: number; y: number; text: string; color: string; life: number }>>([]);
  const hitStopUntilRef = useRef<number>(0);
  const impactFlashUntilRef = useRef<number>(0);
  const impactFlashColorRef = useRef<string>('#FFFFFF');
  const nextEntityIdRef = useRef<number>(1);
  const roundEndedRef = useRef<boolean>(false);
  const finishScheduledRef = useRef<boolean>(false);
  const finishDelayTimerRef = useRef<number | null>(null);
  const seriesScoresRef = useRef<Record<string, number>>({});
  seriesScoresRef.current = seriesScores;
  const timerRef = useRef<number | null>(null);

  const placements = resolveCornerPlacements(players);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (finishDelayTimerRef.current !== null) {
      window.clearTimeout(finishDelayTimerRef.current);
      finishDelayTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const spawnRoundWorld = useCallback(
    (roundIdx: number) => {
      roundEndedRef.current = false;
      finishScheduledRef.current = false;
      if (finishDelayTimerRef.current !== null) {
        window.clearTimeout(finishDelayTimerRef.current);
        finishDelayTimerRef.current = null;
      }
      joyVecRef.current = {};
      fireQueueRef.current = {};
      bulletsRef.current = [];
      treadsRef.current = [];
      particlesRef.current = [];
      shockwavesRef.current = [];
      popupsRef.current = [];
      powerUpsRef.current = [];
      hitStopUntilRef.current = 0;
      impactFlashUntilRef.current = 0;

      const template = STEEL_WALL_TEMPLATES[(roundIdx - 1) % STEEL_WALL_TEMPLATES.length];
      wallsRef.current = template.map((w) => ({ ...w }));

      // Wooden crates placed safely away from spawns
      const crateCoords = [
        { x: 382, y: 50 },
        { x: 382, y: 434 },
        { x: 140, y: 242 },
        { x: 624, y: 242 },
        { x: 300, y: 175 },
        { x: 464, y: 310 },
      ];
      cratesRef.current = crateCoords.map((c, idx) => ({
        id: idx + 1,
        x: c.x,
        y: c.y,
        w: 36,
        h: 36,
        hp: 2,
      }));

      const spawnBySlot: Record<CornerSlot, { x: number; y: number; angle: number }> = {
        'bottom-right': { x: ARENA_W - 68, y: ARENA_H - 64, angle: Math.PI },
        'top-left': { x: 68, y: 64, angle: 0 },
        'bottom-left': { x: 68, y: ARENA_H - 64, angle: 0 },
        'top-right': { x: ARENA_W - 68, y: 64, angle: Math.PI },
      };
      const slotPlacements = resolveCornerPlacements(players);
      const maxHp = hpMode === '1hit' ? 1 : 3;

      tanksRef.current = players.map((p, idx) => {
        const slot = slotPlacements[idx]?.slot ?? 'bottom-right';
        const sp = spawnBySlot[slot];
        return {
          playerId: p.id,
          playerIdx: idx,
          x: sp.x,
          y: sp.y,
          angle: sp.angle,
          hp: maxHp,
          maxHp,
          alive: true,
          fireCooldownUntil: 0,
          fireCooldownTotal: 800,
          shieldUntil: 0,
          tripleUntil: 0,
          rapidUntil: 0,
          muzzleFlashUntil: 0,
          hitFlashUntil: 0,
          recoilUntil: 0,
          lastTreadAt: 0,
        };
      });
    },
    [hpMode, players]
  );

  // Countdown -> Playing
  useEffect(() => {
    if (phase !== 'COUNTDOWN') return;
    spawnRoundWorld(currentRound);
    setCountdownNum(3);
    GameFX.play('countdownTick');

    const t1 = window.setTimeout(() => {
      setCountdownNum(2);
      GameFX.play('countdownTick');
    }, 650);
    const t2 = window.setTimeout(() => {
      setCountdownNum(1);
      GameFX.play('countdownUrgent');
    }, 1300);
    const t3 = window.setTimeout(() => {
      GameFX.play('successChime');
      setPhase('PLAYING');
    }, 1950);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [phase, currentRound, spawnRoundWorld]);

  const finishRound = useCallback(
    (winnerId: string | null) => {
      if (roundEndedRef.current) return;
      roundEndedRef.current = true;

      const deltas: ArcadeDelta[] = players.map((p) => ({
        playerId: p.id,
        delta: winnerId && p.id === winnerId ? 3 : 0,
      }));
      const nextScores = { ...seriesScoresRef.current };
      deltas.forEach((d) => {
        nextScores[d.playerId] = (nextScores[d.playerId] ?? 0) + d.delta;
      });
      seriesScoresRef.current = nextScores;
      setSeriesScores(nextScores);
      setLastRoundDeltas(deltas);

      const winner = players.find((p) => p.id === winnerId);
      const rHeadline = winner ? `🔥 ${winner.name} دمّر كل الدبابات!` : '💥 تعادل بالضربة المزدوجة!';
      setLastRoundHeadline(rHeadline);

      if (currentRound >= totalRounds) {
        const sorted = [...players].sort(
          (a, b) => (nextScores[b.id] ?? 0) - (nextScores[a.id] ?? 0)
        );
        const top = sorted[0] ? nextScores[sorted[0].id] ?? 0 : 0;
        const champs = sorted.filter((p) => (nextScores[p.id] ?? 0) === top && top > 0);
        champs.forEach((c) => recordArcadeWin(c.id));
        onApplyDeltas(
          players.map((p) => ({
            playerId: p.id,
            delta: nextScores[p.id] ?? 0,
          }))
        );
        setFinalDeltas(
          players.map((p) => ({
            playerId: p.id,
            delta: nextScores[p.id] ?? 0,
          }))
        );
        setFinalHeadline(
          champs.length === 1
            ? `🏆 ${champs[0].name} بطل حرب الدبابات!`
            : '🤝 تعادل قتالي أسطوري!'
        );
        GameFX.play('victoryFanfare');
        setPhase('WINNER_SPOTLIGHT');
      } else {
        GameFX.play('victoryFanfare');
        setPhase('INTER_ROUND');
        clearTimer();
        timerRef.current = window.setTimeout(() => {
          setCurrentRound((r) => r + 1);
          setPhase('COUNTDOWN');
        }, 2900);
      }
    },
    [clearTimer, currentRound, onApplyDeltas, players, totalRounds]
  );

  // Main Physics & Canvas Loop
  useEffect(() => {
    if (phase !== 'PLAYING' && phase !== 'COUNTDOWN') return;
    let rafId = 0;
    let last = performance.now();

    const spawnExplosion = (x: number, y: number, color: string, count = 18) => {
      shockwavesRef.current.push({
        x,
        y,
        radius: 6,
        maxRadius: 56,
        color,
        alpha: 0.9,
      });
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 200;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 3 + Math.random() * 5,
          color: i % 3 === 0 ? '#FDE047' : i % 3 === 1 ? '#FB923C' : color,
          life: 0.5 + Math.random() * 0.4,
          maxLife: 0.9,
        });
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.035, (now - last) / 1000);
      last = now;

      const inHitStop = phase === 'PLAYING' && now < hitStopUntilRef.current;

      if (phase === 'PLAYING' && !roundEndedRef.current && !inHitStop) {
        // Update tanks
        for (const t of tanksRef.current) {
          if (!t.alive) continue;
          const vec = joyVecRef.current[t.playerId] ?? { dx: 0, dy: 0 };
          const mag = Math.hypot(vec.dx, vec.dy);
          const rapid = now < t.rapidUntil;
          const speed = rapid ? 198 : 148;

          if (mag > 0.1) {
            const nx = vec.dx / Math.max(1, mag);
            const ny = vec.dy / Math.max(1, mag);
            const clampedMag = Math.min(1, mag);
            t.angle = Math.atan2(ny, nx);
            t.x += nx * speed * clampedMag * dt;
            t.y += ny * speed * clampedMag * dt;

            if (now - t.lastTreadAt > 85) {
              t.lastTreadAt = now;
              treadsRef.current.push({ x: t.x, y: t.y, angle: t.angle, alpha: 0.35 });
              if (treadsRef.current.length > 140) treadsRef.current.shift();
            }
          }

          // Arena bounds
          t.x = Math.max(TANK_RADIUS + 8, Math.min(ARENA_W - TANK_RADIUS - 8, t.x));
          t.y = Math.max(TANK_RADIUS + 8, Math.min(ARENA_H - TANK_RADIUS - 8, t.y));

          // Steel wall & crate collisions
          for (const w of wallsRef.current) {
            const res = circleRectResolve(t.x, t.y, TANK_RADIUS, w);
            if (res.hit) {
              t.x = res.x;
              t.y = res.y;
            }
          }
          for (const c of cratesRef.current) {
            const res = circleRectResolve(t.x, t.y, TANK_RADIUS, c);
            if (res.hit) {
              t.x = res.x;
              t.y = res.y;
            }
          }

          // Power-up pickups
          for (let pi = powerUpsRef.current.length - 1; pi >= 0; pi--) {
            const pu = powerUpsRef.current[pi];
            if (Math.hypot(t.x - pu.x, t.y - pu.y) < TANK_RADIUS + 15) {
              if (pu.kind === 'shield') t.shieldUntil = now + 5500;
              else if (pu.kind === 'triple') t.tripleUntil = now + 7000;
              else if (pu.kind === 'rapid') t.rapidUntil = now + 7000;
              shockwavesRef.current.push({
                x: pu.x,
                y: pu.y,
                radius: 8,
                maxRadius: 48,
                color: pu.kind === 'shield' ? '#38BDF8' : pu.kind === 'triple' ? '#A78BFA' : '#FBBF24',
                alpha: 0.9,
              });
              popupsRef.current.push({
                x: pu.x,
                y: pu.y - 16,
                text: pu.kind === 'shield' ? '🛡️ درع!' : pu.kind === 'triple' ? '🔱 ثلاثية!' : '⚡ سرعة!',
                color: '#FDE047',
                life: 0.95,
              });
              GameFX.play('successChime');
              triggerHaptic(18);
              powerUpsRef.current.splice(pi, 1);
            }
          }

          // Firing
          if (fireQueueRef.current[t.playerId] && now >= t.fireCooldownUntil) {
            fireQueueRef.current[t.playerId] = false;
            const cd = rapid ? 320 : 800;
            t.fireCooldownTotal = cd;
            t.fireCooldownUntil = now + cd;
            t.muzzleFlashUntil = now + 90;
            t.recoilUntil = now + 135;
            const ap = players.find((p) => p.id === t.playerId);
            const col = ap ? ARCADE_COLORS[ap.colorId].lightHex : '#FDE047';
            const angles =
              now < t.tripleUntil ? [t.angle - 0.18, t.angle, t.angle + 0.18] : [t.angle];

            angles.forEach((a) => {
              const bx = t.x + Math.cos(a) * (TANK_RADIUS + 9);
              const by = t.y + Math.sin(a) * (TANK_RADIUS + 9);
              bulletsRef.current.push({
                id: nextEntityIdRef.current++,
                ownerId: t.playerId,
                x: bx,
                y: by,
                vx: Math.cos(a) * BULLET_SPEED,
                vy: Math.sin(a) * BULLET_SPEED,
                bouncesLeft: 2,
                color: col,
                bornAt: now,
              });
            });
            const muzzleX = t.x + Math.cos(t.angle) * (TANK_RADIUS + 11);
            const muzzleY = t.y + Math.sin(t.angle) * (TANK_RADIUS + 11);
            shockwavesRef.current.push({
              x: muzzleX,
              y: muzzleY,
              radius: 4,
              maxRadius: 26,
              color: '#FDE047',
              alpha: 0.72,
            });
            for (let mi = 0; mi < 4; mi++) {
              const ma = t.angle + (Math.random() - 0.5) * 0.7;
              const msp = 45 + Math.random() * 85;
              particlesRef.current.push({
                x: muzzleX,
                y: muzzleY,
                vx: Math.cos(ma) * msp,
                vy: Math.sin(ma) * msp,
                size: 2.8,
                color: mi % 2 === 0 ? '#FEF08A' : '#CBD5E1',
                life: 0.22,
                maxLife: 0.22,
              });
            }
            soundManager.play('click');
            triggerHaptic(14);
          } else {
            fireQueueRef.current[t.playerId] = false;
          }
        }

        // Tank-to-tank separation
        for (let i = 0; i < tanksRef.current.length; i++) {
          for (let j = i + 1; j < tanksRef.current.length; j++) {
            const a = tanksRef.current[i];
            const b = tanksRef.current[j];
            if (!a.alive || !b.alive) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.hypot(dx, dy);
            const minD = TANK_RADIUS * 2;
            if (d > 0.01 && d < minD) {
              const push = (minD - d) * 0.5;
              a.x -= (dx / d) * push;
              a.y -= (dy / d) * push;
              b.x += (dx / d) * push;
              b.y += (dy / d) * push;
            }
          }
        }

        // Update bullets + ricochets + crate/tank hits
        const nextBullets: Bullet[] = [];
        for (const b of bulletsRef.current) {
          b.x += b.vx * dt;
          b.y += b.vy * dt;

          let destroyed = false;

          // Arena border ricochet
          if (b.x - BULLET_RADIUS <= 6 || b.x + BULLET_RADIUS >= ARENA_W - 6) {
            if (b.bouncesLeft > 0) {
              b.vx = -b.vx;
              b.x = Math.max(BULLET_RADIUS + 6, Math.min(ARENA_W - BULLET_RADIUS - 6, b.x));
              b.bouncesLeft -= 1;
              spawnExplosion(b.x, b.y, '#FDE047', 5);
              shockwavesRef.current.push({
                x: b.x,
                y: b.y,
                radius: 4,
                maxRadius: 22,
                color: '#FDE047',
                alpha: 0.75,
              });
            } else {
              destroyed = true;
            }
          }
          if (!destroyed && (b.y - BULLET_RADIUS <= 6 || b.y + BULLET_RADIUS >= ARENA_H - 6)) {
            if (b.bouncesLeft > 0) {
              b.vy = -b.vy;
              b.y = Math.max(BULLET_RADIUS + 6, Math.min(ARENA_H - BULLET_RADIUS - 6, b.y));
              b.bouncesLeft -= 1;
              spawnExplosion(b.x, b.y, '#FDE047', 5);
              shockwavesRef.current.push({
                x: b.x,
                y: b.y,
                radius: 4,
                maxRadius: 22,
                color: '#FDE047',
                alpha: 0.75,
              });
            } else {
              destroyed = true;
            }
          }

          // Steel wall ricochet
          if (!destroyed) {
            for (const w of wallsRef.current) {
              const res = circleRectResolve(b.x, b.y, BULLET_RADIUS, w);
              if (res.hit) {
                if (b.bouncesLeft > 0) {
                  b.x = res.x;
                  b.y = res.y;
                  if (Math.abs(res.nx) > Math.abs(res.ny)) b.vx = -b.vx;
                  else b.vy = -b.vy;
                  b.bouncesLeft -= 1;
                  spawnExplosion(b.x, b.y, '#94A3B8', 6);
                  shockwavesRef.current.push({
                    x: b.x,
                    y: b.y,
                    radius: 4,
                    maxRadius: 24,
                    color: '#CBD5E1',
                    alpha: 0.75,
                  });
                } else {
                  destroyed = true;
                }
                break;
              }
            }
          }

          // Wooden crates hit
          if (!destroyed) {
            for (let ci = cratesRef.current.length - 1; ci >= 0; ci--) {
              const crate = cratesRef.current[ci];
              const res = circleRectResolve(b.x, b.y, BULLET_RADIUS, crate);
              if (res.hit) {
                destroyed = true;
                crate.hp -= 1;
                spawnExplosion(crate.x + crate.w / 2, crate.y + crate.h / 2, '#D97706', 8);
                if (crate.hp <= 0) {
                  cratesRef.current.splice(ci, 1);
                  if (Math.random() < 0.72) {
                    const kinds: PowerUpKind[] = ['shield', 'triple', 'rapid'];
                    powerUpsRef.current.push({
                      id: nextEntityIdRef.current++,
                      x: crate.x + crate.w / 2,
                      y: crate.y + crate.h / 2,
                      kind: kinds[Math.floor(Math.random() * kinds.length)],
                      bornAt: now,
                    });
                  }
                }
                break;
              }
            }
          }

          // Tank hits (ignore owner for first 140ms so spawned shell doesn't self-hit immediately)
          if (!destroyed) {
            for (const t of tanksRef.current) {
              if (!t.alive) continue;
              if (t.playerId === b.ownerId && now - b.bornAt < 180) continue;
              if (Math.hypot(b.x - t.x, b.y - t.y) < TANK_RADIUS + BULLET_RADIUS) {
                destroyed = true;
                if (now < t.shieldUntil) {
                  t.shieldUntil = 0; // Shield absorbs one hit!
                  spawnExplosion(t.x, t.y, '#38BDF8', 12);
                  popupsRef.current.push({
                    x: t.x,
                    y: t.y - 24,
                    text: '🛡️ صدّ!',
                    color: '#38BDF8',
                    life: 0.9,
                  });
                  GameFX.play('click');
                } else {
                  t.hp -= 1;
                  t.hitFlashUntil = now + 150;
                  const ap = players.find((p) => p.id === t.playerId);
                  const col = ap ? ARCADE_COLORS[ap.colorId].hex : '#EF4444';
                  if (t.hp <= 0) {
                    t.alive = false;
                    hitStopUntilRef.current = now + 80;
                    impactFlashUntilRef.current = now + 150;
                    impactFlashColorRef.current = '#FCA5A5';
                    spawnExplosion(t.x, t.y, col, 28);
                    popupsRef.current.push({
                      x: t.x,
                      y: t.y - 24,
                      text: '💥 دُمِّر!',
                      color: '#FCA5A5',
                      life: 1.05,
                    });
                    GameFX.play('explosion');
                    GameFX.shake(arenaWrapperRef.current, 340);
                  } else {
                    hitStopUntilRef.current = now + 42;
                    impactFlashUntilRef.current = now + 95;
                    impactFlashColorRef.current = '#FFFFFF';
                    spawnExplosion(b.x, b.y, col, 10);
                    popupsRef.current.push({
                      x: t.x,
                      y: t.y - 24,
                      text: '-1 ❤️',
                      color: '#FB7185',
                      life: 0.85,
                    });
                    GameFX.play('failBuzz');
                    GameFX.shake(arenaWrapperRef.current, 180);
                  }
                }
                break;
              }
            }
          }

          if (!destroyed) nextBullets.push(b);
        }
        bulletsRef.current = nextBullets;

        // Check survival win condition
        const aliveTanks = tanksRef.current.filter((t) => t.alive);
        if (aliveTanks.length <= 1 && !finishScheduledRef.current) {
          finishScheduledRef.current = true;
          const winnerId = aliveTanks[0]?.playerId ?? null;
          finishDelayTimerRef.current = window.setTimeout(() => {
            finishDelayTimerRef.current = null;
            finishRound(winnerId);
          }, 650);
        }
      }

      // Fade tread marks, particles, shockwaves
      treadsRef.current.forEach((tr) => (tr.alpha -= dt * 0.08));
      treadsRef.current = treadsRef.current.filter((tr) => tr.alpha > 0.02);

      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        pt.life -= dt;
        return pt.life > 0;
      });

      shockwavesRef.current = shockwavesRef.current.filter((sw) => {
        sw.radius += 180 * dt;
        sw.alpha -= dt * 2.1;
        return sw.alpha > 0.02;
      });

      popupsRef.current = popupsRef.current
        .map((p) => ({ ...p, y: p.y - 28 * dt, life: p.life - 1.35 * dt }))
        .filter((p) => p.life > 0);

      // ---- Render Arena Canvas ----
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          // Desert & Steel Tactical Arena Ground with ambient spotlight vignette
          const floorGrad = ctx.createRadialGradient(
            ARENA_W / 2,
            ARENA_H / 2,
            40,
            ARENA_W / 2,
            ARENA_H / 2,
            ARENA_H * 0.72
          );
          floorGrad.addColorStop(0, '#273248');
          floorGrad.addColorStop(1, '#141926');
          ctx.fillStyle = floorGrad;
          ctx.fillRect(0, 0, ARENA_W, ARENA_H);

          ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
          ctx.lineWidth = 1;
          for (let gx = 40; gx < ARENA_W; gx += 40) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, ARENA_H);
            ctx.stroke();
          }
          for (let gy = 40; gy < ARENA_H; gy += 40) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(ARENA_W, gy);
            ctx.stroke();
          }

          // Center tactical compass ring
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ARENA_W / 2, ARENA_H / 2, 74, 0, Math.PI * 2);
          ctx.stroke();

          // Arena metallic double-bevel border
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 12;
          ctx.strokeRect(5, 5, ARENA_W - 10, ARENA_H - 10);
          ctx.strokeStyle = '#64748B';
          ctx.lineWidth = 2;
          ctx.strokeRect(10, 10, ARENA_W - 20, ARENA_H - 20);

          // Tread marks
          for (const tr of treadsRef.current) {
            ctx.save();
            ctx.globalAlpha = tr.alpha;
            ctx.translate(tr.x, tr.y);
            ctx.rotate(tr.angle);
            ctx.fillStyle = '#090D16';
            ctx.fillRect(-6, -13, 12, 4);
            ctx.fillRect(-6, 9, 12, 4);
            ctx.restore();
          }

          // Brushed steel walls with top highlight, shadow & 4 corner rivets
          for (const w of wallsRef.current) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
            ctx.beginPath();
            ctx.roundRect(w.x + 3, w.y + 4, w.w, w.h, 6);
            ctx.fill();

            const wallGrad = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
            wallGrad.addColorStop(0, '#64748B');
            wallGrad.addColorStop(0.5, '#475569');
            wallGrad.addColorStop(1, '#334155');
            ctx.fillStyle = wallGrad;
            ctx.strokeStyle = '#94A3B8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(w.x, w.y, w.w, w.h, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(w.x + 4, w.y + 3, Math.max(4, w.w - 8), 3);

            ctx.fillStyle = '#E2E8F0';
            for (const [rx, ry] of [
              [w.x + 7, w.y + 7],
              [w.x + w.w - 7, w.y + 7],
              [w.x + 7, w.y + w.h - 7],
              [w.x + w.w - 7, w.y + w.h - 7],
            ]) {
              ctx.beginPath();
              ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Rich wooden crates with plank shading & damage cracks
          for (const c of cratesRef.current) {
            ctx.fillStyle = 'rgba(0,0,0,0.32)';
            ctx.beginPath();
            ctx.roundRect(c.x + 3, c.y + 4, c.w, c.h, 4);
            ctx.fill();

            const crateGrad = ctx.createLinearGradient(c.x, c.y, c.x + c.w, c.y + c.h);
            crateGrad.addColorStop(0, c.hp === 2 ? '#D97706' : '#B45309');
            crateGrad.addColorStop(1, c.hp === 2 ? '#92400E' : '#78350F');
            ctx.fillStyle = crateGrad;
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(c.x, c.y, c.w, c.h, 4);
            ctx.fill();
            ctx.stroke();

            ctx.strokeStyle = '#FDE68A';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(c.x + 4, c.y + 4);
            ctx.lineTo(c.x + c.w - 4, c.y + c.h - 4);
            ctx.moveTo(c.x + c.w - 4, c.y + 4);
            ctx.lineTo(c.x + 4, c.y + c.h - 4);
            ctx.stroke();
          }

          // Power-ups with soft neon aura
          for (const pu of powerUpsRef.current) {
            const pulse = 1 + Math.sin(now / 150) * 0.1;
            const glowColor =
              pu.kind === 'shield' ? '#0EA5E9' : pu.kind === 'triple' ? '#8B5CF6' : '#F59E0B';
            ctx.save();
            ctx.translate(pu.x, pu.y);
            ctx.scale(pulse, pulse);
            ctx.shadowColor = glowColor;
            ctx.shadowBlur = 14;
            ctx.fillStyle = glowColor;
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.font = '14px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(pu.kind === 'shield' ? '🛡️' : pu.kind === 'triple' ? '🔱' : '⚡', 0, 1);
            ctx.restore();
          }

          // Bullets with bright plasma core
          for (const b of bulletsRef.current) {
            ctx.save();
            ctx.fillStyle = b.color;
            ctx.shadowColor = b.color;
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.arc(b.x, b.y, BULLET_RADIUS, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(b.x, b.y, BULLET_RADIUS * 0.45, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Detailed Armored Tanks
          for (const t of tanksRef.current) {
            if (!t.alive) continue;
            const ap = players.find((p) => p.id === t.playerId);
            if (!ap) continue;
            const theme = ARCADE_COLORS[ap.colorId];
            const joy = joyVecRef.current[t.playerId];

            ctx.save();
            ctx.translate(t.x, t.y);

            // Ground shadow
            ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
            ctx.beginPath();
            ctx.ellipse(2, 4, 20, 18, 0, 0, Math.PI * 2);
            ctx.fill();

            // Subtle reload cooldown ring around tank after firing
            if (t.fireCooldownUntil > now && t.fireCooldownTotal > 0) {
              const frac = Math.max(0, Math.min(1, (t.fireCooldownUntil - now) / t.fireCooldownTotal));
              ctx.strokeStyle = 'rgba(253, 224, 71, 0.25)';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(0, 0, TANK_RADIUS + 9, 0, Math.PI * 2);
              ctx.stroke();

              ctx.strokeStyle = '#FACC15';
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.arc(0, 0, TANK_RADIUS + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
              ctx.stroke();
            }

            // Shield aura
            if (now < t.shieldUntil) {
              ctx.strokeStyle = '#38BDF8';
              ctx.lineWidth = 3;
              ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
              ctx.beginPath();
              ctx.arc(0, 0, TANK_RADIUS + 7, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }

            ctx.rotate(t.angle);
            if (t.recoilUntil > now) {
              const rFrac = Math.max(0, (t.recoilUntil - now) / 135);
              ctx.translate(-rFrac * 3.5, 0);
              ctx.scale(1 - rFrac * 0.09, 1 + rFrac * 0.08);
            }

            // Directional aim sight while dragging joystick
            if (joy && joy.active && joy.pull >= 0.18 && phase === 'PLAYING') {
              const sightStart = 28;
              const sightEnd = sightStart + 24 + joy.pull * 24;
              ctx.save();
              ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
              ctx.lineWidth = 2.4;
              ctx.setLineDash([5, 4]);
              ctx.beginPath();
              ctx.moveTo(sightStart, 0);
              ctx.lineTo(sightEnd, 0);
              ctx.stroke();
              ctx.setLineDash([]);

              ctx.fillStyle = '#FDE047';
              ctx.beginPath();
              ctx.moveTo(sightEnd + 6, 0);
              ctx.lineTo(sightEnd - 2, -4.5);
              ctx.lineTo(sightEnd - 2, 4.5);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }

            // Segmented caterpillar tracks with lug cleats
            ctx.fillStyle = '#0F172A';
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(-17, -18, 34, 7, 2);
            ctx.roundRect(-17, 11, 34, 7, 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#475569';
            for (let lx = -13; lx <= 11; lx += 6) {
              ctx.fillRect(lx, -17.5, 2.5, 6);
              ctx.fillRect(lx, 11.5, 2.5, 6);
            }

            // Armored hull with specular center stripe
            ctx.fillStyle = now < t.hitFlashUntil ? '#FFFFFF' : theme.hex;
            ctx.strokeStyle = '#0F172A';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.roundRect(-14, -12, 28, 24, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.fillRect(-10, -8, 20, 4);

            // Cannon barrel + reinforced muzzle tip
            ctx.fillStyle = '#1E293B';
            ctx.strokeStyle = '#0F172A';
            ctx.lineWidth = 1.5;
            ctx.fillRect(4, -3.5, 21, 7);
            ctx.strokeRect(4, -3.5, 21, 7);
            ctx.fillStyle = '#475569';
            ctx.fillRect(21, -4.5, 5, 9);

            // Armored turret cupola
            ctx.fillStyle = theme.darkHex;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(0, 0, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(-1, -1, 5.2, 0, Math.PI * 2);
            ctx.stroke();

            // Muzzle flash
            if (now < t.muzzleFlashUntil) {
              ctx.fillStyle = '#FEF08A';
              ctx.beginPath();
              ctx.arc(28, 0, 7.5, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();

            // HP pips above tank
            if (t.maxHp > 1) {
              for (let h = 0; h < t.maxHp; h++) {
                ctx.fillStyle = h < t.hp ? '#10B981' : '#334155';
                ctx.strokeStyle = '#0F172A';
                ctx.lineWidth = 1;
                ctx.fillRect(t.x - 14 + h * 10, t.y - 29, 8, 4.5);
                ctx.strokeRect(t.x - 14 + h * 10, t.y - 29, 8, 4.5);
              }
            }
          }

          // Shockwaves & sparks
          for (const sw of shockwavesRef.current) {
            ctx.save();
            ctx.globalAlpha = sw.alpha;
            ctx.strokeStyle = sw.color;
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          for (const pt of particlesRef.current) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          for (const pop of popupsRef.current) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, pop.life);
            ctx.font = '900 16px Cairo, sans-serif';
            ctx.textAlign = 'center';
            ctx.strokeStyle = '#0F172A';
            ctx.lineWidth = 4;
            ctx.strokeText(pop.text, pop.x, pop.y);
            ctx.fillStyle = pop.color;
            ctx.fillText(pop.text, pop.x, pop.y);
            ctx.restore();
          }

          if (now < impactFlashUntilRef.current) {
            const flashAlpha = Math.max(0, ((impactFlashUntilRef.current - now) / 150) * 0.24);
            ctx.save();
            ctx.globalAlpha = flashAlpha;
            ctx.fillStyle = impactFlashColorRef.current;
            ctx.fillRect(0, 0, ARENA_W, ARENA_H);
            ctx.restore();
          }

          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [finishRound, phase, players]);

  if (phase === 'SETUP') {
    return (
      <ArcadePreGameSetup
        title="حرب الدبابات 🛡️"
        subtitle="اسحب الجويستيك للتحرك والتصويب، وسيب صباعك لإطلاق القذيفة!"
        players={players}
        accentBgClass="bg-gradient-to-br from-[#0F766E] via-[#059669] to-[#F59E0B]"
        icon={<Shield className="w-14 h-14 text-white" />}
        roundOptions={[3, 5, 7]}
        defaultRounds={3}
        customConfigSlot={
          <div className="pt-3 border-t border-[#F1E8DA] dark:border-[#334155]">
            <div className="text-xs sm:text-sm font-extrabold text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-2 mb-2.5">
              <Sparkles className="w-4 h-4 text-[#F59E0B]" />
              <span>نظام القتال:</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  soundManager.play('click');
                  setHpMode('3hp');
                }}
                className={`min-h-[48px] rounded-xl text-xs sm:text-sm font-black px-2 transition-all ${
                  hpMode === '3hp'
                    ? 'bakasa-btn-green text-white'
                    : 'bg-[#FFF9F0] dark:bg-[#0F172A] text-[#64748B] border-2 border-[#E7DEC8] dark:border-[#334155]'
                }`}
              >
                🛡️ 3 نقاط حياة (تكتيك)
              </button>
              <button
                type="button"
                onClick={() => {
                  soundManager.play('click');
                  setHpMode('1hit');
                }}
                className={`min-h-[48px] rounded-xl text-xs sm:text-sm font-black px-2 transition-all ${
                  hpMode === '1hit'
                    ? 'qada-btn-amber text-[#1E293B]'
                    : 'bg-[#FFF9F0] dark:bg-[#0F172A] text-[#64748B] border-2 border-[#E7DEC8] dark:border-[#334155]'
                }`}
              >
                🔥 طلقة واحدة قاتلة
              </button>
            </div>
          </div>
        }
        onStartSeries={(rounds) => {
          setTotalRounds(rounds);
          setCurrentRound(1);
          const initScores: Record<string, number> = {};
          players.forEach((p) => {
            initScores[p.id] = 0;
          });
          seriesScoresRef.current = initScores;
          setSeriesScores(initScores);
          setPhase('COUNTDOWN');
        }}
        onBack={onExitToArcadeHub}
        onEditPlayers={onEditPlayers}
        onUpdatePlayerName={onUpdatePlayerName}
        onAssignSeat={onAssignSeat}
      />
    );
  }

  if (phase === 'WINNER_SPOTLIGHT') {
    const sorted = [...players].sort(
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
      <div className="min-h-[100dvh] w-full flex flex-col justify-center py-6">
        <ArcadeLeaderboardScreen
          players={players}
          deltas={finalDeltas}
          summaryHeadline={finalHeadline}
          onNewRound={() => setPhase('SETUP')}
          onBackToArcadeHub={onExitToArcadeHub}
          onTournamentNext={onTournamentFinish ? () => onTournamentFinish(finalDeltas) : undefined}
        />
      </div>
    );
  }

  return (
    <div
      ref={arenaWrapperRef}
      dir="rtl"
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none', userSelect: 'none' }}
      className="fixed inset-0 z-20 bg-[#070B14] text-white flex flex-col justify-between p-2 overflow-hidden select-none"
    >
      <ArcadeFloatingHud
        stageLabel={`حرب الدبابات · ج ${formatNumber(currentRound)}/${formatNumber(totalRounds)}`}
        muted={muted}
        onRequestExit={() => setShowExitConfirm(true)}
      />

      {/* Top Corner Controls */}
      <div className="w-full flex items-start justify-between gap-2 pt-9 px-1 z-10 pointer-events-none">
        {players.map((p, idx) => {
          const place = placements[idx];
          if (!place || !place.isTop) return null;
          return (
            <div key={p.id} className="pointer-events-auto">
              <TankCornerController
                player={p}
                slot={place.slot}
                onMove={(dx, dy, active, pull) => {
                  joyVecRef.current[p.id] = { dx, dy, active, pull };
                }}
                onFire={() => {
                  fireQueueRef.current[p.id] = true;
                }}
              />
            </div>
          );
        })}
      </div>

      {/* Centered Aspect-Preserved Battlefield Canvas */}
      <div className="flex-1 min-h-0 flex items-center justify-center my-1">
        <div className="relative w-full max-w-[780px] aspect-[800/520] max-h-full rounded-2xl overflow-hidden border-2 border-slate-600/80 shadow-2xl">
          <canvas
            ref={canvasRef}
            width={ARENA_W}
            height={ARENA_H}
            className="w-full h-full block"
          />
          {phase === 'COUNTDOWN' && (
            <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
              <div className="text-6xl font-black text-amber-300 tabular-nums drop-shadow-lg">
                {formatNumber(countdownNum)}
              </div>
              <div className="text-sm font-black text-white mt-1">
                اسحب للتصويب وسيب للإطلاق!
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Corner Controls */}
      <div className="w-full flex items-end justify-between gap-2 pb-1 px-1 z-10 pointer-events-none">
        {players.map((p, idx) => {
          const place = placements[idx];
          if (!place || place.isTop) return null;
          return (
            <div key={p.id} className="pointer-events-auto">
              <TankCornerController
                player={p}
                slot={place.slot}
                onMove={(dx, dy, active, pull) => {
                  joyVecRef.current[p.id] = { dx, dy, active, pull };
                }}
                onFire={() => {
                  fireQueueRef.current[p.id] = true;
                }}
              />
            </div>
          );
        })}
      </div>

      {phase === 'INTER_ROUND' && (
        <ArcadeSeriesOverlay
          players={players}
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
        message="معركة الدبابات شغالة! لو خرجت هتخسر الجولة الحالية."
        confirmLabel="نعم، اخرج"
        cancelLabel="كمّل لعب"
        onConfirm={() => {
          clearTimer();
          setShowExitConfirm(false);
          onExitToArcadeHub();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
};

interface TankCornerControllerProps {
  player: ArcadePlayer;
  slot: CornerSlot;
  onMove: (dx: number, dy: number, active: boolean, pull: number) => void;
  onFire: () => void;
}

const TankCornerController: React.FC<TankCornerControllerProps> = ({
  player,
  slot,
  onMove,
  onFire,
}) => {
  const theme = ARCADE_COLORS[player.colorId];
  const baseRef = useRef<HTMLDivElement>(null);
  const knobElRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const maxPullRef = useRef<number>(0);
  const rectCacheRef = useRef<{ cx: number; cy: number; maxR: number } | null>(null);
  const isTop = slot === 'top-left' || slot === 'top-right';

  const applyKnobDom = (x: number, y: number, active: boolean) => {
    const knobEl = knobElRef.current;
    if (knobEl) {
      knobEl.style.transition = active ? 'none' : 'transform 150ms ease';
      knobEl.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${active ? 1.08 : 1})`;
    }
    const baseEl = baseRef.current;
    if (baseEl) {
      baseEl.style.backgroundColor = active
        ? 'rgba(15, 23, 42, 0.9)'
        : 'rgba(2, 6, 23, 0.75)';
    }
  };

  const updateFromPointer = (clientX: number, clientY: number) => {
    let cached = rectCacheRef.current;
    if (!cached) {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      cached = {
        cx: rect.left + rect.width / 2,
        cy: rect.top + rect.height / 2,
        maxR: rect.width * 0.38,
      };
      rectCacheRef.current = cached;
    }
    const { cx, cy, maxR } = cached;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    const pull = Math.min(1, d / maxR);
    maxPullRef.current = Math.max(maxPullRef.current, pull);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    applyKnobDom(dx, dy, true);
    onMove(dx / maxR, dy / maxR, true, pull);
  };

  const releaseStick = (shouldFire: boolean, el?: HTMLDivElement | null, pid?: number) => {
    if (shouldFire && maxPullRef.current >= 0.24) {
      onFire();
    }
    if (el && pid !== undefined) {
      try {
        if (el.hasPointerCapture(pid)) {
          el.releasePointerCapture(pid);
        }
      } catch {
        // ignore
      }
    }
    pointerIdRef.current = null;
    maxPullRef.current = 0;
    rectCacheRef.current = null;
    applyKnobDom(0, 0, false);
    onMove(0, 0, false, 0);
  };

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none', userSelect: 'none' }}
      className="relative flex flex-col items-center p-1"
    >
      {/* 360 Drag-and-Release Pointer Joystick */}
      <div
        ref={baseRef}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (pointerIdRef.current !== null) return;
          pointerIdRef.current = e.pointerId;
          maxPullRef.current = 0;
          const rect = e.currentTarget.getBoundingClientRect();
          rectCacheRef.current = {
            cx: rect.left + rect.width / 2,
            cy: rect.top + rect.height / 2,
            maxR: rect.width * 0.38,
          };
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          e.stopPropagation();
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          e.stopPropagation();
          releaseStick(true, e.currentTarget, e.pointerId);
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            releaseStick(false, e.currentTarget, e.pointerId);
          }
        }}
        onLostPointerCapture={() => {
          if (pointerIdRef.current !== null) releaseStick(false);
        }}
        style={{
          borderColor: theme.hex,
          backgroundColor: 'rgba(2, 6, 23, 0.75)',
          touchAction: 'none',
        }}
        className="relative w-[84px] h-[84px] rounded-full border-[3px] shadow-[0_4px_0_rgba(0,0,0,0.4)] flex items-center justify-center shrink-0 transition-colors"
      >
        <span
          style={{ backgroundColor: theme.hex, color: theme.textOnColor }}
          className={`pointer-events-none absolute px-2 py-0.5 rounded-full border border-white/50 text-[10px] font-black whitespace-nowrap max-w-[82px] truncate shadow ${
            isTop ? '-bottom-3.5 rotate-180' : '-top-3.5'
          }`}
        >
          {player.name}
        </span>

        <div
          ref={knobElRef}
          style={{
            backgroundColor: theme.hex,
            transform: 'translate3d(0px, 0px, 0) scale(1)',
          }}
          className="w-9 h-9 rounded-full border-[2.5px] border-white shadow-md pointer-events-none"
        />
      </div>
    </div>
  );
};
