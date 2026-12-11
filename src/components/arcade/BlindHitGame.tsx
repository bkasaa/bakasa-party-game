import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, EyeOff, Users } from 'lucide-react';
import { useGoHome } from '../../contexts/NavigationContext';
import { useArcadeTouchLock } from '../../hooks/useArcadeTouchLock';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import {
  ARCADE_COLORS,
  ArcadeColorId,
  ArcadeDelta,
  ArcadePlayer,
  resolveStableArcadePlayers,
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

interface BlindHitGameProps {
  players: Array<Player | ArcadePlayer>;
  onApplyDeltas: (deltas: RoundDelta[]) => void;
  onExitToArcadeHub: () => void;
  onTournamentFinish?: (deltas: RoundDelta[]) => void;
  onEditPlayers?: () => void;
}

type MatchPhase =
  | 'SETUP'
  | 'PLAYING'
  | 'INTER_ROUND'
  | 'WINNER_SPOTLIGHT'
  | 'LEADERBOARD';

const ARENA_W = 720;
const ARENA_H = 540;
const PLAYER_RADIUS = 17;
const LIGHTS_ON_MS = 2000;
const PITCH_DARK_MS = 5000;
const CYCLE_MS = LIGHTS_ON_MS + PITCH_DARK_MS;
const DASH_COOLDOWN_MS = 800;

interface StealthFighter {
  playerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  alive: boolean;
  dashUntil: number;
  dashCooldownUntil: number;
  spotlightUntil: number;
  lastRippleAt: number;
}

interface FootstepRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
}

function normalizeToArcade(players: Array<Player | ArcadePlayer>): ArcadePlayer[] {
  return resolveStableArcadePlayers(players);
}

function normalizeToParty(players: Array<Player | ArcadePlayer>): Player[] {
  const map: Record<ArcadeColorId, Player['color']> = {
    red: 'coral',
    blue: 'blue',
    green: 'green',
    yellow: 'orange',
    purple: 'plum',
    orange: 'orange',
  };
  return players.map((p, idx) =>
    'avatarId' in p && 'color' in p
      ? p
      : {
          id: p.id,
          name: p.name,
          score: p.score,
          avatarId: idx % 8,
          color: map[p.colorId] ?? 'blue',
        }
  );
}

