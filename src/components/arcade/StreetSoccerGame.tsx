import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Flame, Timer, Trophy, Zap } from 'lucide-react';
import { useGoHome } from '../../contexts/NavigationContext';
import { useArcadeTouchLock } from '../../hooks/useArcadeTouchLock';
import { mapScreenDeltaToLandscape, useForceLandscape } from '../../hooks/useForceLandscape';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import {
  ARCADE_COLORS,
  ArcadeDelta,
  ArcadePlayer,
  CornerSlot,
  getCornerPlacements,
} from '../../types/arcade';
import { recordArcadeWin, recordSoccerGoal } from '../../utils/sessionStats';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { ConfirmModal } from '../ConfirmModal';
import { HomeLogoBadge } from '../HomeLogoBadge';
import { ArcadeFloatingHud } from './ArcadeFloatingHud';
import { ArcadeLeaderboardScreen } from './ArcadeLeaderboardScreen';
import { ArcadePreGameSetup } from './ArcadePreGameSetup';
import { ArcadeWinnerSpotlight } from './ArcadeWinnerSpotlight';

interface StreetSoccerGameProps {
  players: ArcadePlayer[];
  onApplyDeltas: (deltas: ArcadeDelta[]) => void;
  onExitToArcadeHub: () => void;
  onTournamentFinish?: (deltas: ArcadeDelta[]) => void;
}

type MatchPhase =
  | 'SETUP'
  | 'COUNTDOWN'
  | 'PLAYING'
  | 'WINNER_SPOTLIGHT'
  | 'LEADERBOARD';

type StreetPowerType = 'fire_shot' | 'goal_resize' | 'freeze_opp' | 'turbo_boost';

interface StreetPlayerEntity {
  playerIdx: number;
  teamIdx: 0 | 1;
  slot: CornerSlot;
  isTop: boolean;
  name: string;
  hex: string;
  darkHex: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  dashUntil: number;
  dashVx: number;
  dashVy: number;
  dashCooldownUntil: number;
  stunCooldownUntil: number;
  frozenUntil: number;
  fireUntil: number;
  turboUntil: number;
}

interface StreetBall {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  possessorIdx: number | null;
  lastTouchIdx: number | null;
  spin: number;
  isFire: boolean;
  goalLocked: boolean;
  visible: boolean;
  stuckMs: number;
}

interface StreetPowerCrate {
  id: number;
  type: StreetPowerType;
  x: number;
  y: number;
  spawnedAt: number;
}

interface StreetBumper {
  x: number;
  y: number;
  r: number;
}

interface StreetSpringPad {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  normalY: 1 | -1;
}

interface ActivePowerHudItem {
  key: string;
  emoji: string;
  label: string;
  secLeft: number;
  color: string;
}

interface StreetParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface FloatingBanner {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface JoystickState {
  dx: number;
  dy: number;
  kx: number;
  ky: number;
  active: boolean;
  lastValidDx: number;
  lastValidDy: number;
  lastValidPull: number;
}

interface StreetPitchBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
  goalDepth: number;
  baseGoalHalfH: number;
  leftGoalHalfH: number;
  rightGoalHalfH: number;
}

const JOYSTICK_MAX_R = 36;
const PLAYER_R = 15;
const BALL_R = 10.5;
const POST_R = 5.5;
const CRATE_R = 15;
const RUN_SPEED = 205;
const DASH_SPEED = 470;
const DEFAULT_MATCH_SECONDS = 75;
const DEFAULT_TARGET_GOALS = 3;

const TEAM_LABELS = {
  0: { name: 'فريق اليسار', fallbackHex: '#38bdf8' },
  1: { name: 'فريق اليمين', fallbackHex: '#f97316' },
} as const;

const SLOT_CORNER_POS: Record<CornerSlot, string> = {
  'top-left': 'top-4 left-4',
  'top-right': 'top-4 right-4',
  'bottom-left': 'bottom-4 left-4',
  'bottom-right': 'bottom-4 right-4',
};

const POWER_META: Record<
  StreetPowerType,
  { emoji: string; label: string; color: string; bg: string }
> = {
  fire_shot: {
    emoji: '🔥',
    label: 'شوتة نار!',
    color: '#F97316',
    bg: '#EA580C',
  },
  goal_resize: {
    emoji: '🥅',
    label: 'تكبير الجون!',
    color: '#22C55E',
    bg: '#16A34A',
  },
  freeze_opp: {
    emoji: '❄️',
    label: 'تجميد الخصم!',
    color: '#38BDF8',
    bg: '#0284C7',
  },
  turbo_boost: {
    emoji: '⚡',
    label: 'سرعة توربو!',
    color: '#FACC15',
    bg: '#CA8A04',
  },
};

function getStreetPitchBounds(
  w: number,
  h: number,
  wideLeftGoal: boolean,
  wideRightGoal: boolean
): StreetPitchBounds {
  const goalDepth = Math.max(22, Math.min(28, w * 0.036));
  const padX = goalDepth + 14;
  const padY = Math.max(30, Math.min(52, h * 0.095));
  const pitchH = Math.max(180, h - padY * 2);
  const baseGoalHalfH = Math.max(28, Math.min(58, pitchH * 0.145));
  const maxHalf = pitchH * 0.34;
  return {
    left: padX,
    right: w - padX,
    top: padY,
    bottom: h - padY,
    goalDepth,
    baseGoalHalfH,
    leftGoalHalfH: wideLeftGoal ? Math.min(maxHalf, baseGoalHalfH * 1.55) : baseGoalHalfH,
    rightGoalHalfH: wideRightGoal ? Math.min(maxHalf, baseGoalHalfH * 1.55) : baseGoalHalfH,
  };
}

function getStreetBumpers(pb: StreetPitchBounds): StreetBumper[] {
  const cx = (pb.left + pb.right) / 2;
  const cy = (pb.top + pb.bottom) / 2;
  const pitchH = pb.bottom - pb.top;
  const r = Math.max(12, Math.min(17, pitchH * 0.048));
  const offsetY = Math.max(62, pitchH * 0.31);
  return [
    { x: cx, y: cy - offsetY, r },
    { x: cx, y: cy + offsetY, r },
  ];
}

function getStreetSpringPads(pb: StreetPitchBounds): StreetSpringPad[] {
  const cx = (pb.left + pb.right) / 2;
  const padW = Math.max(66, Math.min(96, (pb.right - pb.left) * 0.14));
  const padH = 11;
  return [
    { id: 'top', x: cx, y: pb.top + padH / 2, w: padW, h: padH, normalY: 1 },
    { id: 'bottom', x: cx, y: pb.bottom - padH / 2, w: padW, h: padH, normalY: -1 },
  ];
}

const POWER_DURATIONS_MS: Record<StreetPowerType, number> = {
  fire_shot: 8000,
  goal_resize: 8000,
  freeze_opp: 2800,
  turbo_boost: 7000,
};