export const BlindHitGame: React.FC<BlindHitGameProps> = ({
  players,
  onApplyDeltas,
  onExitToArcadeHub,
  onTournamentFinish,
  onEditPlayers,
}) => {
  const goHome = useGoHome();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    players.slice(0, 6).map((p) => p.id)
  );
  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => players.some((p) => p.id === id));
      return valid.length >= 2 ? valid.slice(0, 6) : players.slice(0, 6).map((p) => p.id);
    });
  }, [players]);

  const activeRaw = useMemo(() => {
    const picked = players.filter((p) => selectedIds.includes(p.id));
    return picked.length >= 2 ? picked.slice(0, 6) : players.slice(0, 6);
  }, [players, selectedIds]);

  const arcadePlayers = useMemo(() => normalizeToArcade(activeRaw), [activeRaw]);
  const partyPlayers = useMemo(() => normalizeToParty(players), [players]);

  const [phase, setPhase] = useState<MatchPhase>('SETUP');
  const [totalRounds, setTotalRounds] = useState<number>(3);
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [lightStatusLabel, setLightStatusLabel] = useState<string>('💡 إضاءة كاشفة!');
  const [aliveCountUi, setAliveCountUi] = useState<number>(arcadePlayers.length);
  const [seriesScores, setSeriesScores] = useState<Record<string, number>>({});
  const [lastRoundDeltas, setLastRoundDeltas] = useState<ArcadeDelta[]>([]);
  const [lastRoundHeadline, setLastRoundHeadline] = useState<string>('');
  const [finalDeltas, setFinalDeltas] = useState<RoundDelta[]>([]);
  const [finalHeadline, setFinalHeadline] = useState<string>('');
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(() => GameFX.isMuted());

  useEffect(() => GameFX.subscribe(setMuted), []);

  const isPlaying = phase === 'PLAYING' || phase === 'INTER_ROUND';
  useArcadeTouchLock(phase === 'PLAYING', wrapperRef);
  useNavigationGuard(isPlaying, () => setShowExitConfirm(true));

  const joyVecRef = useRef<
    Record<string, { dx: number; dy: number; active: boolean; pull: number }>
  >({});
  const strikeQueueRef = useRef<Record<string, boolean>>({});
  const fightersRef = useRef<StealthFighter[]>([]);
  const ripplesRef = useRef<FootstepRipple[]>([]);
  const particlesRef = useRef<BurstParticle[]>([]);
  const popupsRef = useRef<Array<{ x: number; y: number; text: string; color: string; life: number }>>([]);
  const afterimagesRef = useRef<Array<{ x: number; y: number; color: string; alpha: number }>>([]);
  const roundStartRef = useRef<number>(0);
  const roundEndedRef = useRef<boolean>(false);
  const finishScheduledRef = useRef<boolean>(false);
  const prevAliveCountRef = useRef<number>(arcadePlayers.length);
  const darkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const globalFlashUntilRef = useRef<number>(0);
  const seriesScoresRef = useRef<Record<string, number>>({});
  seriesScoresRef.current = seriesScores;
  const timerRef = useRef<number | null>(null);
  const finishDelayTimerRef = useRef<number | null>(null);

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

  const finishRound = useCallback(
    (winnerId: string | null) => {
      if (roundEndedRef.current) return;
      roundEndedRef.current = true;

      const rDeltas: ArcadeDelta[] = arcadePlayers.map((p) => ({
        playerId: p.id,
        delta: winnerId && p.id === winnerId ? 3 : 0,
      }));
      const nextSeries = { ...seriesScoresRef.current };
      rDeltas.forEach((d) => {
        nextSeries[d.playerId] = (nextSeries[d.playerId] ?? 0) + d.delta;
      });
      seriesScoresRef.current = nextSeries;
      setSeriesScores(nextSeries);
      setLastRoundDeltas(rDeltas);

      const winner = arcadePlayers.find((p) => p.id === winnerId);
      setLastRoundHeadline(
        winner ? `🌑 ${winner.name} صمد في الضلمة وكسب الجولة!` : '💥 الكل طار في الضلمة!'
      );

      if (currentRound >= totalRounds) {
        const sorted = [...arcadePlayers].sort(
          (a, b) => (nextSeries[b.id] ?? 0) - (nextSeries[a.id] ?? 0)
        );
        const top = sorted[0] ? nextSeries[sorted[0].id] ?? 0 : 0;
        const champs = sorted.filter((p) => (nextSeries[p.id] ?? 0) === top && top > 0);
        champs.forEach((c) => recordArcadeWin(c.id));

        const fullDeltas: RoundDelta[] = players.map((p) => ({
          playerId: p.id,
          delta: nextSeries[p.id] ?? 0,
        }));
        onApplyDeltas(fullDeltas);
        setFinalDeltas(fullDeltas);
        setFinalHeadline(
          champs.length === 1
            ? `🏆 ${champs[0].name} ملك الضرب العمياني!`
            : '🤝 تعادل شرس في الظلام!'
        );
        GameFX.play('victoryFanfare');
        setPhase('WINNER_SPOTLIGHT');
      } else {
        GameFX.play('victoryFanfare');
        setPhase('INTER_ROUND');
        clearTimer();
        timerRef.current = window.setTimeout(() => {
          setCurrentRound((r) => r + 1);
          setPhase('PLAYING');
        }, 2900);
      }
    },
    [arcadePlayers, clearTimer, currentRound, onApplyDeltas, players, totalRounds]
  );

  // Initialize each round
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    roundEndedRef.current = false;
    finishScheduledRef.current = false;
    if (finishDelayTimerRef.current !== null) {
      window.clearTimeout(finishDelayTimerRef.current);
      finishDelayTimerRef.current = null;
    }
    roundStartRef.current = performance.now();
    globalFlashUntilRef.current = 0;
    joyVecRef.current = {};
    strikeQueueRef.current = {};
    ripplesRef.current = [];
    particlesRef.current = [];
    popupsRef.current = [];
    afterimagesRef.current = [];

    const cx = ARENA_W / 2;
    const cy = ARENA_H / 2;
    const spawnR = 175;
    fightersRef.current = arcadePlayers.map((p, idx) => {
      const ang = (idx / arcadePlayers.length) * Math.PI * 2 - Math.PI / 2;
      return {
        playerId: p.id,
        x: cx + Math.cos(ang) * spawnR,
        y: cy + Math.sin(ang) * spawnR,
        vx: 0,
        vy: 0,
        angle: ang + Math.PI,
        alive: true,
        dashUntil: 0,
        dashCooldownUntil: 0,
        spotlightUntil: 0,
        lastRippleAt: 0,
      };
    });
    prevAliveCountRef.current = arcadePlayers.length;
    setAliveCountUi(arcadePlayers.length);
  }, [arcadePlayers, currentRound, phase]);

  // Main Stealth Combat Loop
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    let rafId = 0;
    let last = performance.now();
    let prevIsLightOn = true;

    const tick = (now: number) => {
      const dt = Math.min(0.035, (now - last) / 1000);
      last = now;
      const elapsed = now - roundStartRef.current;

      // Light / Dark cycle (2s ON / 5s DARK)
      const cyclePos = elapsed % CYCLE_MS;
      const isLightsOn = cyclePos < LIGHTS_ON_MS;
      const isMidFlicker =
        !isLightsOn && cyclePos > LIGHTS_ON_MS + 2400 && cyclePos < LIGHTS_ON_MS + 2510;
      const globalFlash = now < globalFlashUntilRef.current;

      if (isLightsOn !== prevIsLightOn) {
        prevIsLightOn = isLightsOn;
        if (isLightsOn) {
          GameFX.play('successChime');
          setLightStatusLabel('💡 نور كاشف (2ث)!');
        } else {
          GameFX.play('countdownUrgent');
          setLightStatusLabel('🌑 ضلمة تامة — اتسحب واضرب!');
        }
      }

      // Shrinking boundary every 8s
      const shrinkSteps = Math.floor(elapsed / 8000);
      const maxMarginX = Math.min(180, shrinkSteps * 26);
      const maxMarginY = Math.min(130, shrinkSteps * 19);
      const safeLeft = 18 + maxMarginX;
      const safeRight = ARENA_W - 18 - maxMarginX;
      const safeTop = 18 + maxMarginY;
      const safeBottom = ARENA_H - 18 - maxMarginY;

      if (!roundEndedRef.current) {
        // Update fighters
        for (const f of fightersRef.current) {
          if (!f.alive) continue;
          const vec = joyVecRef.current[f.playerId] ?? { dx: 0, dy: 0 };
          const mag = Math.min(1, Math.hypot(vec.dx, vec.dy));
          const isDashing = now < f.dashUntil;

          if (strikeQueueRef.current[f.playerId] && now >= f.dashCooldownUntil) {
            strikeQueueRef.current[f.playerId] = false;
            f.dashUntil = now + 220;
            f.dashCooldownUntil = now + DASH_COOLDOWN_MS;
            f.spotlightUntil = now + 450;
            ripplesRef.current.push({
              x: f.x,
              y: f.y,
              radius: 10,
              maxRadius: 58,
              alpha: 0.65,
              color: '#FDE047',
            });
            soundManager.play('whoosh');
            triggerHaptic(22);
          } else {
            strikeQueueRef.current[f.playerId] = false;
          }

          if (isDashing) {
            f.vx = Math.cos(f.angle) * 440;
            f.vy = Math.sin(f.angle) * 440;
            const ap = arcadePlayers.find((p) => p.id === f.playerId);
            afterimagesRef.current.push({
              x: f.x,
              y: f.y,
              color: ap ? ARCADE_COLORS[ap.colorId].hex : '#FDE047',
              alpha: 0.48,
            });
            if (afterimagesRef.current.length > 24) afterimagesRef.current.shift();
          } else if (mag > 0.1) {
            const nx = vec.dx / Math.hypot(vec.dx, vec.dy);
            const ny = vec.dy / Math.hypot(vec.dx, vec.dy);
            f.angle = Math.atan2(ny, nx);
            f.vx = nx * 175 * mag;
            f.vy = ny * 175 * mag;

            // Emit faint footstep ripples only when moving fast in the dark
            if (!isLightsOn && mag > 0.58 && now - f.lastRippleAt > 260) {
              f.lastRippleAt = now;
              ripplesRef.current.push({
                x: f.x,
                y: f.y,
                radius: 8,
                maxRadius: 46,
                alpha: 0.45,
                color: '#94A3B8',
              });
            }
          } else {
            f.vx *= 0.8;
            f.vy *= 0.8;
          }

          f.x += f.vx * dt;
          f.y += f.vy * dt;

          // Laser fence bounce/clamp + hazard knock
          if (f.x - PLAYER_RADIUS < safeLeft) f.x = safeLeft + PLAYER_RADIUS;
          if (f.x + PLAYER_RADIUS > safeRight) f.x = safeRight - PLAYER_RADIUS;
          if (f.y - PLAYER_RADIUS < safeTop) f.y = safeTop + PLAYER_RADIUS;
          if (f.y + PLAYER_RADIUS > safeBottom) f.y = safeBottom - PLAYER_RADIUS;
        }

        // Dash-Strike hit checks
        for (const attacker of fightersRef.current) {
          if (!attacker.alive || now >= attacker.dashUntil) continue;
          const strikeX = attacker.x + Math.cos(attacker.angle) * 18;
          const strikeY = attacker.y + Math.sin(attacker.angle) * 18;

          for (const target of fightersRef.current) {
            if (!target.alive || target.playerId === attacker.playerId) continue;
            if (Math.hypot(target.x - strikeX, target.y - strikeY) < PLAYER_RADIUS * 2 + 10) {
              target.alive = false;
              globalFlashUntilRef.current = now + 420;
              attacker.spotlightUntil = now + 700;
              GameFX.play('explosion');
              GameFX.shake(wrapperRef.current, 360);
              triggerHaptic([45, 35, 70]);

              const ap = arcadePlayers.find((p) => p.id === target.playerId);
              const col = ap ? ARCADE_COLORS[ap.colorId].hex : '#EF4444';
              ripplesRef.current.push({
                x: target.x,
                y: target.y,
                radius: 12,
                maxRadius: 118,
                alpha: 0.95,
                color: '#FEF08A',
              });
              popupsRef.current.push({
                x: target.x,
                y: target.y - 24,
                text: '💥 طار!',
                color: '#FEF08A',
                life: 1.05,
              });
              for (let k = 0; k < 24; k++) {
                const a = Math.random() * Math.PI * 2;
                const s = 70 + Math.random() * 190;
                particlesRef.current.push({
                  x: target.x,
                  y: target.y,
                  vx: Math.cos(a) * s,
                  vy: Math.sin(a) * s,
                  size: 3 + Math.random() * 5,
                  color: k % 2 === 0 ? '#FEF08A' : col,
                  life: 0.75,
                });
              }
            }
          }
        }

        const alive = fightersRef.current.filter((f) => f.alive);
        if (alive.length !== prevAliveCountRef.current) {
          prevAliveCountRef.current = alive.length;
          setAliveCountUi(alive.length);
        }
        if (alive.length <= 1 && !finishScheduledRef.current) {
          finishScheduledRef.current = true;
          const winnerId = alive[0]?.playerId ?? null;
          finishDelayTimerRef.current = window.setTimeout(() => {
            finishDelayTimerRef.current = null;
            finishRound(winnerId);
          }, 700);
        }
      }

      // Update ripples & particles
      ripplesRef.current = ripplesRef.current.filter((rp) => {
        rp.radius += 68 * dt;
        rp.alpha -= dt * 0.72;
        return rp.alpha > 0.02 && rp.radius < rp.maxRadius;
      });
      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        return pt.life > 0;
      });
      afterimagesRef.current = afterimagesRef.current
        .map((ai) => ({ ...ai, alpha: ai.alpha - dt * 2.4 }))
        .filter((ai) => ai.alpha > 0.03);
      popupsRef.current = popupsRef.current
        .map((p) => ({ ...p, y: p.y - 26 * dt, life: p.life - 1.25 * dt }))
        .filter((p) => p.life > 0);

      // ---- Render Canvas ----
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          // Cyber-Dojo Arena Floor with subtle radial spotlight
          const arenaGrad = ctx.createRadialGradient(
            ARENA_W / 2,
            ARENA_H / 2,
            25,
            ARENA_W / 2,
            ARENA_H / 2,
            ARENA_H * 0.72
          );
          arenaGrad.addColorStop(0, '#17223B');
          arenaGrad.addColorStop(1, '#090E1C');
          ctx.fillStyle = arenaGrad;
          ctx.fillRect(0, 0, ARENA_W, ARENA_H);

          // Shrinking danger zone outside laser boundary
          ctx.fillStyle = 'rgba(225, 29, 72, 0.24)';
          ctx.fillRect(0, 0, ARENA_W, safeTop);
          ctx.fillRect(0, safeBottom, ARENA_W, ARENA_H - safeBottom);
          ctx.fillRect(0, safeTop, safeLeft, safeBottom - safeTop);
          ctx.fillRect(safeRight, safeTop, ARENA_W - safeRight, safeBottom - safeTop);

          // Concentric tactical radar rings & floor grid
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
          ctx.lineWidth = 1.5;
          for (const r of [60, 115, 170]) {
            ctx.beginPath();
            ctx.arc(ARENA_W / 2, ARENA_H / 2, r, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
          ctx.lineWidth = 1;
          for (let x = 40; x < ARENA_W; x += 40) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, ARENA_H);
            ctx.stroke();
          }
          for (let y = 40; y < ARENA_H; y += 40) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(ARENA_W, y);
            ctx.stroke();
          }

          // Safe laser ring border
          ctx.strokeStyle = '#F43F5E';
          ctx.lineWidth = 3;
          ctx.strokeRect(safeLeft, safeTop, safeRight - safeLeft, safeBottom - safeTop);

          // Dash afterimages
          for (const ai of afterimagesRef.current) {
            ctx.save();
            ctx.globalAlpha = ai.alpha;
            ctx.fillStyle = ai.color;
            ctx.beginPath();
            ctx.arc(ai.x, ai.y, PLAYER_RADIUS * 0.85, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Fighters
          for (const f of fightersRef.current) {
            if (!f.alive) continue;
            const ap = arcadePlayers.find((p) => p.id === f.playerId);
            if (!ap) continue;
            const theme = ARCADE_COLORS[ap.colorId];
            const joy = joyVecRef.current[f.playerId];

            ctx.save();
            ctx.translate(f.x, f.y);

            // Ground shadow
            ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
            ctx.beginPath();
            ctx.arc(2, 4, PLAYER_RADIUS + 1, 0, Math.PI * 2);
            ctx.fill();

            // Visual Dash-Strike Cooldown Ring around fighter after releasing
            if (f.dashCooldownUntil > now) {
              const frac = Math.max(0, Math.min(1, (f.dashCooldownUntil - now) / DASH_COOLDOWN_MS));
              ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(0, 0, PLAYER_RADIUS + 7, 0, Math.PI * 2);
              ctx.stroke();

              ctx.strokeStyle = '#FACC15';
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.arc(0, 0, PLAYER_RADIUS + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
              ctx.stroke();
            }

            ctx.rotate(f.angle);

            // Subtle directional aim arrow/sight while dragging
            if (joy && joy.active && joy.pull >= 0.18) {
              const sightStart = PLAYER_RADIUS + 10;
              const sightEnd = sightStart + 18 + joy.pull * 20;
              ctx.save();
              ctx.strokeStyle = 'rgba(254, 240, 138, 0.8)';
              ctx.lineWidth = 2.4;
              ctx.setLineDash([4, 4]);
              ctx.beginPath();
              ctx.moveTo(sightStart, 0);
              ctx.lineTo(sightEnd, 0);
              ctx.stroke();
              ctx.setLineDash([]);

              ctx.fillStyle = '#FEF08A';
              ctx.beginPath();
              ctx.moveTo(sightEnd + 6, 0);
              ctx.lineTo(sightEnd - 2, -4.5);
              ctx.lineTo(sightEnd - 2, 4.5);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }

            // Dash energy cone
            if (now < f.dashUntil) {
              ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
              ctx.beginPath();
              ctx.moveTo(10, 0);
              ctx.lineTo(44, -19);
              ctx.lineTo(44, 19);
              ctx.closePath();
              ctx.fill();
            }

            // Fighter body with metallic collar + tactical visor
            ctx.fillStyle = theme.hex;
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(0, 0, PLAYER_RADIUS, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Helmet visor slit
            ctx.fillStyle = '#0F172A';
            ctx.beginPath();
            ctx.roundRect(4, -7, 7, 14, 3.5);
            ctx.fill();
            ctx.fillStyle = '#38BDF8';
            ctx.fillRect(6, -5, 3.5, 10);

            // Shock boxing glove / striker
            ctx.fillStyle = '#FEF08A';
            ctx.strokeStyle = '#B45309';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(PLAYER_RADIUS + 4, 0, 6.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            // Name tag
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 11px Cairo, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(ap.name.slice(0, 6), f.x, f.y - PLAYER_RADIUS - 8);
          }

          // KO Particles
          for (const pt of particlesRef.current) {
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
            ctx.fill();
          }

          // Pitch Darkness Shroud unless lights ON or flicker or global KO flash
          if (!isLightsOn && !isMidFlicker && !globalFlash) {
            if (!darkCanvasRef.current) {
              const c = document.createElement('canvas');
              c.width = ARENA_W;
              c.height = ARENA_H;
              darkCanvasRef.current = c;
            }
            const darkCanvas = darkCanvasRef.current;
            const dctx = darkCanvas.getContext('2d');
            if (dctx) {
              dctx.globalCompositeOperation = 'source-over';
              dctx.clearRect(0, 0, ARENA_W, ARENA_H);
              dctx.fillStyle = '#05070E';
              dctx.fillRect(0, 0, ARENA_W, ARENA_H);
              dctx.globalCompositeOperation = 'destination-out';

              // Spotlight punches around dashing attackers
              for (const f of fightersRef.current) {
                if (now < f.spotlightUntil) {
                  const g = dctx.createRadialGradient(f.x, f.y, 12, f.x, f.y, 105);
                  g.addColorStop(0, 'rgba(0,0,0,1)');
                  g.addColorStop(1, 'rgba(0,0,0,0)');
                  dctx.fillStyle = g;
                  dctx.beginPath();
                  dctx.arc(f.x, f.y, 105, 0, Math.PI * 2);
                  dctx.fill();
                }
              }
              ctx.drawImage(darkCanvas, 0, 0);
            }
          }

          // Always render shrinking red laser fence & pulsing corner emitters ON TOP of darkness!
          ctx.save();
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.62)';
          ctx.shadowColor = '#F43F5E';
          ctx.shadowBlur = 10;
          ctx.lineWidth = 2.5;
          ctx.strokeRect(safeLeft, safeTop, safeRight - safeLeft, safeBottom - safeTop);
          ctx.fillStyle = '#FDA4AF';
          for (const [cx, cy] of [
            [safeLeft, safeTop],
            [safeRight, safeTop],
            [safeLeft, safeBottom],
            [safeRight, safeBottom],
          ]) {
            ctx.beginPath();
            ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();

          for (const rp of ripplesRef.current) {
            ctx.save();
            ctx.globalAlpha = rp.alpha;
            ctx.strokeStyle = rp.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          for (const pop of popupsRef.current) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, pop.life);
            ctx.font = '900 16px Cairo, sans-serif';
            ctx.textAlign = 'center';
            ctx.strokeStyle = '#090E1C';
            ctx.lineWidth = 4;
            ctx.strokeText(pop.text, pop.x, pop.y);
            ctx.fillStyle = pop.color;
            ctx.fillText(pop.text, pop.x, pop.y);
            ctx.restore();
          }

          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [arcadePlayers, finishRound, phase]);

  if (phase === 'SETUP') {
    return (
      <ArcadePreGameSetup
        title="الضرب العمياني 🌑"
        subtitle="ثانيتين نور و5 ثواني ضلمة كحل! اسحب الجويستيك للتصويب وسيب صباعك للضربة القاضية!"
        players={arcadePlayers}
        accentBgClass="bg-gradient-to-br from-[#0F172A] via-[#312E81] to-[#BE123C]"
        icon={<EyeOff className="w-14 h-14 text-amber-300" />}
        roundOptions={[3, 5, 7]}
        defaultRounds={3}
        onEditPlayers={onEditPlayers}
        customConfigSlot={
          players.length > 6 ? (
            <div className="pt-3 border-t border-[#F1E8DA] dark:border-[#334155]">
              <div className="text-xs font-extrabold text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-1.5 mb-2">
                <Users className="w-4 h-4 text-[#8B5CF6]" />
                <span>اختر من 2 إلى 6 مقاتلين ({formatNumber(selectedIds.length)}/6):</span>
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
                          ? 'bg-[#6366F1] text-white border-[#A5B4FC]'
                          : 'bg-white dark:bg-[#0F172A] text-[#64748B] border-[#E7DEC8] dark:border-[#334155]'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : undefined
        }
        onStartSeries={(rounds) => {
          setTotalRounds(rounds);
          setCurrentRound(1);
          const init: Record<string, number> = {};
          arcadePlayers.forEach((p) => {
            init[p.id] = 0;
          });
          seriesScoresRef.current = init;
          setSeriesScores(init);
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
      <div className="min-h-[100dvh] w-full flex flex-col justify-center">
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

  const topGroup = arcadePlayers.filter((_, idx) => idx % 2 === 1);
  const bottomGroup = arcadePlayers.filter((_, idx) => idx % 2 === 0);

  return (
    <div
      ref={wrapperRef}
      dir="rtl"
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none', userSelect: 'none' }}
      className="fixed inset-0 z-20 bg-[#05070E] text-white flex flex-col justify-between p-2 overflow-hidden select-none"
    >
      <ArcadeFloatingHud
        stageLabel={`الضرب العمياني · ج ${formatNumber(currentRound)}/${formatNumber(totalRounds)}`}
        muted={muted}
        onRequestExit={() => setShowExitConfirm(true)}
      />

      {/* Top Fighters Row */}
      <div className="w-full flex items-start justify-around gap-1.5 pt-9 z-10 pointer-events-none">
        {topGroup.map((p) => (
          <div key={p.id} className="pointer-events-auto">
            <StealthController
              player={p}
              inverted={arcadePlayers.length === 2}
              onMove={(dx, dy, active, pull) => {
                joyVecRef.current[p.id] = { dx, dy, active, pull };
              }}
              onStrike={() => {
                strikeQueueRef.current[p.id] = true;
              }}
            />
          </div>
        ))}
      </div>

      {/* Status + Arena */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-1 my-1">
        <div className="flex items-center gap-2 text-xs font-black text-amber-300 px-3 py-0.5 rounded-full bg-slate-900/80 border border-white/15">
          <span>{lightStatusLabel}</span>
          <span className="text-white/40">·</span>
          <span className="tabular-nums text-emerald-300">
            باقي {formatNumber(aliveCountUi)}
          </span>
        </div>

        <div className="relative w-full max-w-[700px] aspect-[720/540] max-h-full rounded-2xl overflow-hidden border-2 border-rose-500/40 shadow-2xl">
          <canvas ref={canvasRef} width={ARENA_W} height={ARENA_H} className="w-full h-full block" />
        </div>
      </div>

      {/* Bottom Fighters Row */}
      <div className="w-full flex items-end justify-around gap-1.5 pb-1 z-10 pointer-events-none">
        {bottomGroup.map((p) => (
          <div key={p.id} className="pointer-events-auto">
            <StealthController
              player={p}
              onMove={(dx, dy, active, pull) => {
                joyVecRef.current[p.id] = { dx, dy, active, pull };
              }}
              onStrike={() => {
                strikeQueueRef.current[p.id] = true;
              }}
            />
          </div>
        ))}
      </div>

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
        message="القتال في الظلام شغال! لو خرجت هتخسر الجولة الحالية."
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

interface StealthControllerProps {
  player: ArcadePlayer;
  inverted?: boolean;
  onMove: (dx: number, dy: number, active: boolean, pull: number) => void;
  onStrike: () => void;
}

const StealthController: React.FC<StealthControllerProps> = ({
  player,
  inverted = false,
  onMove,
  onStrike,
}) => {
  const theme = ARCADE_COLORS[player.colorId];
  const stickRef = useRef<HTMLDivElement>(null);
  const knobElRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const maxPullRef = useRef<number>(0);
  const rectCacheRef = useRef<{ cx: number; cy: number; maxR: number } | null>(null);

  const applyKnobDom = (x: number, y: number, active: boolean) => {
    const knobEl = knobElRef.current;
    if (knobEl) {
      knobEl.style.transition = active ? 'none' : 'transform 150ms ease';
      knobEl.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${active ? 1.08 : 1})`;
    }
    const baseEl = stickRef.current;
    if (baseEl) {
      baseEl.style.backgroundColor = active
        ? 'rgba(15, 23, 42, 0.9)'
        : 'rgba(2, 6, 23, 0.75)';
    }
  };

  const updateStick = (clientX: number, clientY: number) => {
    let cached = rectCacheRef.current;
    if (!cached) {
      const el = stickRef.current;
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

  const releaseStick = (shouldStrike: boolean, el?: HTMLDivElement | null, pid?: number) => {
    if (shouldStrike && maxPullRef.current >= 0.24) {
      onStrike();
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
      <div
        ref={stickRef}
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
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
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
        className="relative w-[78px] h-[78px] rounded-full border-[3px] shadow-[0_4px_0_rgba(0,0,0,0.4)] flex items-center justify-center shrink-0 transition-colors"
      >
        <span
          style={{ backgroundColor: theme.hex, color: theme.textOnColor }}
          className={`pointer-events-none absolute px-2 py-0.5 rounded-full border border-white/50 text-[10px] font-black whitespace-nowrap max-w-[78px] truncate shadow ${
            inverted ? '-bottom-3.5 rotate-180' : '-top-3.5'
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
          className="w-8 h-8 rounded-full border-[2.5px] border-white shadow-md pointer-events-none"
        />
      </div>
    </div>
  );
};