function drawStreetPlayer(
  ctx: CanvasRenderingContext2D,
  p: StreetPlayerEntity,
  hasBall: boolean,
  aimDx: number,
  aimDy: number,
  aimMag: number,
  now: number,
  teamHex: string
) {
  const isDashing = p.dashUntil > now;
  const isFrozen = p.frozenUntil > now;
  const isStunned = p.stunCooldownUntil > now && !hasBall;
  const hasFire = p.fireUntil > now;
  const hasTurbo = p.turboUntil > now;

  // Neon aim/slingshot guide arrow while holding joystick
  if (aimMag > 0.22 && !isFrozen) {
    const len = hasBall ? 28 + aimMag * 40 : 20 + aimMag * 22;
    const tx = p.x + aimDx * len;
    const ty = p.y + aimDy * len;

    ctx.save();
    ctx.strokeStyle = hasBall
      ? hasFire
        ? '#F97316'
        : '#FACC15'
      : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = hasBall ? 3.5 : 2;
    ctx.setLineDash(hasBall ? [6, 4] : [4, 4]);
    ctx.beginPath();
    ctx.moveTo(p.x + aimDx * (PLAYER_R + 4), p.y + aimDy * (PLAYER_R + 4));
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrowhead
    const ang = Math.atan2(aimDy, aimDx);
    ctx.fillStyle = hasBall ? (hasFire ? '#F97316' : '#FACC15') : 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.moveTo(tx + Math.cos(ang) * 7, ty + Math.sin(ang) * 7);
    ctx.lineTo(tx + Math.cos(ang + 2.4) * 7, ty + Math.sin(ang + 2.4) * 7);
    ctx.lineTo(tx + Math.cos(ang - 2.4) * 7, ty + Math.sin(ang - 2.4) * 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);

  // Fire / Turbo aura
  if (hasFire || hasTurbo) {
    ctx.strokeStyle = hasFire ? 'rgba(249, 115, 22, 0.85)' : 'rgba(250, 204, 21, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER_R + 8.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Team ring
  ctx.strokeStyle = isFrozen ? '#38BDF8' : teamHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_R + 4.5, 0, Math.PI * 2);
  ctx.stroke();

  // Drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(-1, 3, isDashing ? 18 : 13.5, 12.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dashing neon streaks
  if (isDashing) {
    ctx.fillStyle = teamHex;
    ctx.beginPath();
    ctx.roundRect(-20, -6, 12, 12, 4);
    ctx.fill();
  }

  // Street jersey body
  ctx.fillStyle = isFrozen ? '#BAE6FD' : p.hex;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, isDashing ? 16 : 12.5, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Street headband / cap detail
  ctx.fillStyle = isStunned ? '#CBD5E1' : p.darkHex;
  ctx.beginPath();
  ctx.arc(2, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eyes
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(6.5, -3, 2, 0, Math.PI * 2);
  ctx.arc(6.5, 3, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Ice block overlay
  if (isFrozen) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-PLAYER_R - 4, -PLAYER_R - 4, (PLAYER_R + 4) * 2, (PLAYER_R + 4) * 2, 7);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Player name tag
  ctx.save();
  ctx.font = '900 10px Cairo, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  const tagText = hasFire
    ? `🔥 ${p.name}`
    : hasTurbo
      ? `⚡ ${p.name}`
      : isFrozen
        ? `❄️ ${p.name}`
        : p.name;
  ctx.strokeText(tagText, p.x, p.y - PLAYER_R - 11);
  ctx.fillStyle = hasBall ? '#FACC15' : '#F8FAFC';
  ctx.fillText(tagText, p.x, p.y - PLAYER_R - 11);
  ctx.restore();
}

function drawStreetBall(ctx: CanvasRenderingContext2D, b: StreetBall, now: number) {
  if (!b.visible) return;
  ctx.save();
  ctx.translate(b.x, b.y);

  // Fire glow
  if (b.isFire) {
    const pulse = 1 + Math.sin(now * 0.025) * 0.14;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.36)';
    ctx.beginPath();
    ctx.arc(0, 0, BALL_R * 1.75 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(2, 4, BALL_R, BALL_R * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(b.spin);

  // Street graffiti ball (high contrast neon yellow/white panels)
  ctx.fillStyle = b.isFire ? '#FEF08A' : '#F8FAFC';
  ctx.strokeStyle = b.isFire ? '#EA580C' : '#0F172A';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = b.isFire ? '#DC2626' : '#0F172A';
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const ang = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * 7.2, Math.sin(ang) * 7.2, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export const StreetSoccerGame: React.FC<StreetSoccerGameProps> = ({
  players,
  onApplyDeltas,
  onExitToArcadeHub,
  onTournamentFinish,
}) => {
  const goHome = useGoHome();
  const [phase, setPhase] = useState<MatchPhase>('SETUP');
  const [totalRounds, setTotalRounds] = useState<number>(3);
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [matchSeconds, setMatchSeconds] = useState<number>(DEFAULT_MATCH_SECONDS);
  const [targetGoals, setTargetGoals] = useState<number>(DEFAULT_TARGET_GOALS);

  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [secondsLeft, setSecondsLeft] = useState<number>(DEFAULT_MATCH_SECONDS);
  const [isDoublePoints, setIsDoublePoints] = useState<boolean>(false);
  const [isGoldenGoal, setIsGoldenGoal] = useState<boolean>(false);
  const [seriesScores, setSeriesScores] = useState<Record<string, number>>({});
  const [roundWins, setRoundWins] = useState<[number, number]>([0, 0]);
  const [scoreboardText, setScoreboardText] = useState<string>('0 - 0');
  const [goalBanner, setGoalBanner] = useState<{
    teamIdx: 0 | 1;
    scorerName: string | null;
    points: number;
  } | null>(null);
  const [activePowerNotice, setActivePowerNotice] = useState<string | null>(null);
  const [activePowerHud, setActivePowerHud] = useState<ActivePowerHudItem[]>([]);
  const [muted, setMuted] = useState<boolean>(() => soundManager.isMuted());
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);

  const isRoundActive = phase === 'COUNTDOWN' || phase === 'PLAYING';
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const { isRotatedPortrait } = useForceLandscape(isRoundActive);
  useArcadeTouchLock(isRoundActive, arenaRef);
  useNavigationGuard(isRoundActive, () => setShowExitConfirm(true));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const entitiesRef = useRef<StreetPlayerEntity[]>([]);
  const ballsRef = useRef<StreetBall[]>([]);
  const cratesRef = useRef<StreetPowerCrate[]>([]);
  const particlesRef = useRef<StreetParticle[]>([]);
  const bannersRef = useRef<FloatingBanner[]>([]);

  const scoresRef = useRef<[number, number]>([0, 0]);
  const roundWinsRef = useRef<[number, number]>([0, 0]);
  const matchEndLockRef = useRef<boolean>(false);
  const kickoffPendingRef = useRef<boolean>(false);
  const kickoffTimerRef = useRef<number | null>(null);
  const goalBannerTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const powerNoticeTimerRef = useRef<number | null>(null);

  const wideLeftUntilRef = useRef<number>(0);
  const wideRightUntilRef = useRef<number>(0);
  const springBounceAtRef = useRef<Record<string, number>>({});
  const lastHudSyncMsRef = useRef<number>(0);
  const lastHudKeyRef = useRef<string>('');
  const nextCrateAtRef = useRef<number>(0);
  const nextCrateIdRef = useRef<number>(1);

  const joysRef = useRef<Record<number, JoystickState>>({});
  const joyRectCacheRef = useRef<Record<number, DOMRect>>({});
  const joyRingRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const joyKnobRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const pointerToPlayerRef = useRef<Map<number, number>>(new Map());
  const tapGuardRef = useRef<Map<number, { startMs: number; maxPull: number }>>(new Map());

  const cornerDefs = React.useMemo(
    () =>
      getCornerPlacements(players.length).map((placement) => ({
        ...placement,
        teamIdx: (placement.slot.includes('left') ? 0 : 1) as 0 | 1,
      })),
    [players.length]
  );

  const teamThemes = React.useMemo(() => {
    const leftPlayer = players.find((_, i) => cornerDefs[i]?.teamIdx === 0);
    const rightPlayer = players.find((_, i) => cornerDefs[i]?.teamIdx === 1);
    return {
      left: {
        name: TEAM_LABELS[0].name,
        hex: leftPlayer ? ARCADE_COLORS[leftPlayer.colorId].hex : TEAM_LABELS[0].fallbackHex,
      },
      right: {
        name: TEAM_LABELS[1].name,
        hex: rightPlayer ? ARCADE_COLORS[rightPlayer.colorId].hex : TEAM_LABELS[1].fallbackHex,
      },
    };
  }, [players, cornerDefs]);

  useEffect(() => {
    return soundManager.subscribe(setMuted);
  }, []);

  useEffect(() => {
    if (isRoundActive) {
      soundManager.startMusic('arcade');
    } else {
      soundManager.stopMusic();
    }
    return () => soundManager.stopMusic();
  }, [isRoundActive]);

  useEffect(() => {
    return () => {
      if (kickoffTimerRef.current) window.clearTimeout(kickoffTimerRef.current);
      if (goalBannerTimerRef.current) window.clearTimeout(goalBannerTimerRef.current);
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
      if (powerNoticeTimerRef.current) window.clearTimeout(powerNoticeTimerRef.current);
    };
  }, []);

  const applyJoyDom = useCallback(
    (pIdx: number, kx: number, ky: number, active: boolean) => {
      const knob = joyKnobRefs.current[pIdx];
      const ring = joyRingRefs.current[pIdx];
      if (knob) {
        knob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0) scale(${
          active ? 1.1 : 1
        })`;
      }
      if (ring) {
        ring.style.backgroundColor = active
          ? 'rgba(15, 23, 42, 0.8)'
          : 'rgba(15, 23, 42, 0.52)';
      }
    },
    []
  );

  const showPowerToast = useCallback((msg: string) => {
    setActivePowerNotice(msg);
    if (powerNoticeTimerRef.current) window.clearTimeout(powerNoticeTimerRef.current);
    powerNoticeTimerRef.current = window.setTimeout(() => {
      setActivePowerNotice(null);
    }, 2200);
  }, []);

  const resetPositions = useCallback(
    (w: number, h: number, keepExtras: boolean) => {
      const pb = getStreetPitchBounds(w, h, false, false);
      const cx = (pb.left + pb.right) / 2;
      const cy = (pb.top + pb.bottom) / 2;
      const pitchW = pb.right - pb.left;
      const pitchH = pb.bottom - pb.top;

      entitiesRef.current.forEach((p) => {
        const sameTeamPlayers = entitiesRef.current.filter((e) => e.teamIdx === p.teamIdx);
        const idxInTeam = sameTeamPlayers.findIndex((e) => e.playerIdx === p.playerIdx);
        const yOff =
          sameTeamPlayers.length === 1 ? 0 : idxInTeam === 0 ? -pitchH * 0.22 : pitchH * 0.22;
        p.x = p.teamIdx === 0 ? pb.left + pitchW * 0.24 : pb.right - pitchW * 0.24;
        p.y = cy + yOff;
        p.vx = 0;
        p.vy = 0;
        p.angle = p.teamIdx === 0 ? 0 : Math.PI;
        p.dashUntil = 0;
        p.dashVx = 0;
        p.dashVy = 0;
        p.stunCooldownUntil = 0;
        p.frozenUntil = 0;
        p.fireUntil = 0;
        p.turboUntil = 0;
      });

      wideLeftUntilRef.current = 0;
      wideRightUntilRef.current = 0;
      lastHudKeyRef.current = '';
      setActivePowerHud([]);

      ballsRef.current = [
        {
          id: 0,
          x: cx,
          y: cy,
          vx: 0,
          vy: 0,
          possessorIdx: null,
          lastTouchIdx: null,
          spin: 0,
          isFire: false,
          goalLocked: false,
          visible: true,
          stuckMs: 0,
        },
      ];
      void keepExtras;
    },
    []
  );

  const initMatch = useCallback(
    (w: number, h: number) => {
      const pb = getStreetPitchBounds(w, h, false, false);
      const cx = (pb.left + pb.right) / 2;
      const cy = (pb.top + pb.bottom) / 2;
      const pitchW = pb.right - pb.left;
      const pitchH = pb.bottom - pb.top;

      entitiesRef.current = players.map((p, idx) => {
        const def = cornerDefs[idx];
        const theme = ARCADE_COLORS[p.colorId];
        const teamPlayers = cornerDefs.filter((c) => c.teamIdx === def.teamIdx);
        const idxInTeam = cornerDefs
          .slice(0, idx + 1)
          .filter((c) => c.teamIdx === def.teamIdx).length - 1;
        const yOff = teamPlayers.length === 1 ? 0 : idxInTeam === 0 ? -pitchH * 0.22 : pitchH * 0.22;

        return {
          playerIdx: idx,
          teamIdx: def.teamIdx,
          slot: def.slot,
          isTop: def.isTop,
          name: p.name,
          hex: theme.hex,
          darkHex: theme.darkHex,
          x: def.teamIdx === 0 ? pb.left + pitchW * 0.24 : pb.right - pitchW * 0.24,
          y: cy + yOff,
          vx: 0,
          vy: 0,
          angle: def.teamIdx === 0 ? 0 : Math.PI,
          dashUntil: 0,
          dashVx: 0,
          dashVy: 0,
          dashCooldownUntil: 0,
          stunCooldownUntil: 0,
          frozenUntil: 0,
          fireUntil: 0,
          turboUntil: 0,
        };
      });

      ballsRef.current = [
        {
          id: 0,
          x: cx,
          y: cy,
          vx: 0,
          vy: 0,
          possessorIdx: null,
          lastTouchIdx: null,
          spin: 0,
          isFire: false,
          goalLocked: false,
          visible: true,
          stuckMs: 0,
        },
      ];
      cratesRef.current = [];
      particlesRef.current = [];
      bannersRef.current = [];
      scoresRef.current = [0, 0];
      matchEndLockRef.current = false;
      kickoffPendingRef.current = false;
      wideLeftUntilRef.current = 0;
      wideRightUntilRef.current = 0;
      springBounceAtRef.current = {};
      nextCrateAtRef.current = performance.now() + 5500;
      setScoreboardText('0 - 0');
      setGoalBanner(null);
      setActivePowerNotice(null);
      setActivePowerHud([]);
      setSecondsLeft(matchSeconds);
      setIsDoublePoints(false);
      setIsGoldenGoal(false);

      const nextJoys: Record<number, JoystickState> = {};
      players.forEach((_, idx) => {
        nextJoys[idx] = {
          dx: 0,
          dy: 0,
          kx: 0,
          ky: 0,
          active: false,
          lastValidDx: 0,
          lastValidDy: 0,
          lastValidPull: 0,
        };
        applyJoyDom(idx, 0, 0, false);
      });
      joysRef.current = nextJoys;
    },
    [players, cornerDefs, matchSeconds, applyJoyDom]
  );

  // Sync canvas dimensions
  useEffect(() => {
    if (!isRoundActive) return;
    const syncSize = () => {
      const canvas = canvasRef.current;
      const arena = arenaRef.current;
      if (!canvas || !arena) return;
      const rect = arena.getBoundingClientRect();
      const w = Math.max(320, Math.round(isRotatedPortrait ? rect.height : rect.width));
      const h = Math.max(240, Math.round(isRotatedPortrait ? rect.width : rect.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (entitiesRef.current.length === 0) {
        initMatch(w, h);
      }
    };
    syncSize();
    const raf = requestAnimationFrame(syncSize);
    window.addEventListener('resize', syncSize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncSize);
    };
  }, [isRoundActive, isRotatedPortrait, initMatch]);

  // Countdown tick
  useEffect(() => {
    if (phase !== 'COUNTDOWN') return;
    const canvas = canvasRef.current;
    if (canvas && canvas.width > 0) {
      initMatch(canvas.width, canvas.height);
    }
    setCountdownNum(3);
    soundManager.play('tick');

    let c = 3;
    const iv = window.setInterval(() => {
      c -= 1;
      if (c > 0) {
        setCountdownNum(c);
        soundManager.play('tick');
      } else {
        window.clearInterval(iv);
        soundManager.play('next');
        setPhase('PLAYING');
      }
    }, 650);

    return () => window.clearInterval(iv);
  }, [phase, initMatch]);

  const finishMatch = useCallback(() => {
    if (matchEndLockRef.current) return;
    matchEndLockRef.current = true;
    if (kickoffTimerRef.current) {
      window.clearTimeout(kickoffTimerRef.current);
      kickoffTimerRef.current = null;
    }

    const s0 = scoresRef.current[0];
    const s1 = scoresRef.current[1];
    const winningTeam: 0 | 1 | null = s0 > s1 ? 0 : s1 > s0 ? 1 : null;

    if (winningTeam !== null) {
      roundWinsRef.current[winningTeam] += 1;
      setRoundWins([roundWinsRef.current[0], roundWinsRef.current[1]]);
    }

    const roundPts: Record<string, number> = {};
    entitiesRef.current.forEach((e) => {
      const pId = players[e.playerIdx].id;
      roundPts[pId] = winningTeam === e.teamIdx ? 2 : 0;
    });

    const updatedSeries: Record<string, number> = { ...seriesScores };
    players.forEach((p) => {
      updatedSeries[p.id] = (updatedSeries[p.id] ?? 0) + (roundPts[p.id] ?? 0);
    });
    setSeriesScores(updatedSeries);

    soundManager.play('victory');
    triggerHaptic(50);

    finishTimerRef.current = window.setTimeout(() => {
      const neededWins = Math.floor(totalRounds / 2) + 1;
      const someoneClinched =
        roundWinsRef.current[0] >= neededWins || roundWinsRef.current[1] >= neededWins;

      if (currentRound < totalRounds && !someoneClinched) {
        setCurrentRound((r) => r + 1);
        setPhase('COUNTDOWN');
      } else {
        const finalTeamWin: 0 | 1 | null =
          roundWinsRef.current[0] > roundWinsRef.current[1]
            ? 0
            : roundWinsRef.current[1] > roundWinsRef.current[0]
            ? 1
            : null;
        const deltas: ArcadeDelta[] = players.map((p, idx) => {
          const team = cornerDefs[idx]?.teamIdx ?? 0;
          const won = finalTeamWin === team;
          if (won) recordArcadeWin(p.id);
          return {
            playerId: p.id,
            delta: won ? 3 : finalTeamWin === null ? 1 : 0,
            reason: won ? 'بطل كورة الشارع 🔥' : 'مشاركة في كورة الشارع',
          };
        });
        onApplyDeltas(deltas);
        setPhase('WINNER_SPOTLIGHT');
      }
    }, 950);
  }, [
    players,
    seriesScores,
    totalRounds,
    currentRound,
    cornerDefs,
    onApplyDeltas,
  ]);

  // Kick or Dash on release
  const triggerReleaseAction = useCallback(
    (pIdx: number, aimDx: number, aimDy: number, pullFrac: number) => {
      if (phase !== 'PLAYING' || matchEndLockRef.current) return;
      const p = entitiesRef.current[pIdx];
      if (!p) return;
      const now = performance.now();
      if (p.frozenUntil > now) return;

      const heldBall = ballsRef.current.find(
        (b) => b.visible && !b.goalLocked && b.possessorIdx === pIdx
      );

      if (heldBall) {
        // Release-to-kick!
        const hasFire = p.fireUntil > now;
        const speed = (hasFire ? 780 : 520) + pullFrac * (hasFire ? 420 : 380);
        heldBall.possessorIdx = null;
        heldBall.lastTouchIdx = pIdx;
        heldBall.vx = aimDx * speed;
        heldBall.vy = aimDy * speed;
        heldBall.isFire = hasFire;
        p.stunCooldownUntil = now + 220;

        for (let i = 0; i < (hasFire ? 16 : 8); i++) {
          const spread = (Math.random() - 0.5) * 0.9;
          const a = Math.atan2(-aimDy, -aimDx) + spread;
          const sp = 80 + Math.random() * 140;
          particlesRef.current.push({
            x: heldBall.x,
            y: heldBall.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            color: hasFire ? '#F97316' : '#FACC15',
            size: hasFire ? 5 : 3.5,
            life: 0.45,
            maxLife: 0.45,
          });
        }

        soundManager.play(hasFire ? 'powerup' : 'hit');
        triggerHaptic(hasFire ? 30 : 18);
      } else if (now >= p.dashCooldownUntil) {
        // Quick Dash Tackle!
        p.dashUntil = now + 170;
        p.dashCooldownUntil = now + 680;
        p.dashVx = aimDx * DASH_SPEED;
        p.dashVy = aimDy * DASH_SPEED;
        p.angle = Math.atan2(aimDy, aimDx);
        soundManager.play('bounce');
        triggerHaptic(14);
      }
    },
    [phase]
  );

  const handleJoyDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, pIdx: number) => {
      e.preventDefault();
      e.stopPropagation();
      soundManager.unlock();
      if (phase !== 'PLAYING') return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      pointerToPlayerRef.current.set(e.pointerId, pIdx);
      const rect = e.currentTarget.getBoundingClientRect();
      joyRectCacheRef.current[pIdx] = rect;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const { dx: mapDx, dy: mapDy } = mapScreenDeltaToLandscape(
        e.clientX - cx,
        e.clientY - cy,
        isRotatedPortrait
      );
      const dist = Math.hypot(mapDx, mapDy);
      const clamped = Math.min(dist, JOYSTICK_MAX_R);
      const nx = dist > 0 ? mapDx / dist : 0;
      const ny = dist > 0 ? mapDy / dist : 0;
      const pull = clamped / JOYSTICK_MAX_R;
      const kx = nx * clamped;
      const ky = ny * clamped;

      const prev = joysRef.current[pIdx];
      joysRef.current[pIdx] = {
        dx: nx * pull,
        dy: ny * pull,
        kx,
        ky,
        active: true,
        lastValidDx: pull > 0.14 ? nx : prev?.lastValidDx || (cornerDefs[pIdx]?.teamIdx === 0 ? 1 : -1),
        lastValidDy: pull > 0.14 ? ny : prev?.lastValidDy || 0,
        lastValidPull: pull > 0.14 ? pull : 0,
      };
      tapGuardRef.current.set(pIdx, { startMs: performance.now(), maxPull: pull });
      applyJoyDom(pIdx, kx, ky, true);
    },
    [phase, isRotatedPortrait, cornerDefs, applyJoyDom]
  );

  const handleJoyMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const pIdx = pointerToPlayerRef.current.get(e.pointerId);
      if (pIdx === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = joyRectCacheRef.current[pIdx] ?? e.currentTarget.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const { dx: mapDx, dy: mapDy } = mapScreenDeltaToLandscape(
        e.clientX - cx,
        e.clientY - cy,
        isRotatedPortrait
      );
      const dist = Math.hypot(mapDx, mapDy);
      const clamped = Math.min(dist, JOYSTICK_MAX_R);
      const nx = dist > 0 ? mapDx / dist : 0;
      const ny = dist > 0 ? mapDy / dist : 0;
      const pull = clamped / JOYSTICK_MAX_R;
      const kx = nx * clamped;
      const ky = ny * clamped;

      const prev = joysRef.current[pIdx];
      joysRef.current[pIdx] = {
        dx: nx * pull,
        dy: ny * pull,
        kx,
        ky,
        active: true,
        lastValidDx: pull > 0.18 ? nx : prev?.lastValidDx ?? 1,
        lastValidDy: pull > 0.18 ? ny : prev?.lastValidDy ?? 0,
        lastValidPull: pull > 0.18 ? Math.max(pull, prev?.lastValidPull ?? 0) : prev?.lastValidPull ?? 0,
      };
      const tap = tapGuardRef.current.get(pIdx);
      if (tap && pull > tap.maxPull) tap.maxPull = pull;
      applyJoyDom(pIdx, kx, ky, true);
    },
    [isRotatedPortrait, applyJoyDom]
  );

  const handleJoyUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const pIdx = pointerToPlayerRef.current.get(e.pointerId);
      if (pIdx === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      pointerToPlayerRef.current.delete(e.pointerId);
      delete joyRectCacheRef.current[pIdx];

      const joy = joysRef.current[pIdx];
      const tap = tapGuardRef.current.get(pIdx);
      tapGuardRef.current.delete(pIdx);

      if (joy && (joy.lastValidPull >= 0.26 || (tap && tap.maxPull >= 0.26))) {
        triggerReleaseAction(
          pIdx,
          joy.lastValidDx || (cornerDefs[pIdx]?.teamIdx === 0 ? 1 : -1),
          joy.lastValidDy || 0,
          Math.min(1, joy.lastValidPull || tap?.maxPull || 0.45)
        );
      }

      joysRef.current[pIdx] = {
        dx: 0,
        dy: 0,
        kx: 0,
        ky: 0,
        active: false,
        lastValidDx: joy?.lastValidDx ?? 1,
        lastValidDy: joy?.lastValidDy ?? 0,
        lastValidPull: 0,
      };
      applyJoyDom(pIdx, 0, 0, false);
    },
    [cornerDefs, triggerReleaseAction, applyJoyDom]
  );

  // Main physics + canvas loop
  useEffect(() => {
    if (!isRoundActive) return;
    let rafId = 0;
    let lastTime = performance.now();
    let matchStartMs = performance.now();
    let lastShownSec = matchSeconds;
    let lastDouble = false;
    let lastGolden = false;

    const loop = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(loop);
        return;
      }

      const w = canvas.width;
      const h = canvas.height;
      const wideLeft = wideLeftUntilRef.current > now;
      const wideRight = wideRightUntilRef.current > now;
      const pb = getStreetPitchBounds(w, h, wideLeft, wideRight);
      const cx = (pb.left + pb.right) / 2;
      const cy = (pb.top + pb.bottom) / 2;
      const bumpers = getStreetBumpers(pb);
      const springPads = getStreetSpringPads(pb);

      if (phase === 'COUNTDOWN') {
        matchStartMs = now;
      }

      // Timed midfield street barrier (cycles smoothly 3.5s DOWN -> 3.5s UP away from initial kickoff)
      const cycleElapsedSec = Math.max(0, (now - matchStartMs) / 1000);
      const cyclePhase = cycleElapsedSec % 7.0;
      const barrierActive = phase === 'PLAYING' && cyclePhase >= 3.5;
      const barrierProgress = barrierActive
        ? Math.min(1, (cyclePhase - 3.5) / 0.35)
        : Math.max(0, 1 - (cyclePhase % 3.5) / 0.3);
      const barrierHalfH = Math.max(20, Math.min(34, (pb.bottom - pb.top) * 0.12));
      const barrierHalfW = 7;

      if (phase === 'PLAYING' && now - lastHudSyncMsRef.current >= 200) {
        lastHudSyncMsRef.current = now;
        const hudList: ActivePowerHudItem[] = [];
        const maxFire = Math.max(0, ...entitiesRef.current.map((e) => e.fireUntil - now));
        if (maxFire > 0) {
          hudList.push({
            key: 'fire',
            emoji: '🔥',
            label: 'شوتة نار',
            secLeft: Math.ceil(maxFire / 1000),
            color: '#F97316',
          });
        }
        const maxWide = Math.max(0, wideLeftUntilRef.current - now, wideRightUntilRef.current - now);
        if (maxWide > 0) {
          hudList.push({
            key: 'wide',
            emoji: '🥅',
            label: 'جون واسع',
            secLeft: Math.ceil(maxWide / 1000),
            color: '#22C55E',
          });
        }
        const maxFreeze = Math.max(0, ...entitiesRef.current.map((e) => e.frozenUntil - now));
        if (maxFreeze > 0) {
          hudList.push({
            key: 'freeze',
            emoji: '❄️',
            label: 'تجميد',
            secLeft: Math.ceil(maxFreeze / 1000),
            color: '#38BDF8',
          });
        }
        const maxTurbo = Math.max(0, ...entitiesRef.current.map((e) => e.turboUntil - now));
        if (maxTurbo > 0) {
          hudList.push({
            key: 'turbo',
            emoji: '⚡',
            label: 'توربو',
            secLeft: Math.ceil(maxTurbo / 1000),
            color: '#FACC15',
          });
        }
        const hudKey = hudList.map((i) => `${i.key}:${i.secLeft}`).join('|');
        if (hudKey !== lastHudKeyRef.current) {
          lastHudKeyRef.current = hudKey;
          setActivePowerHud(hudList);
        }
      }

      // Remove uncollected crates older than 12s
      cratesRef.current = cratesRef.current.filter((c) => now - c.spawnedAt < 12000);

      // 1. Timer + Double points + Golden goal check
      let doubleActiveNow = false;
      if (phase === 'PLAYING' && !matchEndLockRef.current) {
        const elapsed = (now - matchStartMs) / 1000;
        const rem = Math.max(0, Math.ceil(matchSeconds - elapsed));
        if (rem !== lastShownSec) {
          lastShownSec = rem;
          setSecondsLeft(rem);
          if (rem <= 5 && rem > 0) soundManager.play('tickUrgent');
        }
        doubleActiveNow = rem <= 15 && rem > 0;
        if (doubleActiveNow !== lastDouble) {
          lastDouble = doubleActiveNow;
          setIsDoublePoints(doubleActiveNow);
          if (doubleActiveNow) {
            soundManager.play('powerup');
            showPowerToast('🔥 آخر 15 ثانية — الجون بـ 2!');
          }
        }

        if (elapsed >= matchSeconds) {
          if (scoresRef.current[0] !== scoresRef.current[1]) {
            finishMatch();
          } else if (!lastGolden) {
            lastGolden = true;
            setIsGoldenGoal(true);
            soundManager.play('powerup');
            showPowerToast('⚡ تعادل! الهدف الذهبي يكسب!');
          }
        }
      }

      // 2. Spawn Street Power-Up Crates
      if (
        phase === 'PLAYING' &&
        !matchEndLockRef.current &&
        !kickoffPendingRef.current &&
        now >= nextCrateAtRef.current &&
        cratesRef.current.length < 2
      ) {
        const types: StreetPowerType[] = ['fire_shot', 'goal_resize', 'freeze_opp', 'turbo_boost'];
        const chosen = types[Math.floor(Math.random() * types.length)];
        const laneOffsets = [-0.17, 0.17];
        const laneY = cy + laneOffsets[Math.floor(Math.random() * laneOffsets.length)] * (pb.bottom - pb.top);
        const sideX =
          cx + (Math.random() < 0.5 ? -1 : 1) * (pb.right - pb.left) * (0.15 + Math.random() * 0.14);

        cratesRef.current.push({
          id: nextCrateIdRef.current++,
          type: chosen,
          x: Math.max(pb.left + 44, Math.min(pb.right - 44, sideX)),
          y: Math.max(pb.top + 38, Math.min(pb.bottom - 38, laneY)),
          spawnedAt: now,
        });
        nextCrateAtRef.current = now + 8500 + Math.random() * 3500;
      }

      // 3. Player Movement & Crate Pickup
      if (phase === 'PLAYING' && !matchEndLockRef.current) {
        entitiesRef.current.forEach((p, idx) => {
          const frozen = p.frozenUntil > now;
          const joy = joysRef.current[idx];
          if (frozen) {
            p.vx = 0;
            p.vy = 0;
          } else if (p.dashUntil > now) {
            p.vx = p.dashVx;
            p.vy = p.dashVy;
            if (Math.random() < 0.65) {
              particlesRef.current.push({
                x: p.x,
                y: p.y,
                vx: -p.vx * 0.15,
                vy: -p.vy * 0.15,
                color: p.teamIdx === 0 ? teamThemes.left.hex : teamThemes.right.hex,
                size: 4,
                life: 0.25,
                maxLife: 0.25,
              });
            }
          } else if (joy && joy.active) {
            const hasAnyBall = ballsRef.current.some(
              (b) => b.visible && b.possessorIdx === idx
            );
            const turboMult = p.turboUntil > now ? 1.35 : 1;
            const speed = (hasAnyBall ? RUN_SPEED * 0.92 : RUN_SPEED) * turboMult;
            p.vx = joy.dx * speed;
            p.vy = joy.dy * speed;
            if (Math.hypot(joy.dx, joy.dy) > 0.15) {
              p.angle = Math.atan2(joy.dy, joy.dx);
            }
          } else {
            p.vx *= 0.78;
            p.vy *= 0.78;
          }

          p.x += p.vx * dt;
          p.y += p.vy * dt;

          // Keep players cleanly inside asphalt arena
          p.x = Math.max(pb.left + PLAYER_R, Math.min(pb.right - PLAYER_R, p.x));
          p.y = Math.max(pb.top + PLAYER_R, Math.min(pb.bottom - PLAYER_R, p.y));

          // Bumper collision for player
          bumpers.forEach((bm) => {
            const dx = p.x - bm.x;
            const dy = p.y - bm.y;
            const dist = Math.hypot(dx, dy);
            const minD = PLAYER_R + bm.r;
            if (dist > 0 && dist < minD) {
              const nx = dx / dist;
              const ny = dy / dist;
              p.x = bm.x + nx * minD;
              p.y = bm.y + ny * minD;
            }
          });

          // Timed mid-pitch street barrier push-out so player is never trapped
          if (barrierActive && barrierProgress > 0.45) {
            const bMinX = cx - barrierHalfW - PLAYER_R;
            const bMaxX = cx + barrierHalfW + PLAYER_R;
            const bMinY = cy - barrierHalfH - PLAYER_R;
            const bMaxY = cy + barrierHalfH + PLAYER_R;
            if (p.x > bMinX && p.x < bMaxX && p.y > bMinY && p.y < bMaxY) {
              const penLeft = p.x - bMinX;
              const penRight = bMaxX - p.x;
              const penTop = p.y - bMinY;
              const penBot = bMaxY - p.y;
              const minPen = Math.min(penLeft, penRight, penTop, penBot);
              if (minPen === penLeft) p.x = bMinX;
              else if (minPen === penRight) p.x = bMaxX;
              else if (minPen === penTop) p.y = bMinY;
              else p.y = bMaxY;
            }
          }

          // Power-up crate pickup
          for (let cIdx = cratesRef.current.length - 1; cIdx >= 0; cIdx--) {
            const crate = cratesRef.current[cIdx];
            if (Math.hypot(p.x - crate.x, p.y - crate.y) <= PLAYER_R + CRATE_R) {
              const meta = POWER_META[crate.type];
              const dur = POWER_DURATIONS_MS[crate.type];
              soundManager.play('powerup');
              triggerHaptic(28);
              bannersRef.current.push({
                x: crate.x,
                y: crate.y - 14,
                text: `${meta.emoji} ${meta.label}`,
                color: meta.color,
                life: 1.25,
              });
              showPowerToast(`${meta.emoji} ${p.name}: ${meta.label}`);

              if (crate.type === 'fire_shot') {
                p.fireUntil = now + dur;
              } else if (crate.type === 'goal_resize') {
                if (p.teamIdx === 0) wideRightUntilRef.current = now + dur;
                else wideLeftUntilRef.current = now + dur;
              } else if (crate.type === 'freeze_opp') {
                entitiesRef.current.forEach((other) => {
                  if (other.teamIdx !== p.teamIdx) {
                    other.frozenUntil = now + dur;
                  }
                });
              } else if (crate.type === 'turbo_boost') {
                p.turboUntil = now + dur;
              }
              cratesRef.current.splice(cIdx, 1);
            }
          }
        });

        // Player-vs-player bumps & dash steals
        for (let i = 0; i < entitiesRef.current.length; i++) {
          for (let j = i + 1; j < entitiesRef.current.length; j++) {
            const a = entitiesRef.current[i];
            const b = entitiesRef.current[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy);
            const minD = PLAYER_R * 2;
            if (dist > 0 && dist < minD) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minD - dist) / 2;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;

              const aDash = a.dashUntil > now;
              const bDash = b.dashUntil > now;
              if (a.teamIdx !== b.teamIdx) {
                ballsRef.current.forEach((ball) => {
                  if (aDash && ball.possessorIdx === j) {
                    ball.possessorIdx = i;
                    ball.lastTouchIdx = i;
                    b.stunCooldownUntil = now + 700;
                    soundManager.play('hit');
                  } else if (bDash && ball.possessorIdx === i) {
                    ball.possessorIdx = j;
                    ball.lastTouchIdx = j;
                    a.stunCooldownUntil = now + 700;
                    soundManager.play('hit');
                  }
                });
              }
            }
          }
        }
      }

      // 4. Ball Physics, Dribbling, Tire Bumpers, Anti-Stuck & Single-Goal Scoring
      if (phase === 'PLAYING' && !matchEndLockRef.current) {
        ballsRef.current.forEach((ball) => {
          if (!ball.visible || ball.goalLocked) return;

          if (ball.possessorIdx !== null) {
            const owner = entitiesRef.current[ball.possessorIdx];
            if (!owner || owner.frozenUntil > now) {
              ball.possessorIdx = null;
            } else {
              const targetX = owner.x + Math.cos(owner.angle) * (PLAYER_R + BALL_R - 1.5);
              const targetY = owner.y + Math.sin(owner.angle) * (PLAYER_R + BALL_R - 1.5);
              ball.x = targetX;
              ball.y = targetY;
              ball.vx = owner.vx;
              ball.vy = owner.vy;
              ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.08;
              ball.stuckMs = 0;
              ball.isFire = owner.fireUntil > now;
            }
          } else {
            // Loose ball
            ball.x += ball.vx * dt;
            ball.y += ball.vy * dt;
            const drag = Math.pow(0.986, dt * 60);
            ball.vx *= drag;
            ball.vy *= drag;
            const spd = Math.hypot(ball.vx, ball.vy);
            if (spd < 6) {
              ball.vx = 0;
              ball.vy = 0;
            }
            ball.spin += spd * dt * 0.06;

            if (ball.isFire && spd > 180 && Math.random() < 0.85) {
              particlesRef.current.push({
                x: ball.x,
                y: ball.y,
                vx: (Math.random() - 0.5) * 40,
                vy: (Math.random() - 0.5) * 40,
                color: Math.random() < 0.5 ? '#F97316' : '#FACC15',
                size: 4.5,
                life: 0.3,
                maxLife: 0.3,
              });
            }

            // Pick up loose ball
            entitiesRef.current.forEach((p, pIdx) => {
              if (p.stunCooldownUntil > now || p.frozenUntil > now) return;
              // Allow another ball only if player doesn't already carry one
              const alreadyCarrying = ballsRef.current.some(
                (other) => other.visible && other.possessorIdx === pIdx
              );
              if (alreadyCarrying) return;
              const d = Math.hypot(ball.x - p.x, ball.y - p.y);
              if (d <= PLAYER_R + BALL_R + 3) {
                if (ball.isFire && spd > 560 && ball.lastTouchIdx !== pIdx) {
                  // Fire shot deflects defender & rebounds slightly instead of instant trap
                  p.stunCooldownUntil = now + 450;
                  const nx = (p.x - ball.x) / Math.max(1, d);
                  const ny = (p.y - ball.y) / Math.max(1, d);
                  p.x += nx * 10;
                  p.y += ny * 10;
                  ball.vx *= -0.55;
                  ball.vy *= -0.55;
                  soundManager.play('hit');
                  return;
                }
                ball.possessorIdx = pIdx;
                ball.lastTouchIdx = pIdx;
                soundManager.play('bounce');
              }
            });

            // Spring Bounce Pads (angled mid-sideline catapults)
            springPads.forEach((pad) => {
              const nearX = Math.abs(ball.x - pad.x) <= pad.w * 0.5 + BALL_R * 0.65;
              const hitTop = pad.normalY === 1 && ball.y - BALL_R <= pad.y + pad.h * 0.5;
              const hitBot = pad.normalY === -1 && ball.y + BALL_R >= pad.y - pad.h * 0.5;
              if (nearX && (hitTop || hitBot)) {
                ball.y = pad.normalY === 1 ? pad.y + pad.h * 0.5 + BALL_R : pad.y - pad.h * 0.5 - BALL_R;
                const offsetFrac = (ball.x - pad.x) / Math.max(1, pad.w * 0.5);
                ball.vx = Math.max(-520, Math.min(520, ball.vx * 1.08 + offsetFrac * 180));
                ball.vy = pad.normalY * Math.max(360, Math.min(580, Math.abs(ball.vy) * 1.28 + 140));
                springBounceAtRef.current[pad.id] = now;
                soundManager.play('bounce');
                for (let k = 0; k < 7; k++) {
                  particlesRef.current.push({
                    x: ball.x,
                    y: pad.y,
                    vx: (Math.random() - 0.5) * 180,
                    vy: pad.normalY * (60 + Math.random() * 140),
                    color: '#FACC15',
                    size: 3.5,
                    life: 0.35,
                    maxLife: 0.35,
                  });
                }
              }
            });

            // Timed Mid-Pitch Street Barrier deflection when UP
            if (barrierActive && barrierProgress > 0.45) {
              const bMinX = cx - barrierHalfW - BALL_R;
              const bMaxX = cx + barrierHalfW + BALL_R;
              const bMinY = cy - barrierHalfH - BALL_R;
              const bMaxY = cy + barrierHalfH + BALL_R;
              if (ball.x > bMinX && ball.x < bMaxX && ball.y > bMinY && ball.y < bMaxY) {
                const penLeft = ball.x - bMinX;
                const penRight = bMaxX - ball.x;
                const penTop = ball.y - bMinY;
                const penBot = bMaxY - ball.y;
                const minPen = Math.min(penLeft, penRight, penTop, penBot);
                if (minPen === penLeft) {
                  ball.x = bMinX;
                  ball.vx = -Math.abs(ball.vx) * 0.9;
                } else if (minPen === penRight) {
                  ball.x = bMaxX;
                  ball.vx = Math.abs(ball.vx) * 0.9;
                } else if (minPen === penTop) {
                  ball.y = bMinY;
                  ball.vy = -Math.abs(ball.vy) * 0.9;
                } else {
                  ball.y = bMaxY;
                  ball.vy = Math.abs(ball.vy) * 0.9;
                }
                soundManager.play('wallBounce');
              }
            }

            // Top / bottom wall bounce
            if (ball.y - BALL_R <= pb.top) {
              ball.y = pb.top + BALL_R;
              ball.vy = Math.abs(ball.vy) * 0.85;
              soundManager.play('wallBounce');
            } else if (ball.y + BALL_R >= pb.bottom) {
              ball.y = pb.bottom - BALL_R;
              ball.vy = -Math.abs(ball.vy) * 0.85;
              soundManager.play('wallBounce');
            }

            // Tire bumper bounce
            bumpers.forEach((bm) => {
              const dx = ball.x - bm.x;
              const dy = ball.y - bm.y;
              const d = Math.hypot(dx, dy);
              const minD = BALL_R + bm.r;
              if (d > 0 && d < minD) {
                const nx = dx / d;
                const ny = dy / d;
                ball.x = bm.x + nx * minD;
                ball.y = bm.y + ny * minD;
                const dot = ball.vx * nx + ball.vy * ny;
                ball.vx = (ball.vx - 2 * dot * nx) * 0.94 + nx * 95;
                ball.vy = (ball.vy - 2 * dot * ny) * 0.94 + ny * 95;
                soundManager.play('wallBounce');
              }
            });

            // Goal posts collision
            const posts = [
              { x: pb.left, y: cy - pb.leftGoalHalfH },
              { x: pb.left, y: cy + pb.leftGoalHalfH },
              { x: pb.right, y: cy - pb.rightGoalHalfH },
              { x: pb.right, y: cy + pb.rightGoalHalfH },
            ];
            posts.forEach((pt) => {
              const dx = ball.x - pt.x;
              const dy = ball.y - pt.y;
              const d = Math.hypot(dx, dy);
              const minD = BALL_R + POST_R;
              if (d > 0 && d < minD) {
                const nx = dx / d;
                const ny = dy / d;
                ball.x = pt.x + nx * minD;
                ball.y = pt.y + ny * minD;
                const dot = ball.vx * nx + ball.vy * ny;
                ball.vx = (ball.vx - 2 * dot * nx) * 0.82;
                ball.vy = (ball.vy - 2 * dot * ny) * 0.82;
                soundManager.play('wallBounce');
              }
            });

            // Left/Right side walls outside goal mouth
            const inLeftMouth = Math.abs(ball.y - cy) <= pb.leftGoalHalfH - BALL_R * 0.35;
            const inRightMouth = Math.abs(ball.y - cy) <= pb.rightGoalHalfH - BALL_R * 0.35;

            if (ball.x - BALL_R <= pb.left && !inLeftMouth) {
              ball.x = pb.left + BALL_R;
              ball.vx = Math.abs(ball.vx) * 0.85;
              soundManager.play('wallBounce');
            }
            if (ball.x + BALL_R >= pb.right && !inRightMouth) {
              ball.x = pb.right - BALL_R;
              ball.vx = -Math.abs(ball.vx) * 0.85;
              soundManager.play('wallBounce');
            }

            // Anti-stuck safeguard in corners/bumpers
            const nearCorner =
              (ball.x < pb.left + 26 || ball.x > pb.right - 26) &&
              (ball.y < pb.top + 26 || ball.y > pb.bottom - 26);
            if (spd < 14 && nearCorner) {
              ball.stuckMs += dt * 1000;
              if (ball.stuckMs > 1500) {
                const toC = Math.atan2(cy - ball.y, cx - ball.x);
                ball.vx = Math.cos(toC) * 165;
                ball.vy = Math.sin(toC) * 165;
                ball.stuckMs = 0;
              }
            } else {
              ball.stuckMs = 0;
            }
          }

          // Goal line crossing check (single-goal lock per ball!)
          const inLeftMouthNow = Math.abs(ball.y - cy) <= pb.leftGoalHalfH;
          const inRightMouthNow = Math.abs(ball.y - cy) <= pb.rightGoalHalfH;
          let scoringTeam: 0 | 1 | null = null;
          if (ball.x + BALL_R <= pb.left && inLeftMouthNow) {
            scoringTeam = 1; // Right team scored in left goal
          } else if (ball.x - BALL_R >= pb.right && inRightMouthNow) {
            scoringTeam = 0; // Left team scored in right goal
          }

          if (scoringTeam !== null) {
            ball.goalLocked = true;
            ball.visible = false;
            ball.vx = 0;
            ball.vy = 0;
            ball.possessorIdx = null;

            const pts = doubleActiveNow || lastDouble ? 2 : 1;
            scoresRef.current[scoringTeam] += pts;
            setScoreboardText(`${scoresRef.current[0]} - ${scoresRef.current[1]}`);

            const lastIdx = ball.lastTouchIdx;
            const scorerEntity =
              lastIdx !== null && entitiesRef.current[lastIdx]?.teamIdx === scoringTeam
                ? entitiesRef.current[lastIdx]
                : null;
            if (scorerEntity) {
              recordSoccerGoal(players[scorerEntity.playerIdx].id);
            }

            soundManager.play('goal');
            triggerHaptic(55);

            for (let i = 0; i < 24; i++) {
              const ang = Math.random() * Math.PI * 2;
              const sp = 90 + Math.random() * 210;
              particlesRef.current.push({
                x: scoringTeam === 1 ? pb.left : pb.right,
                y: ball.y,
                vx: Math.cos(ang) * sp,
                vy: Math.sin(ang) * sp,
                color:
                  i % 3 === 0
                    ? '#FACC15'
                    : scoringTeam === 0
                    ? teamThemes.left.hex
                    : teamThemes.right.hex,
                size: 5,
                life: 0.75,
                maxLife: 0.75,
              });
            }

            setGoalBanner({
              teamIdx: scoringTeam,
              scorerName: scorerEntity ? scorerEntity.name : null,
              points: pts,
            });
            if (goalBannerTimerRef.current) window.clearTimeout(goalBannerTimerRef.current);
            goalBannerTimerRef.current = window.setTimeout(() => setGoalBanner(null), 1150);

            // End on golden goal or reaching targetGoals
            if (lastGolden || scoresRef.current[scoringTeam] >= targetGoals) {
              finishMatch();
            } else if (!kickoffPendingRef.current) {
              kickoffPendingRef.current = true;
              kickoffTimerRef.current = window.setTimeout(() => {
                kickoffPendingRef.current = false;
                const cNow = canvasRef.current;
                if (cNow && !matchEndLockRef.current) {
                  resetPositions(cNow.width, cNow.height, false);
                }
              }, 1050);
            }
          }
        });
      }

      // 5. Update particles & banners
      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        return pt.life > 0;
      });
      bannersRef.current = bannersRef.current.filter((bn) => {
        bn.y -= 26 * dt;
        bn.life -= dt;
        return bn.life > 0;
      });

      // ======================== DRAW STREET ASPHALT ARENA ========================
      // Asphalt dark base
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, w, h);

      // Asphalt textured court
      const asphaltGrad = ctx.createLinearGradient(0, pb.top, 0, pb.bottom);
      asphaltGrad.addColorStop(0, '#1E293B');
      asphaltGrad.addColorStop(0.5, '#263348');
      asphaltGrad.addColorStop(1, '#1E293B');
      ctx.fillStyle = asphaltGrad;
      ctx.beginPath();
      ctx.roundRect(pb.left, pb.top, pb.right - pb.left, pb.bottom - pb.top, 12);
      ctx.fill();

      // Street asphalt crack & curb stripes
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1.5;
      for (let sx = pb.left + 40; sx < pb.right; sx += 52) {
        ctx.beginPath();
        ctx.moveTo(sx, pb.top);
        ctx.lineTo(sx - 18, pb.bottom);
        ctx.stroke();
      }
      ctx.restore();

      // Double-points neon border pulse
      ctx.strokeStyle =
        doubleActiveNow || isGoldenGoal ? '#F97316' : 'rgba(250, 204, 21, 0.72)';
      ctx.lineWidth = doubleActiveNow || isGoldenGoal ? 4.5 : 3;
      ctx.beginPath();
      ctx.roundRect(pb.left, pb.top, pb.right - pb.left, pb.bottom - pb.top, 12);
      ctx.stroke();

      // Neon chalk midfield line + center circle
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.52)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.moveTo(cx, pb.top);
      ctx.lineTo(cx, pb.bottom);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(54, (pb.bottom - pb.top) * 0.22), 0, Math.PI * 2);
      ctx.stroke();

      // Street graffiti center watermark
      ctx.save();
      ctx.font = '900 18px Cairo, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillText('STREET SOCCER', cx, cy);
      ctx.restore();

      // Goals (street chain-link look)
      const drawStreetGoal = (side: 'left' | 'right', halfH: number, colorHex: string, widened: boolean) => {
        const gx = side === 'left' ? pb.left - pb.goalDepth : pb.right;
        const gy = cy - halfH;
        const gw = pb.goalDepth;
        const gh = halfH * 2;

        ctx.fillStyle = widened ? 'rgba(34, 197, 94, 0.22)' : 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(gx, gy, gw, gh);

        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        for (let y = gy + 7; y < gy + gh; y += 9) {
          ctx.beginPath();
          ctx.moveTo(gx, y);
          ctx.lineTo(gx + gw, y);
          ctx.stroke();
        }
        for (let x = gx + 7; x < gx + gw; x += 9) {
          ctx.beginPath();
          ctx.moveTo(x, gy);
          ctx.lineTo(x, gy + gh);
          ctx.stroke();
        }

        ctx.strokeStyle = widened ? '#22C55E' : colorHex;
        ctx.lineWidth = 3.5;
        ctx.strokeRect(gx, gy, gw, gh);

        const postX = side === 'left' ? pb.left : pb.right;
        for (const py of [cy - halfH, cy + halfH]) {
          ctx.fillStyle = '#F8FAFC';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(postX, py, POST_R, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      };

      drawStreetGoal('left', pb.leftGoalHalfH, teamThemes.left.hex, wideLeft);
      drawStreetGoal('right', pb.rightGoalHalfH, teamThemes.right.hex, wideRight);

      // Spring / Bounce Pads on midfield touchlines
      springPads.forEach((pad) => {
        const hitAgo = now - (springBounceAtRef.current[pad.id] ?? 0);
        const recoil = hitAgo < 240 ? Math.sin((hitAgo / 240) * Math.PI) * 5 : 0;
        ctx.save();
        ctx.translate(pad.x, pad.y + pad.normalY * recoil);
        ctx.fillStyle = hitAgo < 200 ? '#FDE047' : '#F97316';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-pad.w * 0.5, -pad.h * 0.5, pad.w, pad.h, 5);
        ctx.fill();
        ctx.stroke();

        // Chevron coil stripes
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        for (let sx = -pad.w * 0.3; sx <= pad.w * 0.3; sx += 12) {
          ctx.beginPath();
          ctx.moveTo(sx - 4, -2.5 * pad.normalY);
          ctx.lineTo(sx, 2.5 * pad.normalY);
          ctx.lineTo(sx + 4, -2.5 * pad.normalY);
          ctx.stroke();
        }
        ctx.restore();
      });

      // Timed Mid-Pitch Street Barrier (UP solid curb vs DOWN recessed)
      {
        ctx.save();
        ctx.translate(cx, cy);
        if (barrierProgress > 0.12) {
          const curH = barrierHalfH * barrierProgress;
          ctx.fillStyle = barrierActive ? '#FACC15' : 'rgba(250, 204, 21, 0.35)';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(-barrierHalfW, -curH, barrierHalfW * 2, curH * 2, 4);
          ctx.fill();
          ctx.stroke();

          // Diagonal caution stripes
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 2;
          for (let sy = -curH + 6; sy < curH - 4; sy += 10) {
            ctx.beginPath();
            ctx.moveTo(-barrierHalfW + 2, sy);
            ctx.lineTo(barrierHalfW - 2, sy + 5);
            ctx.stroke();
          }
        } else {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(-barrierHalfW, -barrierHalfH, barrierHalfW * 2, barrierHalfH * 2);
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      // Street Tire Bumpers
      bumpers.forEach((bm) => {
        ctx.save();
        ctx.translate(bm.x, bm.y);
        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, bm.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, bm.r * 0.58, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      });

      // Power-Up Crates
      cratesRef.current.forEach((crate) => {
        const meta = POWER_META[crate.type];
        const bob = Math.sin(now * 0.006 + crate.id) * 2.5;
        ctx.save();
        ctx.translate(crate.x, crate.y + bob);
        ctx.fillStyle = meta.bg;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-CRATE_R, -CRATE_R, CRATE_R * 2, CRATE_R * 2, 7);
        ctx.fill();
        ctx.stroke();

        ctx.font = '15px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.emoji, 0, 1);
        ctx.restore();
      });

      // Particles
      particlesRef.current.forEach((pt) => {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // Players + Aiming Arrows
      entitiesRef.current.forEach((p, idx) => {
        const teamHex = p.teamIdx === 0 ? teamThemes.left.hex : teamThemes.right.hex;
        const hasBall = ballsRef.current.some((b) => b.visible && b.possessorIdx === idx);
        const joy = joysRef.current[idx];
        const aimMag = joy?.active ? Math.hypot(joy.dx, joy.dy) : 0;
        const aimDx = aimMag > 0 ? joy.dx / aimMag : Math.cos(p.angle);
        const aimDy = aimMag > 0 ? joy.dy / aimMag : Math.sin(p.angle);
        drawStreetPlayer(ctx, p, hasBall, aimDx, aimDy, aimMag, now, teamHex);
      });

      // Balls
      ballsRef.current.forEach((ball) => drawStreetBall(ctx, ball, now));

      // Floating Power Popups
      bannersRef.current.forEach((bn) => {
        ctx.save();
        ctx.globalAlpha = Math.min(1, bn.life);
        ctx.font = '900 12px Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#0F172A';
        ctx.strokeText(bn.text, bn.x, bn.y);
        ctx.fillStyle = bn.color;
        ctx.fillText(bn.text, bn.x, bn.y);
        ctx.restore();
      });

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [
    isRoundActive,
    phase,
    matchSeconds,
    targetGoals,
    teamThemes,
    isGoldenGoal,
    finishMatch,
    resetPositions,
    showPowerToast,
  ]);

  const sortedLeaderboardPlayers = React.useMemo(
    () =>
      [...players].sort(
        (a, b) => (seriesScores[b.id] ?? 0) - (seriesScores[a.id] ?? 0)
      ),
    [players, seriesScores]
  );

  const seriesWinners = React.useMemo(() => {
    const top = Math.max(0, ...players.map((p) => seriesScores[p.id] ?? 0));
    if (top === 0) return [];
    return sortedLeaderboardPlayers.filter((p) => (seriesScores[p.id] ?? 0) === top);
  }, [players, seriesScores, sortedLeaderboardPlayers]);

  const finalSeriesDeltas: ArcadeDelta[] = React.useMemo(() => {
    const topIds = new Set(seriesWinners.map((w) => w.id));
    return players.map((p) => ({
      playerId: p.id,
      delta: topIds.has(p.id) ? 3 : 0,
      reason: topIds.has(p.id) ? 'بطل كورة الشارع 🔥' : 'مشاركة في البطولة',
    }));
  }, [players, seriesWinners]);

  const summaryText =
    roundWins[0] > roundWins[1]
      ? `${teamThemes.left.name} كسب بطولة كورة الشارع!`
      : roundWins[1] > roundWins[0]
      ? `${teamThemes.right.name} كسب بطولة كورة الشارع!`
      : 'تعادل مثير في كورة الشارع!';

  return (
    <div
      className={
        isRoundActive
          ? 'w-screen h-[100dvh] overflow-hidden select-none bg-[#0F172A]'
          : 'min-h-[100dvh] w-full flex flex-col'
      }
      style={isRoundActive ? { touchAction: 'none' } : undefined}
    >
      {phase === 'SETUP' && (
        <div className="flex-1 flex flex-col pt-3">
          <ArcadePreGameSetup
            title="كورة الشارع ⚽🔥"
            subtitle="اسحب وصوّب وسيب الصباع للشوت! قوى خاصة ومطبات إطارات وهدفين ×2 في آخر 15 ثانية!"
            players={players}
            accentBgClass="bg-gradient-to-br from-[#F97316] to-[#E11D48]"
            icon={<Flame className="w-8 h-8 text-white" />}
            roundOptions={[1, 3, 5]}
            defaultRounds={3}
            customConfigSlot={
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-black text-[#64748B] dark:text-[#94A3B8]">
                  <span className="flex items-center gap-1.5">
                    <Timer className="w-4 h-4 text-[#F97316]" />
                    <span>مدة المباراة</span>
                  </span>
                  <span className="flex items-center gap-1 text-[#0D9488] dark:text-[#2DD4BF]">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>أول {targetGoals} أهداف يكسب</span>
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[60, 75, 90].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => {
                        soundManager.play('click');
                        setMatchSeconds(sec);
                      }}
                      className={`min-h-[44px] rounded-xl text-sm font-black tabular-nums transition-all ${
                        matchSeconds === sec
                          ? 'bakasa-btn-green text-white'
                          : 'bg-[#FFF9F0] dark:bg-[#0F172A] text-[#64748B] dark:text-[#94A3B8] border-2 border-[#E7DEC8] dark:border-[#334155]'
                      }`}
                    >
                      {sec} ثانية
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[3, 5].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        soundManager.play('click');
                        setTargetGoals(g);
                      }}
                      className={`min-h-[42px] rounded-xl text-xs font-black tabular-nums transition-all ${
                        targetGoals === g
                          ? 'qada-btn-teal text-white'
                          : 'bg-[#FFF9F0] dark:bg-[#0F172A] text-[#64748B] dark:text-[#94A3B8] border-2 border-[#E7DEC8] dark:border-[#334155]'
                      }`}
                    >
                      حد الفوز: {g} أهداف
                    </button>
                  ))}
                </div>
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-2.5 text-[11px] font-bold text-[#9A3412] dark:text-amber-300 flex items-center gap-2">
                  <Zap className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>
                    صناديق الشارع: 🔥 شوتة نار · 🥅 تكبير الجون · ❄️ تجميد الخصم · ⚡ سرعة توربو!
                  </span>
                </div>
              </div>
            }
            onStartSeries={(rounds) => {
              setTotalRounds(rounds);
              setCurrentRound(1);
              setSeriesScores({});
              roundWinsRef.current = [0, 0];
              setRoundWins([0, 0]);
              setPhase('COUNTDOWN');
            }}
            onBack={onExitToArcadeHub}
          />
        </div>
      )}

      {isRoundActive && (
        <div
          ref={arenaRef}
          dir="ltr"
          style={
            isRotatedPortrait
              ? {
                  width: '100dvh',
                  height: '100vw',
                  position: 'fixed',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%) rotate(90deg)',
                  transformOrigin: 'center center',
                  touchAction: 'none',
                }
              : { touchAction: 'none' }
          }
          className={
            isRotatedPortrait
              ? 'overflow-hidden bg-[#0F172A] z-10'
              : 'relative w-full h-full overflow-hidden bg-[#0F172A]'
          }
        >
          <ArcadeFloatingHud
            secondsLeft={secondsLeft}
            stageLabel={`مباراة ${currentRound}/${totalRounds}`}
            muted={muted}
            positionMode="absolute"
            onRequestExit={() => setShowExitConfirm(true)}
          />

          <div
            dir="ltr"
            className="pointer-events-none absolute top-[36px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full bg-black/85 border border-white/15 px-3 py-0.5 shadow-md text-[11px] sm:text-xs font-black text-white tabular-nums whitespace-nowrap"
          >
            <span className="flex items-center gap-1">
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/70"
                style={{ backgroundColor: teamThemes.left.hex }}
              />
              <span>{teamThemes.left.name}</span>
            </span>
            <span className="text-amber-300 text-xs sm:text-sm">
              {roundWins[0]} - {roundWins[1]}
            </span>
            <span className="flex items-center gap-1">
              <span>{teamThemes.right.name}</span>
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/70"
                style={{ backgroundColor: teamThemes.right.hex }}
              />
            </span>
            <span className="text-white/30">|</span>
            <span className="text-orange-300">⚽ {scoreboardText}</span>
            {(isDoublePoints || isGoldenGoal) && (
              <span className="px-1.5 py-0.2 rounded bg-orange-500 text-white text-[10px]">
                {isGoldenGoal ? 'هدف ذهبي' : '×2'}
              </span>
            )}
          </div>

          {activePowerHud.length > 0 && (
            <div
              dir="rtl"
              className="pointer-events-none absolute top-[66px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5"
            >
              {activePowerHud.map((item) => (
                <div
                  key={item.key}
                  style={{ borderColor: item.color }}
                  className="flex items-center gap-1 rounded-full bg-slate-950/90 border-2 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-black text-white shadow-md tabular-nums whitespace-nowrap"
                >
                  <span>{item.emoji}</span>
                  <span>{item.label}</span>
                  <span style={{ color: item.color }}>{item.secLeft}ث</span>
                </div>
              ))}
            </div>
          )}

          {activePowerNotice && (
            <div
              dir="rtl"
              className={`pointer-events-none absolute ${
                activePowerHud.length > 0 ? 'top-[94px]' : 'top-[66px]'
              } left-1/2 -translate-x-1/2 z-30 rounded-full bg-amber-500/95 border border-white/50 px-3 py-0.5 text-[11px] font-black text-slate-950 shadow-lg whitespace-nowrap`}
            >
              {activePowerNotice}
            </div>
          )}

          <canvas
            ref={canvasRef}
            style={{ touchAction: 'none' }}
            className="w-full h-full block bg-[#0F172A]"
          />

          {phase === 'COUNTDOWN' && (
            <div
              dir="rtl"
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/55 px-6 text-center z-20"
            >
              <div className="text-lg font-black text-orange-300 mb-1 tabular-nums">
                كورة الشارع · مباراة {currentRound} من {totalRounds}
              </div>
              <div className="text-8xl font-black text-white drop-shadow-[0_6px_0_#111827] tabular-nums">
                {countdownNum}
              </div>
              <div className="mt-3 text-sm sm:text-base font-black text-white/95">
                اسحب وصوّب ثم ارفع صباعك للشوت أو الداش السريع!
              </div>
            </div>
          )}

          {goalBanner && (
            <div
              dir="rtl"
              className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 flex items-center justify-center px-4"
            >
              <div
                style={{
                  borderColor:
                    goalBanner.teamIdx === 0 ? teamThemes.left.hex : teamThemes.right.hex,
                }}
                className="relative animate-goal-pop rounded-2xl bg-[#0F172A]/95 border-4 px-7 py-4 text-center shadow-2xl"
              >
                <div className="text-3xl sm:text-4xl font-black text-[#FACC15] drop-shadow mb-1">
                  {goalBanner.points === 2 ? 'جوووون ×2! 🔥⚽' : 'جووووون الشارع! ⚽🔥'}
                </div>
                <div
                  style={{
                    color:
                      goalBanner.teamIdx === 0 ? teamThemes.left.hex : teamThemes.right.hex,
                  }}
                  className="text-sm sm:text-base font-black"
                >
                  {goalBanner.scorerName
                    ? `بقدم ${goalBanner.scorerName}!`
                    : TEAM_LABELS[goalBanner.teamIdx].name}
                </div>
              </div>
            </div>
          )}

          {/* Zero-Re-Render Corner Multi-Touch Drag-to-Aim Joysticks */}
          {players.map((player, idx) => {
            const def = cornerDefs[idx];
            const theme = ARCADE_COLORS[player.colorId];
            if (!def) return null;
            const teamHex = def.teamIdx === 0 ? teamThemes.left.hex : teamThemes.right.hex;

            return (
              <div
                key={player.id}
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => handleJoyDown(e, idx)}
                onPointerMove={handleJoyMove}
                onPointerUp={handleJoyUp}
                onPointerCancel={handleJoyUp}
                onLostPointerCapture={handleJoyUp}
                className={`absolute ${SLOT_CORNER_POS[def.slot]} z-20 w-[106px] h-[106px] rounded-full cursor-pointer select-none flex items-center justify-center`}
              >
                <div
                  ref={(el) => {
                    joyRingRefs.current[idx] = el;
                  }}
                  style={{
                    borderColor: teamHex,
                    backgroundColor: 'rgba(15, 23, 42, 0.52)',
                  }}
                  className="pointer-events-none relative w-full h-full rounded-full border-[3.5px] shadow-[0_4px_0_rgba(0,0,0,0.4)] flex items-center justify-center"
                >
                  <span
                    style={{
                      backgroundColor: teamHex,
                      textOverflow: 'ellipsis',
                    }}
                    className={`pointer-events-none absolute -top-5 px-2 py-0.5 rounded-full border border-white/45 text-[10px] font-black text-white whitespace-nowrap overflow-hidden max-w-[92px] shadow ${
                      def.isTop ? 'rotate-180 -bottom-5 top-auto' : ''
                    }`}
                  >
                    {player.name}
                  </span>

                  <div
                    ref={(el) => {
                      joyKnobRefs.current[idx] = el;
                    }}
                    style={{
                      backgroundColor: theme.hex,
                      borderColor: teamHex,
                      transform: 'translate3d(0px, 0px, 0) scale(1)',
                    }}
                    className="pointer-events-none w-10 h-10 rounded-full border-[3px] shadow-[0_3px_0_#111827]"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {phase === 'WINNER_SPOTLIGHT' && (
        <ArcadeWinnerSpotlight
          winners={seriesWinners}
          seriesScores={seriesScores}
          headline={summaryText}
          onContinueToLeaderboard={() => setPhase('LEADERBOARD')}
        />
      )}

      {phase === 'LEADERBOARD' && (
        <div className="flex-1 flex flex-col pt-4 overflow-y-auto">
          <div className="w-full max-w-xl mx-auto px-4 pb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onExitToArcadeHub}
              className="min-h-[44px] px-3 rounded-2xl bg-white dark:bg-[#1E293B] hover:bg-[#FFF5E8] dark:hover:bg-[#334155] border-2 border-[#E7DEC8] dark:border-[#334155] border-b-4 border-b-[#D5C7B2] dark:border-b-[#090F1E] text-sm font-extrabold text-[#1E293B] dark:text-[#F8FAFC] flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 rotate-180" />
              <span>ألعاب 2D</span>
            </button>
            <h1 className="text-2xl font-black text-[#1E293B] dark:text-[#F8FAFC]">
              نتيجة كورة الشارع
            </h1>
            <div className="w-20 flex justify-end">
              {goHome && <HomeLogoBadge onClick={goHome} />}
            </div>
          </div>

          <ArcadeLeaderboardScreen
            players={players}
            deltas={finalSeriesDeltas}
            summaryHeadline={summaryText}
            onNewRound={() => {
              setCurrentRound(1);
              setSeriesScores({});
              roundWinsRef.current = [0, 0];
              setRoundWins([0, 0]);
              setPhase('SETUP');
            }}
            onBackToArcadeHub={onExitToArcadeHub}
            onTournamentNext={onTournamentFinish ? () => onTournamentFinish(finalSeriesDeltas) : undefined}
          />
        </div>
      )}

      <ConfirmModal
        open={showExitConfirm}
        title="الخروج من كورة الشارع؟"
        message="المباراة لسه شغالة، لو خرجت دلوقتي النتيجة مش هتتحسب."
        onConfirm={() => {
          setShowExitConfirm(false);
          onExitToArcadeHub();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
};
