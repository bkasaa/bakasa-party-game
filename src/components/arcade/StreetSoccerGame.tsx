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
  resolveCornerPlacements,
} from '../../types/arcade';
import { recordArcadeWin, recordSoccerGoal } from '../../utils/sessionStats';
import { soundManager, triggerHaptic } from '../../utils/soundManager';
import { ConfirmModal } from '../ConfirmModal';
import { HomeLogoBadge } from '../HomeLogoBadge';
import { ArcadeFloatingHud } from './ArcadeFloatingHud';
import { ArcadeLeaderboardScreen } from './ArcadeLeaderboardScreen';
import { ArcadePreGameSetup } from './ArcadePreGameSetup';
import { ArcadeWinnerSpotlight } from './ArcadeWinnerSpotlight';
import {
  GLOVES,
  PITCH,
  TeamIdx,
  chargePower,
  clampForwardAim,
  collideBallWithWalls,
  constrainPlayerToPitch,
  createGloveState,
  evaluateKeeperContact,
  forwardDir,
  gloveRemainingMs,
  isCrateSpotSafe,
  isGloveHolder,
  manualGloveRelease,
  noteBallTouch,
  selectKeeper,
  tickGloves,
  type GloveRelease,
  type GloveState,
} from './streetSoccerLogic';

interface StreetSoccerGameProps {
  players: ArcadePlayer[];
  onApplyDeltas: (deltas: ArcadeDelta[]) => void;
  onExitToArcadeHub: () => void;
  onTournamentFinish?: (deltas: ArcadeDelta[]) => void;
  onUpdatePlayerName?: (id: string, name: string) => void;
  onAssignSeat?: (playerId: string, slot: CornerSlot) => void;
  onEditPlayers?: () => void;
}

type MatchPhase = 'SETUP' | 'COUNTDOWN' | 'PLAYING' | 'WINNER_SPOTLIGHT' | 'LEADERBOARD';

type StreetPowerType = 'fire_shot' | 'goal_resize' | 'freeze_opp' | 'turbo_boost';

interface StreetPlayerEntity {
  playerIdx: number;
  teamIdx: TeamIdx;
  idxInTeam: number;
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
  kickRecoilUntil: number;
}

interface StreetBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  possessorIdx: number | null;
  lastTouchIdx: number | null;
  lastTouchTeam: TeamIdx | null;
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

interface StreetRingEffect {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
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
  active: boolean;
  downAt: number;
  lastValidDx: number;
  lastValidDy: number;
}

/** Fixed top-down camera: the whole 990x600 pitch (~1.65:1) always fits. */
interface PitchFrame {
  originX: number;
  originY: number;
  scale: number;
}

const PLAYER_R = PITCH.PLAYER_R;
const BALL_R = PITCH.BALL_R;
const POST_R = PITCH.POST_R;
const CRATE_R = 18;
const RUN_SPEED = 255;
const DASH_SPEED = 560;
const DEFAULT_MATCH_SECONDS = 75;
const DEFAULT_TARGET_GOALS = 3;
const JOYSTICK_MAX_R = 29;
// Below RELEASE the kick/dash/throw is cancelled on release (grey aim);
// above it the arrow/meter show real power.
const RELEASE_PULL_MIN = 0.26;
const AIM_SHOW_PULL_MIN = 0.08;

function getAimPowerColor(pull: number): string {
  if (pull < RELEASE_PULL_MIN) return '#94A3B8';
  if (pull < 0.55) return '#22C55E';
  if (pull < 0.8) return '#FACC15';
  if (pull < 0.95) return '#F97316';
  return '#EF4444';
}

const TEAM_LABELS = {
  0: { name: 'فريق اليسار', fallbackHex: '#38bdf8' },
  1: { name: 'فريق اليمين', fallbackHex: '#f97316' },
} as const;

const SLOT_CORNER_POS: Record<CornerSlot, string> = {
  'top-left': 'top-[46px] left-1.5',
  'top-right': 'top-[46px] right-1.5',
  'bottom-left': 'bottom-2.5 left-1.5',
  'bottom-right': 'bottom-2.5 right-1.5',
};

const POWER_META: Record<StreetPowerType, { emoji: string; label: string; color: string; bg: string }> = {
  fire_shot: { emoji: '🔥', label: 'شوتة نار!', color: '#F97316', bg: '#EA580C' },
  goal_resize: { emoji: '🥅', label: 'تكبير الجون!', color: '#22C55E', bg: '#16A34A' },
  freeze_opp: { emoji: '❄️', label: 'تجميد الخصم!', color: '#38BDF8', bg: '#0284C7' },
  turbo_boost: { emoji: '⚡', label: 'سرعة توربو!', color: '#FACC15', bg: '#CA8A04' },
};

const POWER_DURATIONS_MS: Record<StreetPowerType, number> = {
  fire_shot: 8000,
  goal_resize: 8000,
  freeze_opp: 2800,
  turbo_boost: 7000,
};

function getPitchFrame(w: number, h: number): PitchFrame {
  // Slim HUD on top; control columns reserved on both sides where feasible
  // so joysticks sit outside the pitch instead of covering the goals.
  const sideCol = w >= 700 ? 96 : w >= 560 ? 84 : 62;
  const topReserve = 48;
  const bottomReserve = 8;
  const worldW = PITCH.W + PITCH.GOAL_DEPTH * 2 + 24;
  const worldH = PITCH.H + 24;
  const availW = Math.max(240, w - sideCol * 2);
  const availH = Math.max(180, h - topReserve - bottomReserve);
  const scale = Math.min(availW / worldW, availH / worldH);
  const drawnW = worldW * scale;
  const drawnH = worldH * scale;
  return {
    originX: (w - drawnW) / 2 + (PITCH.GOAL_DEPTH + 12) * scale,
    originY: topReserve + (availH - drawnH) / 2 + 12 * scale,
    scale,
  };
}

function freshBall(): StreetBall {
  return {
    x: PITCH.CX,
    y: PITCH.CY,
    vx: 0,
    vy: 0,
    possessorIdx: null,
    lastTouchIdx: null,
    lastTouchTeam: null,
    spin: 0,
    isFire: false,
    goalLocked: false,
    visible: true,
    stuckMs: 0,
  };
}

/** Carried-ball position in front of the owner, kept out of posts/nets. */
function carriedBallPos(
  owner: StreetPlayerEntity,
  angle: number,
  leftGoalHalf: number,
  rightGoalHalf: number
): { x: number; y: number } {
  const dist = PLAYER_R + BALL_R - 1.5;
  let bx = owner.x + Math.cos(angle) * dist;
  let by = owner.y + Math.sin(angle) * dist;
  const posts = [
    { x: 0, y: PITCH.CY - leftGoalHalf },
    { x: 0, y: PITCH.CY + leftGoalHalf },
    { x: PITCH.W, y: PITCH.CY - rightGoalHalf },
    { x: PITCH.W, y: PITCH.CY + rightGoalHalf },
  ];
  for (const pt of posts) {
    const dx = bx - pt.x;
    const dy = by - pt.y;
    const d = Math.hypot(dx, dy);
    const minD = BALL_R + POST_R;
    if (d < minD) {
      const nx = d > 1e-5 ? dx / d : 0;
      const ny = d > 1e-5 ? dy / d : 1;
      bx = pt.x + nx * minD;
      by = pt.y + ny * minD;
    }
  }
  by = Math.max(BALL_R, Math.min(PITCH.H - BALL_R, by));
  const inLeftMouth = Math.abs(by - PITCH.CY) <= leftGoalHalf - POST_R * 0.4;
  const inRightMouth = Math.abs(by - PITCH.CY) <= rightGoalHalf - POST_R * 0.4;
  if (!inLeftMouth) bx = Math.max(BALL_R, bx);
  if (!inRightMouth) bx = Math.min(PITCH.W - BALL_R, bx);
  bx = Math.max(-PITCH.GOAL_DEPTH + BALL_R, Math.min(PITCH.W + PITCH.GOAL_DEPTH - BALL_R, bx));
  return { x: bx, y: by };
}

function checkGoal(ball: StreetBall, leftGoalHalf: number, rightGoalHalf: number): TeamIdx | null {
  if (ball.x + BALL_R <= 0 && Math.abs(ball.y - PITCH.CY) <= leftGoalHalf - POST_R * 0.3) return 1;
  if (ball.x - BALL_R >= PITCH.W && Math.abs(ball.y - PITCH.CY) <= rightGoalHalf - POST_R * 0.3) return 0;
  return null;
}

interface DrawHelpers {
  px: (wx: number) => number;
  py: (wy: number) => number;
  s: number;
}

function drawGoal(
  ctx: CanvasRenderingContext2D,
  d: DrawHelpers,
  side: 'left' | 'right',
  halfH: number,
  frameColor: string,
  widened: boolean,
  ripple: number
) {
  const { px, py, s } = d;
  const lineX = side === 'left' ? 0 : PITCH.W;
  const backX = side === 'left' ? -PITCH.GOAL_DEPTH - ripple * 6 : PITCH.W + PITCH.GOAL_DEPTH + ripple * 6;
  const topY = PITCH.CY - halfH;
  const botY = PITCH.CY + halfH;
  // Net box (top-down): shaded cage + grid.
  ctx.fillStyle = widened ? 'rgba(34,197,94,0.30)' : 'rgba(8,20,14,0.55)';
  ctx.fillRect(
    Math.min(px(lineX), px(backX)),
    py(topY),
    Math.abs(px(backX) - px(lineX)),
    py(botY) - py(topY)
  );
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  const steps = 5;
  for (let i = 1; i < steps; i++) {
    const gx = px(lineX) + ((px(backX) - px(lineX)) * i) / steps;
    ctx.beginPath();
    ctx.moveTo(gx, py(topY));
    ctx.lineTo(gx, py(botY));
    ctx.stroke();
    const gy = py(topY) + ((py(botY) - py(topY)) * i) / steps;
    ctx.beginPath();
    ctx.moveTo(Math.min(px(lineX), px(backX)), gy);
    ctx.lineTo(Math.max(px(lineX), px(backX)), gy);
    ctx.stroke();
  }
  // Frame in the defending team's color.
  ctx.strokeStyle = widened ? '#22C55E' : frameColor;
  ctx.lineWidth = Math.max(2.5, 4 * s);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(px(lineX), py(topY));
  ctx.lineTo(px(backX), py(topY));
  ctx.lineTo(px(backX), py(botY));
  ctx.lineTo(px(lineX), py(botY));
  ctx.stroke();
  // Posts.
  for (const postY of [topY, botY]) {
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px(lineX), py(postY), Math.max(3, POST_R * s), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawPitch(
  ctx: CanvasRenderingContext2D,
  d: DrawHelpers,
  leftGoalHalf: number,
  rightGoalHalf: number,
  leftHex: string,
  rightHex: string,
  wideLeft: boolean,
  wideRight: boolean,
  keeperTeams: [boolean, boolean],
  doubleActive: boolean,
  goalRipple: { side: 'left' | 'right'; frac: number } | null
) {
  const { px, py, s } = d;
  const c = PITCH.CHAMFER;
  const pitchPath = () => {
    ctx.beginPath();
    ctx.moveTo(px(c), py(0));
    ctx.lineTo(px(PITCH.W - c), py(0));
    ctx.lineTo(px(PITCH.W), py(c));
    ctx.lineTo(px(PITCH.W), py(PITCH.H - c));
    ctx.lineTo(px(PITCH.W - c), py(PITCH.H));
    ctx.lineTo(px(c), py(PITCH.H));
    ctx.lineTo(px(0), py(PITCH.H - c));
    ctx.lineTo(px(0), py(c));
    ctx.closePath();
  };

  // Apron around pitch + nets.
  ctx.fillStyle = '#0B2A1A';
  ctx.beginPath();
  ctx.roundRect(
    px(-PITCH.GOAL_DEPTH - 10),
    py(-10),
    (PITCH.W + PITCH.GOAL_DEPTH * 2 + 20) * s,
    (PITCH.H + 20) * s,
    14
  );
  ctx.fill();

  // Mowing stripes, clipped to the chamfered pitch.
  ctx.save();
  pitchPath();
  ctx.clip();
  const bands = 10;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1E7A3E' : '#1A6B36';
    ctx.fillRect(px((i * PITCH.W) / bands), py(0), (PITCH.W / bands) * s + 1, PITCH.H * s);
  }
  // Penalty-area tint; brighter when that team's keeper (gloves) is inside.
  for (const team of [0, 1] as TeamIdx[]) {
    const x0 = team === 0 ? 0 : PITCH.W - PITCH.PEN_DEPTH;
    ctx.fillStyle = keeperTeams[team]
      ? team === 0
        ? 'rgba(56,189,248,0.20)'
        : 'rgba(249,115,22,0.20)'
      : 'rgba(255,255,255,0.045)';
    ctx.fillRect(px(x0), py(PITCH.CY - PITCH.PEN_HALF), PITCH.PEN_DEPTH * s, PITCH.PEN_HALF * 2 * s);
  }
  ctx.restore();

  // Closed walls: thick border with gaps only at the goal mouths.
  ctx.strokeStyle = doubleActive ? '#F97316' : '#F8FAFC';
  ctx.lineWidth = Math.max(2.5, 4 * s);
  ctx.lineJoin = 'round';
  const wallSeg = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(px(x1), py(y1));
    ctx.lineTo(px(x2), py(y2));
    ctx.stroke();
  };
  wallSeg(c, 0, PITCH.W - c, 0);
  wallSeg(PITCH.W - c, PITCH.H, c, PITCH.H);
  wallSeg(0, c, 0, PITCH.CY - leftGoalHalf);
  wallSeg(0, PITCH.CY + leftGoalHalf, 0, PITCH.H - c);
  wallSeg(PITCH.W, c, PITCH.W, PITCH.CY - rightGoalHalf);
  wallSeg(PITCH.W, PITCH.CY + rightGoalHalf, PITCH.W, PITCH.H - c);
  // Chamfered corners.
  wallSeg(c, 0, 0, c);
  wallSeg(PITCH.W - c, 0, PITCH.W, c);
  wallSeg(PITCH.W, PITCH.H - c, PITCH.W - c, PITCH.H);
  wallSeg(c, PITCH.H, 0, PITCH.H - c);

  // Normal-football markings.
  ctx.strokeStyle = 'rgba(248,250,252,0.85)';
  ctx.lineWidth = Math.max(1.6, 2.6 * s);
  wallSeg(PITCH.CX, 0, PITCH.CX, PITCH.H); // halfway line
  ctx.beginPath();
  ctx.arc(px(PITCH.CX), py(PITCH.CY), 78 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(248,250,252,0.9)';
  ctx.beginPath();
  ctx.arc(px(PITCH.CX), py(PITCH.CY), Math.max(2, 4 * s), 0, Math.PI * 2);
  ctx.fill();
  for (const team of [0, 1] as TeamIdx[]) {
    const lineX = team === 0 ? 0 : PITCH.W;
    const innerX = team === 0 ? PITCH.PEN_DEPTH : PITCH.W - PITCH.PEN_DEPTH;
    const spotX = team === 0 ? 112 : PITCH.W - 112;
    ctx.strokeStyle = 'rgba(248,250,252,0.75)';
    ctx.beginPath();
    ctx.moveTo(px(lineX), py(PITCH.CY - PITCH.PEN_HALF));
    ctx.lineTo(px(innerX), py(PITCH.CY - PITCH.PEN_HALF));
    ctx.lineTo(px(innerX), py(PITCH.CY + PITCH.PEN_HALF));
    ctx.lineTo(px(lineX), py(PITCH.CY + PITCH.PEN_HALF));
    ctx.stroke();
    // Six-yard box + penalty spot + D arc.
    const sixDepth = 62;
    const sixHalf = 92;
    const sixInner = team === 0 ? sixDepth : PITCH.W - sixDepth;
    ctx.beginPath();
    ctx.moveTo(px(lineX), py(PITCH.CY - sixHalf));
    ctx.lineTo(px(sixInner), py(PITCH.CY - sixHalf));
    ctx.lineTo(px(sixInner), py(PITCH.CY + sixHalf));
    ctx.lineTo(px(lineX), py(PITCH.CY + sixHalf));
    ctx.stroke();
    ctx.fillStyle = 'rgba(248,250,252,0.9)';
    ctx.beginPath();
    ctx.arc(px(spotX), py(PITCH.CY), Math.max(2, 3.6 * s), 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    const arcStart = team === 0 ? -0.95 : Math.PI - 0.95;
    const arcEnd = team === 0 ? 0.95 : Math.PI + 0.95;
    ctx.arc(px(spotX), py(PITCH.CY), 74 * s, arcStart, arcEnd, team === 1);
    ctx.stroke();
  }

  drawGoal(ctx, d, 'left', leftGoalHalf, leftHex, wideLeft, goalRipple?.side === 'left' ? goalRipple.frac : 0);
  drawGoal(ctx, d, 'right', rightGoalHalf, rightHex, wideRight, goalRipple?.side === 'right' ? goalRipple.frac : 0);
}

interface PlayerDrawState {
  hasBall: boolean;
  isKeeper: boolean;
  isHolder: boolean;
  holdRemainingMs: number;
  aimDx: number;
  aimDy: number;
  aimPull: number; // effective (charged) pull, 0 when not aiming
  now: number;
  teamHex: string;
  reducedMotion: boolean;
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  d: DrawHelpers,
  p: StreetPlayerEntity,
  st: PlayerDrawState
) {
  const { px, py, s } = d;
  const cx = px(p.x);
  const cy = py(p.y);
  const pr = PLAYER_R * s;
  const isFrozen = p.frozenUntil > st.now;
  const isDashing = p.dashUntil > st.now;
  const hasFire = p.fireUntil > st.now;
  const hasTurbo = p.turboUntil > st.now;

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.40)';
  ctx.beginPath();
  ctx.ellipse(cx + 2 * s, cy + 4 * s, pr * 0.95, pr * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();

  // Possession ring.
  if (st.hasBall) {
    const pulse = st.reducedMotion ? 0 : Math.sin(st.now * 0.012) * 0.1;
    ctx.strokeStyle = st.teamHex;
    ctx.lineWidth = Math.max(2.4, 3.4 * s);
    ctx.beginPath();
    ctx.arc(cx, cy, pr * (1.42 + pulse), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Aim arrow (dashed short path) + power arc.
  if (st.aimPull > AIM_SHOW_PULL_MIN && !isFrozen) {
    const pull = Math.min(1, st.aimPull);
    const willFire = pull >= RELEASE_PULL_MIN || st.isHolder;
    const powerColor = hasFire && st.hasBall && willFire ? '#F97316' : getAimPowerColor(Math.max(pull, st.isHolder ? 0.5 : 0));
    const startDist = (PLAYER_R + 6) * s;
    const len = (st.hasBall ? 46 + pull * 86 : 32 + pull * 42) * s;
    const x0 = cx + st.aimDx * startDist;
    const y0 = cy + st.aimDy * startDist;
    const x1 = cx + st.aimDx * (startDist + len);
    const y1 = cy + st.aimDy * (startDist + len);
    const ang = Math.atan2(st.aimDy, st.aimDx);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = willFire ? powerColor : 'rgba(148,163,184,0.8)';
    ctx.lineWidth = Math.max(2.2, (st.hasBall ? 4.4 : 3) * s) * (0.65 + pull * 0.6);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);
    const head = Math.max(6, (8 + pull * 6) * s);
    ctx.fillStyle = willFire ? powerColor : '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(x1 + Math.cos(ang) * head, y1 + Math.sin(ang) * head);
    ctx.lineTo(x1 + Math.cos(ang + 2.4) * head, y1 + Math.sin(ang + 2.4) * head);
    ctx.lineTo(x1 + Math.cos(ang - 2.4) * head, y1 + Math.sin(ang - 2.4) * head);
    ctx.closePath();
    ctx.fill();
    // Power arc around the player.
    ctx.strokeStyle = 'rgba(15,23,42,0.65)';
    ctx.lineWidth = Math.max(3, 4.5 * s);
    ctx.beginPath();
    ctx.arc(cx, cy, pr + 9 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = powerColor;
    ctx.beginPath();
    ctx.arc(cx, cy, pr + 9 * s, -Math.PI / 2, -Math.PI / 2 + pull * Math.PI * 2);
    ctx.stroke();
    if (st.hasBall && willFire) {
      ctx.font = `900 ${Math.max(10, Math.round(13 * s))}px Cairo, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(15,23,42,0.92)';
      const label = st.isHolder
        ? `🧤${Math.round((0.5 + pull * 0.35) * 100)}%`
        : `⚡${Math.round(pull * 100)}%`;
      const labelY = p.isTop ? cy - pr - 16 * s : cy + pr + 20 * s;
      ctx.strokeText(label, cx, labelY);
      ctx.fillStyle = powerColor;
      ctx.fillText(label, cx, labelY);
    }
    ctx.restore();
  }

  // Body: team 0 = circle, team 1 = diamond, so teams read by shape too.
  ctx.save();
  ctx.translate(cx, cy);
  if (hasFire || hasTurbo) {
    ctx.strokeStyle = hasFire ? 'rgba(249,115,22,0.9)' : 'rgba(250,204,21,0.95)';
    ctx.lineWidth = Math.max(2.2, 4 * s);
    ctx.beginPath();
    ctx.arc(0, 0, pr + 6 * s, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = isFrozen ? '#38BDF8' : st.teamHex;
  ctx.lineWidth = Math.max(2, 3.2 * s);
  ctx.beginPath();
  ctx.arc(0, 0, pr + 3 * s, 0, Math.PI * 2);
  ctx.stroke();
  if (isDashing) {
    ctx.save();
    ctx.rotate(p.angle);
    ctx.fillStyle = st.teamHex;
    ctx.beginPath();
    ctx.roundRect(-pr * 1.4, -pr * 0.38, pr * 0.8, pr * 0.76, 3);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = isFrozen ? '#BAE6FD' : p.hex;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = Math.max(1.8, 2.6 * s);
  ctx.beginPath();
  if (p.teamIdx === 0) {
    ctx.arc(0, 0, pr, 0, Math.PI * 2);
  } else {
    const r = pr * 1.08;
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  // Facing nose.
  ctx.save();
  ctx.rotate(p.angle);
  ctx.fillStyle = p.darkHex;
  ctx.beginPath();
  ctx.moveTo(pr * 1.02, 0);
  ctx.lineTo(pr * 0.45, -pr * 0.34);
  ctx.lineTo(pr * 0.45, pr * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Shirt number (upright for bottom players, flipped for top players).
  ctx.save();
  if (p.isTop) ctx.rotate(Math.PI);
  ctx.font = `900 ${Math.max(10, Math.round(15 * s))}px Cairo, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(15,23,42,0.85)';
  ctx.strokeText(String(p.idxInTeam + 1), 0, 1);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(String(p.idxInTeam + 1), 0, 1);
  ctx.restore();
  ctx.restore();

  if (isFrozen) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(56,189,248,0.34)';
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-pr - 3, -pr - 3, (pr + 3) * 2, (pr + 3) * 2, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Gloves badge for the designated keeper; holder gets countdown ring+number.
  if (st.isKeeper || st.isHolder) {
    ctx.save();
    ctx.font = `${Math.max(13, Math.round(19 * s))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const gx = cx + (forwardDir(p.teamIdx) > 0 ? pr * 0.95 : -pr * 0.95);
    ctx.fillText('🧤', gx, cy - pr * 0.8);
    ctx.restore();
  }
  if (st.isHolder) {
    const frac = Math.max(0, Math.min(1, st.holdRemainingMs / GLOVES.HOLD_MS));
    const color = frac > 0.5 ? '#22C55E' : frac > 0.24 ? '#FACC15' : '#EF4444';
    ctx.save();
    ctx.strokeStyle = 'rgba(15,23,42,0.7)';
    ctx.lineWidth = Math.max(3.5, 5.5 * s);
    ctx.beginPath();
    ctx.arc(cx, cy, pr + 15 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, pr + 15 * s, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    const num = String(Math.max(1, Math.ceil(st.holdRemainingMs / 1000)));
    ctx.translate(cx, p.isTop ? cy + pr + 30 * s : cy - pr - 30 * s);
    if (p.isTop) ctx.rotate(Math.PI);
    ctx.font = `900 ${Math.max(15, Math.round(22 * s))}px Cairo, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15,23,42,0.95)';
    ctx.strokeText(num, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(num, 0, 0);
    ctx.restore();
  }

  // Name tag; top-side players read it rotated 180 (they sit opposite).
  ctx.save();
  ctx.translate(cx, p.isTop ? cy + pr + 14 * s : cy - pr - 12 * s);
  if (p.isTop) ctx.rotate(Math.PI);
  ctx.font = `900 ${Math.max(9, Math.round(12 * s))}px Cairo, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(15,23,42,0.92)';
  const tag = hasFire ? `🔥 ${p.name}` : hasTurbo ? `⚡ ${p.name}` : isFrozen ? `❄️ ${p.name}` : p.name;
  ctx.strokeText(tag, 0, 0);
  ctx.fillStyle = st.hasBall ? '#FACC15' : '#F8FAFC';
  ctx.fillText(tag, 0, 0);
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, d: DrawHelpers, b: StreetBall, now: number) {
  if (!b.visible) return;
  const { px, py, s } = d;
  const cx = px(b.x);
  const cy = py(b.y);
  const br = BALL_R * s;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(cx + 2, cy + 3 * s, br * 0.95, br * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  if (b.isFire) {
    const pulse = 1 + Math.sin(now * 0.025) * 0.14;
    ctx.fillStyle = 'rgba(249,115,22,0.36)';
    ctx.beginPath();
    ctx.arc(cx, cy, br * 1.8 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(b.spin);
  ctx.fillStyle = b.isFire ? '#FEF08A' : '#FFFFFF';
  ctx.strokeStyle = b.isFire ? '#EA580C' : '#0F172A';
  ctx.lineWidth = Math.max(1.8, 2.8 * s);
  ctx.beginPath();
  ctx.arc(0, 0, br, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = b.isFire ? '#DC2626' : '#0F172A';
  ctx.beginPath();
  ctx.arc(0, 0, br * 0.34, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const ang = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * br * 0.68, Math.sin(ang) * br * 0.68, br * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export const StreetSoccerGame: React.FC<StreetSoccerGameProps> = ({
  players,
  onApplyDeltas,
  onExitToArcadeHub,
  onTournamentFinish,
  onUpdatePlayerName,
  onAssignSeat,
  onEditPlayers,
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
    teamIdx: TeamIdx;
    scorerName: string | null;
    points: number;
  } | null>(null);
  const [activePowerNotice, setActivePowerNotice] = useState<string | null>(null);
  const [activePowerHud, setActivePowerHud] = useState<ActivePowerHudItem[]>([]);
  const [muted, setMuted] = useState<boolean>(() => soundManager.isMuted());
  // Who has the ball right now ('free' = loose). Simultaneous real-time game,
  // so possession is the honest equivalent of a turn indicator.
  const [possession, setPossession] = useState<
    { name: string; teamIdx: TeamIdx; glove: boolean } | 'free' | null
  >(null);
  const [reducedMotion] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);

  const isRoundActive = phase === 'COUNTDOWN' || phase === 'PLAYING';
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const { isRotatedPortrait } = useForceLandscape(isRoundActive);
  useArcadeTouchLock(isRoundActive, arenaRef);
  useNavigationGuard(isRoundActive, () => setShowExitConfirm(true));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logicalSizeRef = useRef<{ w: number; h: number }>({ w: 680, h: 360 });
  const entitiesRef = useRef<StreetPlayerEntity[]>([]);
  const ballRef = useRef<StreetBall>(freshBall());
  const ballTrailRef = useRef<Array<{ x: number; y: number; fire: boolean; alpha: number }>>([]);
  const cratesRef = useRef<StreetPowerCrate[]>([]);
  const particlesRef = useRef<StreetParticle[]>([]);
  const ringEffectsRef = useRef<StreetRingEffect[]>([]);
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
  const goalRippleRef = useRef<{ side: 'left' | 'right'; until: number } | null>(null);
  const goalFlashUntilRef = useRef<number>(0);
  const shakeUntilRef = useRef<number>(0);
  const shakeMagRef = useRef<number>(0);
  const lastHudSyncMsRef = useRef<number>(0);
  const lastHudKeyRef = useRef<string>('');
  const nextCrateAtRef = useRef<number>(0);
  const nextCrateIdRef = useRef<number>(1);
  const lastBounceSoundAtRef = useRef<number>(0);

  // Gloves simulation state + game clock. simNow only advances while PLAYING,
  // so the 5s hold is measured in game time (no setTimeout, no tab drift).
  // The match clock pauses during a hold (pausedMs), and the logic layer adds
  // player/team cooldowns + no-re-catch-until-opponent-touch on top.
  const glovesRef = useRef<GloveState>(createGloveState());
  const simNowRef = useRef<number>(0);
  const pausedMsRef = useRef<number>(0);

  const joysRef = useRef<Record<number, JoystickState>>({});
  const joyRectCacheRef = useRef<Record<number, DOMRect>>({});
  const joyRingRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const joyKnobRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const pointerToPlayerRef = useRef<Map<number, number>>(new Map());
  const possessionKeyRef = useRef<string>('none');

  const cornerDefs = React.useMemo(
    () =>
      resolveCornerPlacements(players).map((placement) => ({
        ...placement,
        teamIdx: (placement.slot.includes('left') ? 0 : 1) as TeamIdx,
      })),
    [players]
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

  useEffect(() => soundManager.subscribe(setMuted), []);

  useEffect(() => {
    if (isRoundActive) soundManager.startMusic('arcade');
    else soundManager.stopMusic();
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
    (pIdx: number, kx: number, ky: number, active: boolean, pull = 0) => {
      const knob = joyKnobRefs.current[pIdx];
      const ring = joyRingRefs.current[pIdx];
      if (knob) {
        knob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0) scale(${
          active ? 1.05 + pull * 0.3 : 1
        })`;
      }
      if (ring) {
        ring.style.background = active
          ? `conic-gradient(${getAimPowerColor(pull)} ${Math.round(pull * 360)}deg, rgba(15, 23, 42, 0.8) 0deg)`
          : 'rgba(15, 23, 42, 0.52)';
      }
    },
    []
  );

  const showPowerToast = useCallback((msg: string) => {
    setActivePowerNotice(msg);
    if (powerNoticeTimerRef.current) window.clearTimeout(powerNoticeTimerRef.current);
    powerNoticeTimerRef.current = window.setTimeout(() => setActivePowerNotice(null), 2200);
  }, []);

  const resetPositions = useCallback(() => {
    entitiesRef.current.forEach((p) => {
      const sameTeam = entitiesRef.current.filter((e) => e.teamIdx === p.teamIdx);
      const yOff = sameTeam.length === 1 ? 0 : p.idxInTeam === 0 ? -PITCH.H * 0.22 : PITCH.H * 0.22;
      p.x = p.teamIdx === 0 ? PITCH.W * 0.26 : PITCH.W * 0.74;
      p.y = PITCH.CY + yOff;
      p.vx = 0;
      p.vy = 0;
      p.angle = p.teamIdx === 0 ? 0 : Math.PI;
      p.dashUntil = 0;
      p.stunCooldownUntil = 0;
      p.frozenUntil = 0;
      p.fireUntil = 0;
      p.turboUntil = 0;
      p.kickRecoilUntil = 0;
    });
    wideLeftUntilRef.current = 0;
    wideRightUntilRef.current = 0;
    ballTrailRef.current = [];
    ringEffectsRef.current = [];
    goalRippleRef.current = null;
    goalFlashUntilRef.current = 0;
    lastHudKeyRef.current = '';
    setActivePowerHud([]);
    ballRef.current = freshBall();
    glovesRef.current = createGloveState();
  }, []);

  const initMatch = useCallback(() => {
    entitiesRef.current = players.map((p, idx) => {
      const def = cornerDefs[idx];
      const theme = ARCADE_COLORS[p.colorId];
      const teamPlayers = cornerDefs.filter((c) => c.teamIdx === def.teamIdx);
      const idxInTeam = cornerDefs.slice(0, idx + 1).filter((c) => c.teamIdx === def.teamIdx).length - 1;
      const yOff = teamPlayers.length === 1 ? 0 : idxInTeam === 0 ? -PITCH.H * 0.22 : PITCH.H * 0.22;
      return {
        playerIdx: idx,
        teamIdx: def.teamIdx,
        idxInTeam,
        slot: def.slot,
        isTop: def.isTop,
        name: p.name,
        hex: theme.hex,
        darkHex: theme.darkHex,
        x: def.teamIdx === 0 ? PITCH.W * 0.26 : PITCH.W * 0.74,
        y: PITCH.CY + yOff,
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
        kickRecoilUntil: 0,
      };
    });
    ballRef.current = freshBall();
    cratesRef.current = [];
    particlesRef.current = [];
    ringEffectsRef.current = [];
    bannersRef.current = [];
    ballTrailRef.current = [];
    goalRippleRef.current = null;
    goalFlashUntilRef.current = 0;
    shakeUntilRef.current = 0;
    shakeMagRef.current = 0;
    scoresRef.current = [0, 0];
    matchEndLockRef.current = false;
    kickoffPendingRef.current = false;
    wideLeftUntilRef.current = 0;
    wideRightUntilRef.current = 0;
    nextCrateAtRef.current = performance.now() + 5500;
    glovesRef.current = createGloveState();
    simNowRef.current = 0;
    pausedMsRef.current = 0;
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
        active: false,
        downAt: 0,
        lastValidDx: cornerDefs[idx]?.teamIdx === 0 ? 1 : -1,
        lastValidDy: 0,
      };
      applyJoyDom(idx, 0, 0, false);
    });
    joysRef.current = nextJoys;
  }, [players, cornerDefs, matchSeconds, applyJoyDom]);

  useEffect(() => {
    if (!isRoundActive) return;
    const syncSize = () => {
      const canvas = canvasRef.current;
      const arena = arenaRef.current;
      if (!canvas || !arena) return;
      const w = Math.max(320, Math.round(arena.clientWidth || window.innerWidth));
      const h = Math.max(240, Math.round(arena.clientHeight || window.innerHeight));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      logicalSizeRef.current = { w, h };
      const targetBufW = Math.round(w * dpr);
      const targetBufH = Math.round(h * dpr);
      if (canvas.width !== targetBufW || canvas.height !== targetBufH) {
        canvas.width = targetBufW;
        canvas.height = targetBufH;
      }
      if (entitiesRef.current.length === 0) initMatch();
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    if (arenaRef.current) ro.observe(arenaRef.current);
    const raf = requestAnimationFrame(syncSize);
    window.addEventListener('resize', syncSize);
    window.addEventListener('orientationchange', syncSize);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('orientationchange', syncSize);
    };
  }, [isRoundActive, isRotatedPortrait, initMatch]);

  useEffect(() => {
    if (phase !== 'COUNTDOWN') return;
    initMatch();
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
    const winningTeam: TeamIdx | null = s0 > s1 ? 0 : s1 > s0 ? 1 : null;
    if (winningTeam !== null) {
      roundWinsRef.current[winningTeam] += 1;
      setRoundWins([roundWinsRef.current[0], roundWinsRef.current[1]]);
    }
    const roundPts: Record<string, number> = {};
    entitiesRef.current.forEach((e) => {
      roundPts[players[e.playerIdx].id] = winningTeam === e.teamIdx ? 2 : 0;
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
        const finalTeamWin: TeamIdx | null =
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
  }, [players, seriesScores, totalRounds, currentRound, cornerDefs, onApplyDeltas]);

  const applyGloveReleaseToBall = useCallback((release: GloveRelease) => {
    const ball = ballRef.current;
    const holder = entitiesRef.current[release.holderIdx];
    ball.possessorIdx = null;
    ball.lastTouchIdx = release.holderIdx;
    ball.lastTouchTeam = release.team;
    ball.vx = release.vx;
    ball.vy = release.vy;
    ball.isFire = false;
    if (holder) {
      holder.stunCooldownUntil = performance.now() + 220;
      holder.angle = Math.atan2(release.vy, release.vx);
    }
    ringEffectsRef.current.push({
      x: ball.x,
      y: ball.y,
      r: 8,
      maxR: 38,
      color: '#22C55E',
      life: 0.26,
      maxLife: 0.26,
    });
    bannersRef.current.push({
      x: ball.x,
      y: ball.y - 26,
      text: release.reason === 'manual' ? '🧤 رمية الحارس!' : '🧤 الكورة طلعت!',
      color: '#4ADE80',
      life: 1.0,
    });
    soundManager.play('whoosh');
    triggerHaptic(16);
  }, []);

  // Kick / glove throw / dash on joystick release.
  const triggerReleaseAction = useCallback(
    (pIdx: number, aimDx: number, aimDy: number, pullFrac: number) => {
      if (phase !== 'PLAYING' || matchEndLockRef.current) return;
      const p = entitiesRef.current[pIdx];
      if (!p) return;
      const now = performance.now();
      if (p.frozenUntil > now) return;
      const joy = joysRef.current[pIdx];
      const heldMs = joy && joy.downAt > 0 ? now - joy.downAt : 0;
      const effectivePull = chargePower(pullFrac, heldMs);
      const ball = ballRef.current;
      const hasBall = ball.visible && !ball.goalLocked && ball.possessorIdx === pIdx;

      if (hasBall && isGloveHolder(glovesRef.current, pIdx)) {
        const release = manualGloveRelease(
          glovesRef.current,
          simNowRef.current,
          aimDx,
          aimDy,
          effectivePull
        );
        if (release) applyGloveReleaseToBall(release);
        return;
      }

      if (hasBall) {
        const wideLeft = wideLeftUntilRef.current > now;
        const wideRight = wideRightUntilRef.current > now;
        const safePos = carriedBallPos(
          p,
          p.angle,
          wideLeft ? PITCH.GOAL_WIDE_HALF : PITCH.GOAL_HALF,
          wideRight ? PITCH.GOAL_WIDE_HALF : PITCH.GOAL_HALF
        );
        ball.x = Math.max(BALL_R, Math.min(PITCH.W - BALL_R, safePos.x));
        ball.y = safePos.y;
        const hasFire = p.fireUntil > now;
        const speed = hasFire ? 700 + effectivePull * 450 : 380 + effectivePull * 640;
        ball.possessorIdx = null;
        ball.lastTouchIdx = pIdx;
        ball.lastTouchTeam = p.teamIdx;
        noteBallTouch(glovesRef.current, p.teamIdx);
        ball.vx = aimDx * speed;
        ball.vy = aimDy * speed;
        ball.isFire = hasFire;
        p.stunCooldownUntil = now + 220;
        p.kickRecoilUntil = now + 130;
        ringEffectsRef.current.push({
          x: ball.x,
          y: ball.y,
          r: 8,
          maxR: hasFire ? 44 : 30,
          color: hasFire ? '#F97316' : '#FACC15',
          life: 0.24,
          maxLife: 0.24,
        });
        for (let i = 0; i < (hasFire ? 16 : 9); i++) {
          const a = Math.atan2(-aimDy, -aimDx) + (Math.random() - 0.5) * 0.9;
          const sp = 80 + Math.random() * 140;
          particlesRef.current.push({
            x: ball.x,
            y: ball.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            color: hasFire ? '#F97316' : '#FACC15',
            size: hasFire ? 5 : 3.5,
            life: 0.45,
            maxLife: 0.45,
          });
        }
        shakeUntilRef.current = now + (hasFire ? 135 : 85);
        shakeMagRef.current = hasFire ? 5 : 2.6;
        soundManager.play(hasFire ? 'powerup' : 'hit');
        triggerHaptic(hasFire ? 30 : 18);
      } else if (now >= p.dashCooldownUntil) {
        p.dashUntil = now + 170;
        p.dashCooldownUntil = now + 680;
        p.dashVx = aimDx * DASH_SPEED;
        p.dashVy = aimDy * DASH_SPEED;
        p.angle = Math.atan2(aimDy, aimDx);
        ringEffectsRef.current.push({
          x: p.x,
          y: p.y,
          r: 10,
          maxR: 32,
          color: p.hex,
          life: 0.22,
          maxLife: 0.22,
        });
        soundManager.play('bounce');
        triggerHaptic(14);
      }
    },
    [phase, applyGloveReleaseToBall]
  );

  // Per-pointerId multi-touch joysticks. Directions are never inverted for
  // top-side players: everyone pushes toward where they want to go on screen
  // (only their labels are rotated 180).
  const readJoyVector = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, pIdx: number) => {
      const rect = joyRectCacheRef.current[pIdx] ?? e.currentTarget.getBoundingClientRect();
      const { dx: mapDx, dy: mapDy } = mapScreenDeltaToLandscape(
        e.clientX - (rect.left + rect.width / 2),
        e.clientY - (rect.top + rect.height / 2),
        isRotatedPortrait
      );
      const dist = Math.hypot(mapDx, mapDy);
      const clamped = Math.min(dist, JOYSTICK_MAX_R);
      const nx = dist > 0 ? mapDx / dist : 0;
      const ny = dist > 0 ? mapDy / dist : 0;
      return { nx, ny, pull: clamped / JOYSTICK_MAX_R, kx: nx * clamped, ky: ny * clamped };
    },
    [isRotatedPortrait]
  );

  const handleJoyDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, pIdx: number) => {
      e.preventDefault();
      e.stopPropagation();
      soundManager.unlock();
      if (phase !== 'PLAYING') return;
      // One pointer per player: a second finger on the same stick is ignored.
      for (const owner of pointerToPlayerRef.current.values()) {
        if (owner === pIdx) return;
      }
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      pointerToPlayerRef.current.set(e.pointerId, pIdx);
      joyRectCacheRef.current[pIdx] = e.currentTarget.getBoundingClientRect();
      const v = readJoyVector(e, pIdx);
      const prev = joysRef.current[pIdx];
      joysRef.current[pIdx] = {
        dx: v.nx * v.pull,
        dy: v.ny * v.pull,
        active: true,
        downAt: performance.now(),
        lastValidDx: v.pull > 0.14 ? v.nx : prev?.lastValidDx ?? (cornerDefs[pIdx]?.teamIdx === 0 ? 1 : -1),
        lastValidDy: v.pull > 0.14 ? v.ny : prev?.lastValidDy ?? 0,
      };
      applyJoyDom(pIdx, v.kx, v.ky, true, v.pull);
    },
    [phase, cornerDefs, applyJoyDom, readJoyVector]
  );

  const handleJoyMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const pIdx = pointerToPlayerRef.current.get(e.pointerId);
      if (pIdx === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      const v = readJoyVector(e, pIdx);
      const prev = joysRef.current[pIdx];
      joysRef.current[pIdx] = {
        dx: v.nx * v.pull,
        dy: v.ny * v.pull,
        active: true,
        downAt: prev?.downAt ?? performance.now(),
        lastValidDx: v.pull > 0.18 ? v.nx : prev?.lastValidDx ?? 1,
        lastValidDy: v.pull > 0.18 ? v.ny : prev?.lastValidDy ?? 0,
      };
      applyJoyDom(pIdx, v.kx, v.ky, true, v.pull);
    },
    [applyJoyDom, readJoyVector]
  );

  const resetJoy = useCallback(
    (pIdx: number) => {
      const joy = joysRef.current[pIdx];
      joysRef.current[pIdx] = {
        dx: 0,
        dy: 0,
        active: false,
        downAt: 0,
        lastValidDx: joy?.lastValidDx ?? 1,
        lastValidDy: joy?.lastValidDy ?? 0,
      };
      applyJoyDom(pIdx, 0, 0, false);
    },
    [applyJoyDom]
  );

  const handleJoyUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const pIdx = pointerToPlayerRef.current.get(e.pointerId);
      if (pIdx === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      // Measure the release point itself: pulling back into the grey zone
      // before letting go cancels the kick/dash/throw.
      const v = readJoyVector(e, pIdx);
      const joy = joysRef.current[pIdx];
      const aimDx = v.pull > 0.05 ? v.nx : joy?.lastValidDx ?? (cornerDefs[pIdx]?.teamIdx === 0 ? 1 : -1);
      const aimDy = v.pull > 0.05 ? v.ny : joy?.lastValidDy ?? 0;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      pointerToPlayerRef.current.delete(e.pointerId);
      delete joyRectCacheRef.current[pIdx];
      if (v.pull >= RELEASE_PULL_MIN) {
        triggerReleaseAction(pIdx, aimDx, aimDy, Math.min(1, v.pull));
      }
      resetJoy(pIdx);
    },
    [cornerDefs, readJoyVector, triggerReleaseAction, resetJoy]
  );

  const handleJoyCancel = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const pIdx = pointerToPlayerRef.current.get(e.pointerId);
      if (pIdx === undefined) return;
      pointerToPlayerRef.current.delete(e.pointerId);
      delete joyRectCacheRef.current[pIdx];
      resetJoy(pIdx);
    },
    [resetJoy]
  );

  // Main physics + canvas loop (fixed top-down camera, whole pitch visible)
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
      const { w, h } = logicalSizeRef.current;
      const dpr = Math.max(1, canvas.width / Math.max(1, w));
      const wideLeft = wideLeftUntilRef.current > now;
      const wideRight = wideRightUntilRef.current > now;
      const leftGoalHalf = wideLeft ? PITCH.GOAL_WIDE_HALF : PITCH.GOAL_HALF;
      const rightGoalHalf = wideRight ? PITCH.GOAL_WIDE_HALF : PITCH.GOAL_HALF;
      const frame = getPitchFrame(w, h);
      const ball = ballRef.current;
      const gloves = glovesRef.current;

      if (phase === 'COUNTDOWN') {
        matchStartMs = now;
        pausedMsRef.current = 0;
      }
      if (phase === 'PLAYING') {
        simNowRef.current += dt * 1000;
        // Anti-stall: the match clock pauses while a keeper holds the ball,
        // so holding can never burn the clock; the 5s glove deadline (game
        // clock) still forces a release.
        if (gloves.holderIdx !== null && !matchEndLockRef.current) {
          pausedMsRef.current += dt * 1000;
        }
      }
      const simNow = simNowRef.current;

      // Power HUD sync (throttled)
      if (phase === 'PLAYING' && now - lastHudSyncMsRef.current >= 200) {
        lastHudSyncMsRef.current = now;
        const hudList: ActivePowerHudItem[] = [];
        const maxFire = Math.max(0, ...entitiesRef.current.map((e) => e.fireUntil - now));
        if (maxFire > 0) hudList.push({ key: 'fire', emoji: '🔥', label: 'شوتة نار', secLeft: Math.ceil(maxFire / 1000), color: '#F97316' });
        const maxWide = Math.max(0, wideLeftUntilRef.current - now, wideRightUntilRef.current - now);
        if (maxWide > 0) hudList.push({ key: 'wide', emoji: '🥅', label: 'جون واسع', secLeft: Math.ceil(maxWide / 1000), color: '#22C55E' });
        const maxFreeze = Math.max(0, ...entitiesRef.current.map((e) => e.frozenUntil - now));
        if (maxFreeze > 0) hudList.push({ key: 'freeze', emoji: '❄️', label: 'تجميد', secLeft: Math.ceil(maxFreeze / 1000), color: '#38BDF8' });
        const maxTurbo = Math.max(0, ...entitiesRef.current.map((e) => e.turboUntil - now));
        if (maxTurbo > 0) hudList.push({ key: 'turbo', emoji: '⚡', label: 'توربو', secLeft: Math.ceil(maxTurbo / 1000), color: '#FACC15' });
        const hudKey = hudList.map((i) => `${i.key}:${i.secLeft}`).join('|');
        if (hudKey !== lastHudKeyRef.current) {
          lastHudKeyRef.current = hudKey;
          setActivePowerHud(hudList);
        }
      }

      cratesRef.current = cratesRef.current.filter((c) => now - c.spawnedAt < 12000);

      // 1. Match timer (paused during glove holds) + double points + golden goal
      let doubleActiveNow = false;
      if (phase === 'PLAYING' && !matchEndLockRef.current) {
        const elapsed = (now - matchStartMs - pausedMsRef.current) / 1000;
        const rem = Math.max(0, Math.ceil(matchSeconds - elapsed));
        if (rem !== lastShownSec) {
          lastShownSec = rem;
          setSecondsLeft(rem);
          if (rem <= 5 && rem > 0 && gloves.holderIdx === null) soundManager.play('tickUrgent');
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

      // 2. Power-up crates: neutral midfield band only, spawn-safe exclusions
      if (
        phase === 'PLAYING' &&
        !matchEndLockRef.current &&
        !kickoffPendingRef.current &&
        now >= nextCrateAtRef.current &&
        cratesRef.current.length < 2
      ) {
        let spot: { x: number; y: number } | null = null;
        for (let attempt = 0; attempt < 28 && !spot; attempt++) {
          const x = PITCH.W * (0.32 + Math.random() * 0.36);
          const y = 70 + Math.random() * (PITCH.H - 140);
          if (isCrateSpotSafe(x, y, ball.visible ? ball : null, entitiesRef.current, cratesRef.current)) {
            spot = { x, y };
          }
        }
        if (!spot) {
          outer: for (const xOff of [0, 120, -120, 180, -180]) {
            for (const yOff of [-150, 150, -80, 80, 0]) {
              const x = PITCH.CX + xOff;
              const y = PITCH.CY + yOff;
              if (isCrateSpotSafe(x, y, ball.visible ? ball : null, entitiesRef.current, cratesRef.current)) {
                spot = { x, y };
                break outer;
              }
            }
          }
        }
        if (spot) {
          const types: StreetPowerType[] = ['fire_shot', 'goal_resize', 'freeze_opp', 'turbo_boost'];
          cratesRef.current.push({
            id: nextCrateIdRef.current++,
            type: types[Math.floor(Math.random() * types.length)],
            x: spot.x,
            y: spot.y,
            spawnedAt: now,
          });
          nextCrateAtRef.current = now + 8500 + Math.random() * 3500;
        } else {
          nextCrateAtRef.current = now + 1200;
        }
      }

      // 3. Player movement + crate pickup
      if (phase === 'PLAYING' && !matchEndLockRef.current) {
        entitiesRef.current.forEach((p, idx) => {
          const frozen = p.frozenUntil > now;
          const joy = joysRef.current[idx];
          const holding = isGloveHolder(gloves, idx);
          if (frozen) {
            p.vx = 0;
            p.vy = 0;
          } else if (holding) {
            // Planted keeper: dragging aims the throw, it does not run.
            // (Being bumped out of place / frozen / leaving the area still
            // forces a release via tickGloves.)
            p.vx = 0;
            p.vy = 0;
            if (joy && joy.active && Math.hypot(joy.dx, joy.dy) > 0.15) {
              const aim = clampForwardAim(p.teamIdx, joy.dx, joy.dy);
              p.angle = Math.atan2(aim.dy, aim.dx);
            } else {
              p.angle = p.teamIdx === 0 ? 0 : Math.PI;
            }
          } else if (p.dashUntil > now) {
            p.vx = p.dashVx;
            p.vy = p.dashVy;
            if (Math.random() < 0.65) {
              particlesRef.current.push({
                x: p.x, y: p.y, vx: -p.vx * 0.15, vy: -p.vy * 0.15,
                color: p.teamIdx === 0 ? teamThemes.left.hex : teamThemes.right.hex,
                size: 4, life: 0.25, maxLife: 0.25,
              });
            }
          } else if (joy && joy.active) {
            const hasBall = ball.visible && ball.possessorIdx === idx;
            const turboMult = p.turboUntil > now ? 1.35 : 1;
            const speed = (hasBall ? RUN_SPEED * 0.92 : RUN_SPEED) * turboMult;
            const joyMag = Math.hypot(joy.dx, joy.dy);
            const curved = joyMag > 0.01 ? Math.pow(joyMag, 0.65) / joyMag : 0;
            p.vx = joy.dx * curved * speed;
            p.vy = joy.dy * curved * speed;
            if (joyMag > 0.15) p.angle = Math.atan2(joy.dy, joy.dx);
          } else {
            p.vx *= 0.78;
            p.vy *= 0.78;
          }

          const moveDist = Math.hypot(p.vx, p.vy) * dt;
          const moveSteps = Math.max(1, Math.min(6, Math.ceil(moveDist / (PLAYER_R * 0.5))));
          for (let ms = 0; ms < moveSteps; ms++) {
            p.x += (p.vx * dt) / moveSteps;
            p.y += (p.vy * dt) / moveSteps;
            constrainPlayerToPitch(p);
          }

          for (let cIdx = cratesRef.current.length - 1; cIdx >= 0; cIdx--) {
            const crate = cratesRef.current[cIdx];
            if (Math.hypot(p.x - crate.x, p.y - crate.y) <= PLAYER_R + CRATE_R) {
              const meta = POWER_META[crate.type];
              const dur = POWER_DURATIONS_MS[crate.type];
              soundManager.play('powerup');
              triggerHaptic(28);
              bannersRef.current.push({ x: crate.x, y: crate.y - 16, text: `${meta.emoji} ${meta.label}`, color: meta.color, life: 1.25 });
              for (let k = 0; k < 14; k++) {
                const a = (k / 14) * Math.PI * 2 + Math.random() * 0.25;
                const sp = 75 + Math.random() * 145;
                particlesRef.current.push({
                  x: crate.x, y: crate.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                  color: k % 3 === 0 ? '#FFFFFF' : meta.color,
                  size: 3.5 + Math.random() * 2, life: 0.42, maxLife: 0.42,
                });
              }
              showPowerToast(`${meta.emoji} ${p.name}: ${meta.label}`);
              if (crate.type === 'fire_shot') p.fireUntil = now + dur;
              else if (crate.type === 'goal_resize') {
                if (p.teamIdx === 0) wideRightUntilRef.current = now + dur;
                else wideLeftUntilRef.current = now + dur;
              } else if (crate.type === 'freeze_opp') {
                entitiesRef.current.forEach((other) => {
                  if (other.teamIdx !== p.teamIdx) other.frozenUntil = now + dur;
                });
              } else if (crate.type === 'turbo_boost') p.turboUntil = now + dur;
              cratesRef.current.splice(cIdx, 1);
            }
          }
        });

        // Bumps + dash steals (a glove holder cannot be robbed)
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
              if (a.teamIdx !== b.teamIdx && ball.possessorIdx !== null && gloves.holderIdx === null) {
                if (a.dashUntil > now && ball.possessorIdx === j) {
                  ball.possessorIdx = i;
                  ball.lastTouchIdx = i;
                  ball.lastTouchTeam = a.teamIdx;
                  noteBallTouch(gloves, a.teamIdx);
                  b.stunCooldownUntil = now + 700;
                  soundManager.play('hit');
                } else if (b.dashUntil > now && ball.possessorIdx === i) {
                  ball.possessorIdx = j;
                  ball.lastTouchIdx = j;
                  ball.lastTouchTeam = b.teamIdx;
                  noteBallTouch(gloves, b.teamIdx);
                  a.stunCooldownUntil = now + 700;
                  soundManager.play('hit');
                }
              }
            }
          }
        }
        for (const p of entitiesRef.current) constrainPlayerToPitch(p);
      }

      // 4. Gloves hold tick: countdown ticks, expiry / movement / exit release
      if (phase === 'PLAYING' && gloves.holderIdx !== null) {
        const holder = entitiesRef.current[gloves.holderIdx];
        const result = tickGloves(
          gloves,
          simNow,
          holder
            ? { x: holder.x, y: holder.y, vx: holder.vx, vy: holder.vy, frozen: holder.frozenUntil > now }
            : null
        );
        if (result.kind === 'tick') {
          soundManager.play(result.second === 3 ? 'tick' : 'tickUrgent');
          triggerHaptic(result.second === 1 ? 22 : 10);
        } else if (result.kind === 'release') {
          applyGloveReleaseToBall(result.release);
        }
      }

      // 5. Ball physics: dribble / glove hold / loose ball with swept keeper
      // contact, post collisions, chamfered closed walls, goal detection.
      if (phase === 'PLAYING' && !matchEndLockRef.current && ball.visible && !ball.goalLocked) {
        const playWallBounce = () => {
          if (now - lastBounceSoundAtRef.current >= 55) {
            lastBounceSoundAtRef.current = now;
            soundManager.play('wallBounce');
          }
        };
        const posts = [
          { x: 0, y: PITCH.CY - leftGoalHalf },
          { x: 0, y: PITCH.CY + leftGoalHalf },
          { x: PITCH.W, y: PITCH.CY - rightGoalHalf },
          { x: PITCH.W, y: PITCH.CY + rightGoalHalf },
        ];

        if (ball.possessorIdx !== null) {
          const owner = entitiesRef.current[ball.possessorIdx];
          if (!owner || (owner.frozenUntil > now && !isGloveHolder(gloves, owner.playerIdx))) {
            ball.possessorIdx = null;
            ball.vx = 0;
            ball.vy = 0;
          } else {
            const pos = carriedBallPos(owner, owner.angle, leftGoalHalf, rightGoalHalf);
            ball.x = pos.x;
            ball.y = pos.y;
            ball.vx = owner.vx;
            ball.vy = owner.vy;
            ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.08;
            ball.stuckMs = 0;
            ball.isFire = owner.fireUntil > now && !isGloveHolder(gloves, owner.playerIdx);
          }
        }

        if (ball.possessorIdx === null) {
          const drag = Math.pow(0.986, dt * 60);
          ball.vx *= drag;
          ball.vy *= drag;
          const spd = Math.hypot(ball.vx, ball.vy);
          if (spd < 6) {
            ball.vx = 0;
            ball.vy = 0;
          }
          ball.spin += spd * dt * 0.06;
          if (spd > 150) {
            ballTrailRef.current.push({ x: ball.x, y: ball.y, fire: ball.isFire, alpha: ball.isFire ? 0.65 : 0.38 });
            if (ballTrailRef.current.length > 14) ballTrailRef.current.shift();
          }
          if (ball.isFire && spd > 180 && Math.random() < 0.85) {
            particlesRef.current.push({
              x: ball.x, y: ball.y,
              vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
              color: Math.random() < 0.5 ? '#F97316' : '#FACC15',
              size: 4.5, life: 0.3, maxLife: 0.3,
            });
          }

          const snapshots = entitiesRef.current.map((e) => ({
            idx: e.playerIdx,
            team: e.teamIdx,
            x: e.x,
            y: e.y,
            frozen: e.frozenUntil > now,
          }));
          const subSteps = Math.max(1, Math.min(16, Math.ceil((spd * dt) / (BALL_R * 0.35))));
          const subDt = dt / subSteps;
          for (let stepIdx = 0; stepIdx < subSteps; stepIdx++) {
            const prevX = ball.x;
            const prevY = ball.y;
            ball.x += ball.vx * subDt;
            ball.y += ball.vy * subDt;

            // Swept goalkeeper-gloves contact (catch or parry).
            const contact = evaluateKeeperContact(gloves, simNow, snapshots, prevX, prevY, ball);
            if (contact.kind === 'catch') {
              const keeper = entitiesRef.current[contact.keeperIdx];
              ball.possessorIdx = contact.keeperIdx;
              ball.lastTouchIdx = contact.keeperIdx;
              ball.lastTouchTeam = contact.team;
              noteBallTouch(gloves, contact.team);
              ball.vx = 0;
              ball.vy = 0;
              ball.isFire = false;
              if (keeper) {
                const pos = carriedBallPos(keeper, keeper.teamIdx === 0 ? 0 : Math.PI, leftGoalHalf, rightGoalHalf);
                ball.x = pos.x;
                ball.y = pos.y;
                bannersRef.current.push({ x: keeper.x, y: keeper.y - 34, text: '🧤 مسكها!', color: '#4ADE80', life: 1.1 });
              }
              ringEffectsRef.current.push({ x: ball.x, y: ball.y, r: 8, maxR: 42, color: '#22C55E', life: 0.3, maxLife: 0.3 });
              soundManager.play('catch');
              triggerHaptic(24);
              break;
            }
            if (contact.kind === 'parry') {
              ball.vx = contact.vx;
              ball.vy = contact.vy;
              ball.lastTouchIdx = contact.keeperIdx;
              ball.lastTouchTeam = contact.team;
              noteBallTouch(gloves, contact.team);
              ball.isFire = false;
              const keeper = entitiesRef.current[contact.keeperIdx];
              if (keeper) {
                keeper.stunCooldownUntil = now + 500;
                bannersRef.current.push({ x: keeper.x, y: keeper.y - 34, text: '🧤 صدّها!', color: '#FACC15', life: 1.0 });
              }
              ringEffectsRef.current.push({ x: ball.x, y: ball.y, r: 8, maxR: 38, color: '#FACC15', life: 0.26, maxLife: 0.26 });
              soundManager.play('hit');
              triggerHaptic(20);
            }

            // Goal posts.
            for (const pt of posts) {
              const dx = ball.x - pt.x;
              const dy = ball.y - pt.y;
              const dist = Math.hypot(dx, dy);
              const minD = BALL_R + POST_R;
              if (dist < minD) {
                const nx = dist > 1e-5 ? dx / dist : 0;
                const ny = dist > 1e-5 ? dy / dist : 1;
                ball.x = pt.x + nx * minD;
                ball.y = pt.y + ny * minD;
                const dot = ball.vx * nx + ball.vy * ny;
                if (dot < 0) {
                  ball.vx = (ball.vx - 2 * dot * nx) * 0.84;
                  ball.vy = (ball.vy - 2 * dot * ny) * 0.84;
                  ringEffectsRef.current.push({ x: pt.x, y: pt.y, r: 6, maxR: 32, color: '#FDE047', life: 0.24, maxLife: 0.24 });
                  shakeUntilRef.current = Math.max(shakeUntilRef.current, now + 80);
                  shakeMagRef.current = Math.max(shakeMagRef.current, 3);
                  playWallBounce();
                  triggerHaptic(16);
                }
              }
            }

            const wall = collideBallWithWalls(ball, leftGoalHalf, rightGoalHalf);
            if (wall.bounced) playWallBounce();
            if (wall.goal) break;
          }

          // Pick up loose ball. A too-hot opponent shot (>75% max) cannot be
          // controlled by anyone: it deflects off the body instead.
          if (ball.possessorIdx === null) {
            const curSpd = Math.hypot(ball.vx, ball.vy);
            for (let pIdx = 0; pIdx < entitiesRef.current.length; pIdx++) {
              const p = entitiesRef.current[pIdx];
              if (p.stunCooldownUntil > now || p.frozenUntil > now) continue;
              const dist = Math.hypot(ball.x - p.x, ball.y - p.y);
              if (dist > PLAYER_R + BALL_R + 3) continue;
              const tooHot =
                curSpd > GLOVES.STRONG_SHOT_FRAC * PITCH.MAX_SHOT_SPEED &&
                ball.lastTouchTeam !== null &&
                ball.lastTouchTeam !== p.teamIdx;
              if (tooHot || (ball.isFire && curSpd > 560 && ball.lastTouchIdx !== pIdx)) {
                p.stunCooldownUntil = now + 450;
                const nx = (p.x - ball.x) / Math.max(1, dist);
                const ny = (p.y - ball.y) / Math.max(1, dist);
                p.x += nx * 10;
                p.y += ny * 10;
                constrainPlayerToPitch(p);
                ball.vx *= -0.55;
                ball.vy *= -0.55;
                ball.lastTouchIdx = pIdx;
                ball.lastTouchTeam = p.teamIdx;
                noteBallTouch(gloves, p.teamIdx);
                soundManager.play('hit');
                break;
              }
              ball.possessorIdx = pIdx;
              ball.lastTouchIdx = pIdx;
              ball.lastTouchTeam = p.teamIdx;
              noteBallTouch(gloves, p.teamIdx);
              soundManager.play('bounce');
              break;
            }

            // Anti-stuck: dead ball in a corner gets nudged back infield.
            const nearCorner =
              (ball.x < 30 || ball.x > PITCH.W - 30) && (ball.y < 30 || ball.y > PITCH.H - 30);
            if (Math.hypot(ball.vx, ball.vy) < 14 && nearCorner) {
              ball.stuckMs += dt * 1000;
              if (ball.stuckMs > 1500) {
                const toC = Math.atan2(PITCH.CY - ball.y, PITCH.CX - ball.x);
                ball.vx = Math.cos(toC) * 165;
                ball.vy = Math.sin(toC) * 165;
                ball.stuckMs = 0;
              }
            } else {
              ball.stuckMs = 0;
            }
          }
        }

        // Goal check (loose or dribbled in; a glove holder can never score
        // on themselves because releases are clamped forward).
        const scoringTeam = checkGoal(ball, leftGoalHalf, rightGoalHalf);
        if (scoringTeam !== null) {
          ball.goalLocked = true;
          ball.visible = false;
          ball.vx = 0;
          ball.vy = 0;
          ball.possessorIdx = null;
          glovesRef.current = createGloveState();
          const pts = doubleActiveNow || lastDouble ? 2 : 1;
          scoresRef.current[scoringTeam] += pts;
          setScoreboardText(`${scoresRef.current[0]} - ${scoresRef.current[1]}`);
          const scorerEntity =
            ball.lastTouchIdx !== null &&
            entitiesRef.current[ball.lastTouchIdx]?.teamIdx === scoringTeam
              ? entitiesRef.current[ball.lastTouchIdx]
              : null;
          if (scorerEntity) recordSoccerGoal(players[scorerEntity.playerIdx].id);
          const goalLineX = scoringTeam === 1 ? 0 : PITCH.W;
          const scorerHex = scoringTeam === 0 ? teamThemes.left.hex : teamThemes.right.hex;
          ringEffectsRef.current.push(
            { x: goalLineX, y: ball.y, r: 10, maxR: 72, color: '#FACC15', life: 0.42, maxLife: 0.42 },
            { x: goalLineX, y: ball.y, r: 6, maxR: 52, color: scorerHex, life: 0.34, maxLife: 0.34 }
          );
          goalRippleRef.current = { side: scoringTeam === 1 ? 'left' : 'right', until: now + 650 };
          goalFlashUntilRef.current = now + 220;
          shakeUntilRef.current = now + 260;
          shakeMagRef.current = 7;
          soundManager.play('goal');
          triggerHaptic(55);
          for (let i = 0; i < 24; i++) {
            const ang = Math.random() * Math.PI * 2;
            const sp = 90 + Math.random() * 210;
            particlesRef.current.push({
              x: goalLineX, y: ball.y,
              vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
              color: i % 3 === 0 ? '#FACC15' : scorerHex,
              size: 5, life: 0.75, maxLife: 0.75,
            });
          }
          setGoalBanner({
            teamIdx: scoringTeam,
            scorerName: scorerEntity ? scorerEntity.name : null,
            points: pts,
          });
          if (goalBannerTimerRef.current) window.clearTimeout(goalBannerTimerRef.current);
          goalBannerTimerRef.current = window.setTimeout(() => setGoalBanner(null), 1150);
          if (lastGolden || scoresRef.current[scoringTeam] >= targetGoals) {
            finishMatch();
          } else if (!kickoffPendingRef.current) {
            kickoffPendingRef.current = true;
            kickoffTimerRef.current = window.setTimeout(() => {
              kickoffPendingRef.current = false;
              if (!matchEndLockRef.current) resetPositions();
            }, 1050);
          }
        }
      }

      // 6. Trails, particles, rings, banners, possession + charge ring sync
      ballTrailRef.current = ballTrailRef.current
        .map((t) => ({ ...t, alpha: t.alpha - dt * 2.2 }))
        .filter((t) => t.alpha > 0.03);
      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        return pt.life > 0;
      });
      ringEffectsRef.current = ringEffectsRef.current.filter((rg) => {
        rg.life -= dt;
        const progress = 1 - Math.max(0, rg.life / rg.maxLife);
        rg.r = 6 + (rg.maxR - 6) * progress;
        return rg.life > 0;
      });
      bannersRef.current = bannersRef.current.filter((bn) => {
        bn.y -= 26 * dt;
        bn.life -= dt;
        return bn.life > 0;
      });

      {
        const carrier =
          phase === 'PLAYING' && ball.visible && !ball.goalLocked && ball.possessorIdx !== null
            ? entitiesRef.current[ball.possessorIdx]
            : undefined;
        const glove = carrier ? isGloveHolder(gloves, carrier.playerIdx) : false;
        const key =
          phase !== 'PLAYING' || !ball.visible || ball.goalLocked
            ? 'none'
            : carrier
              ? `p${carrier.playerIdx}${glove ? 'g' : ''}`
              : 'free';
        if (key !== possessionKeyRef.current) {
          possessionKeyRef.current = key;
          setPossession(
            key === 'none'
              ? null
              : key === 'free' || !carrier
                ? 'free'
                : { name: carrier.name, teamIdx: carrier.teamIdx, glove }
          );
        }
      }

      // Joystick ring shows charged power while dragging with the ball.
      entitiesRef.current.forEach((p, idx) => {
        const joy = joysRef.current[idx];
        if (!joy || !joy.active) return;
        const rawPull = Math.hypot(joy.dx, joy.dy);
        const hasBall = ball.visible && ball.possessorIdx === idx;
        const shown = hasBall ? chargePower(rawPull, now - joy.downAt) : rawPull;
        const kx = rawPull > 0 ? (joy.dx / rawPull) * rawPull * JOYSTICK_MAX_R : 0;
        const ky = rawPull > 0 ? (joy.dy / rawPull) * rawPull * JOYSTICK_MAX_R : 0;
        applyJoyDom(idx, kx, ky, true, shown);
      });

      // ============================ DRAW (top-down) ============================
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!reducedMotion && now < shakeUntilRef.current) {
        const frac = Math.max(0, (shakeUntilRef.current - now) / 260);
        const mag = shakeMagRef.current * frac;
        ctx.translate((Math.random() - 0.5) * 2 * mag, (Math.random() - 0.5) * 2 * mag);
      }
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#07130C');
      bgGrad.addColorStop(0.55, '#0C1F14');
      bgGrad.addColorStop(1, '#07130C');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-16, -16, w + 32, h + 32);

      const d: DrawHelpers = {
        px: (wx) => frame.originX + wx * frame.scale,
        py: (wy) => frame.originY + wy * frame.scale,
        s: frame.scale,
      };
      const snapshots = entitiesRef.current.map((e) => ({
        idx: e.playerIdx,
        team: e.teamIdx,
        x: e.x,
        y: e.y,
        frozen: e.frozenUntil > now,
      }));
      const keeperIdx: [number | null, number | null] = [
        selectKeeper(snapshots, 0),
        selectKeeper(snapshots, 1),
      ];
      const ripple =
        goalRippleRef.current && now < goalRippleRef.current.until
          ? {
              side: goalRippleRef.current.side,
              frac: Math.sin(((goalRippleRef.current.until - now) / 650) * Math.PI),
            }
          : null;
      drawPitch(
        ctx,
        d,
        leftGoalHalf,
        rightGoalHalf,
        teamThemes.left.hex,
        teamThemes.right.hex,
        wideLeft,
        wideRight,
        [keeperIdx[0] !== null, keeperIdx[1] !== null],
        doubleActiveNow || lastGolden,
        ripple
      );

      // Crates
      cratesRef.current.forEach((crate) => {
        const meta = POWER_META[crate.type];
        const bob = reducedMotion ? 0 : Math.sin(now * 0.006 + crate.id) * 3;
        const cr = CRATE_R * d.s;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.ellipse(d.px(crate.x), d.py(crate.y) + 3, cr * 0.95, cr * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.translate(d.px(crate.x), d.py(crate.y) + bob * d.s);
        ctx.fillStyle = meta.bg;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-cr, -cr, cr * 2, cr * 2, 6);
        ctx.fill();
        ctx.stroke();
        ctx.font = `${Math.max(12, Math.round(16 * d.s))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.emoji, 0, 1);
        ctx.restore();
      });

      // Rings
      ringEffectsRef.current.forEach((rg) => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, (rg.life / rg.maxLife) * 0.82);
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(1.8, 3 * d.s);
        ctx.beginPath();
        ctx.arc(d.px(rg.x), d.py(rg.y), rg.r * d.s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Ball trail (clearest element at speed)
      ballTrailRef.current.forEach((tr, idx) => {
        const frac = (idx + 1) / Math.max(1, ballTrailRef.current.length);
        ctx.fillStyle = tr.fire
          ? `rgba(249,115,22,${tr.alpha * 0.85})`
          : `rgba(248,250,252,${tr.alpha * 0.65})`;
        ctx.beginPath();
        ctx.arc(d.px(tr.x), d.py(tr.y), BALL_R * d.s * (0.35 + frac * 0.55), 0, Math.PI * 2);
        ctx.fill();
      });

      // Players + ball, depth-sorted by y
      const renderItems: Array<{ y: number; draw: () => void }> = [];
      entitiesRef.current.forEach((p, idx) => {
        const hasBall = ball.visible && ball.possessorIdx === idx;
        const holder = isGloveHolder(gloves, idx);
        const joy = joysRef.current[idx];
        const rawPull = joy?.active ? Math.hypot(joy.dx, joy.dy) : 0;
        let aimDx = rawPull > 0 && joy ? joy.dx / rawPull : Math.cos(p.angle);
        let aimDy = rawPull > 0 && joy ? joy.dy / rawPull : Math.sin(p.angle);
        if (holder && rawPull > 0) {
          const clamped = clampForwardAim(p.teamIdx, aimDx, aimDy);
          aimDx = clamped.dx;
          aimDy = clamped.dy;
        }
        const aimPull = rawPull === 0 ? 0 : hasBall && joy ? chargePower(rawPull, now - joy.downAt) : rawPull;
        renderItems.push({
          y: p.y,
          draw: () =>
            drawPlayer(ctx, d, p, {
              hasBall,
              isKeeper: keeperIdx[p.teamIdx] === idx,
              isHolder: holder,
              holdRemainingMs: holder ? gloveRemainingMs(gloves, simNow) : 0,
              aimDx,
              aimDy,
              aimPull,
              now,
              teamHex: p.teamIdx === 0 ? teamThemes.left.hex : teamThemes.right.hex,
              reducedMotion,
            }),
        });
      });
      renderItems.push({ y: ball.y + 0.5, draw: () => drawBall(ctx, d, ball, now) });
      renderItems.sort((a, b) => a.y - b.y);
      renderItems.forEach((item) => item.draw());

      // Particles + banners
      particlesRef.current.forEach((pt) => {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(d.px(pt.x), d.py(pt.y), pt.size * d.s, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      bannersRef.current.forEach((bn) => {
        ctx.save();
        ctx.globalAlpha = Math.min(1, bn.life);
        ctx.font = '900 13px Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#0F172A';
        ctx.strokeText(bn.text, d.px(bn.x), d.py(bn.y));
        ctx.fillStyle = bn.color;
        ctx.fillText(bn.text, d.px(bn.x), d.py(bn.y));
        ctx.restore();
      });

      if (!reducedMotion && now < goalFlashUntilRef.current) {
        const flashAlpha = Math.max(0, ((goalFlashUntilRef.current - now) / 220) * 0.28);
        ctx.fillStyle = `rgba(250,204,21,${flashAlpha.toFixed(3)})`;
        ctx.fillRect(-16, -16, w + 32, h + 32);
      }
      ctx.restore();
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
    finishMatch,
    resetPositions,
    showPowerToast,
    applyGloveReleaseToBall,
    applyJoyDom,
    players,
    reducedMotion,
  ]);

  const sortedLeaderboardPlayers = React.useMemo(
    () => [...players].sort((a, b) => (seriesScores[b.id] ?? 0) - (seriesScores[a.id] ?? 0)),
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
          ? 'w-screen h-[100dvh] overflow-hidden select-none bg-[#07130C]'
          : 'min-h-[100dvh] w-full flex flex-col'
      }
      style={isRoundActive ? { touchAction: 'none' } : undefined}
    >
      {phase === 'SETUP' && (
        <div className="flex-1 flex flex-col pt-3">
          <ArcadePreGameSetup
            title="كورة الشارع ⚽🔥"
            subtitle="الملعب كله باين من فوق زي الكورة العادية! اسحب وصوّب وسيب صباعك للشوت — واللي يقف في منطقة جزاؤه يلبس قفازات الحارس 🧤"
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
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                  <span aria-hidden="true">🧤</span>
                  <span>
                    قفازات الحارس: أقرب لاعب لجونه جوه منطقة الجزاء يمسك الكورة 5 ثواني ويصوّب رميته —
                    والشوتة القوية أوي بيصدّها بس!
                  </span>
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
            onEditPlayers={onEditPlayers}
            onUpdatePlayerName={onUpdatePlayerName}
            onAssignSeat={onAssignSeat}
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
              ? 'overflow-hidden bg-[#07130C] z-10'
              : 'relative w-full h-full overflow-hidden bg-[#07130C]'
          }
        >
          <ArcadeFloatingHud
            secondsLeft={secondsLeft}
            stageLabel={`مباراة ${currentRound}/${totalRounds}`}
            muted={muted}
            positionMode="absolute"
            onRequestExit={() => setShowExitConfirm(true)}
          />

          {/* Slim score HUD */}
          <div
            dir="ltr"
            style={{ top: 'calc(34px + env(safe-area-inset-top, 0px))' }}
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full bg-black/85 border border-white/15 px-3 py-0.5 shadow-md text-[11px] sm:text-xs font-black text-white tabular-nums whitespace-nowrap"
          >
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full border border-white/70" style={{ backgroundColor: teamThemes.left.hex }} />
              <span>{teamThemes.left.name}</span>
            </span>
            <span className="text-amber-300 text-xs sm:text-sm">
              {roundWins[0]} - {roundWins[1]}
            </span>
            <span className="flex items-center gap-1">
              <span>{teamThemes.right.name}</span>
              <span className="w-2.5 h-2.5 rotate-45 border border-white/70" style={{ backgroundColor: teamThemes.right.hex }} />
            </span>
            <span className="text-white/30">|</span>
            <span className="text-orange-300">⚽ {scoreboardText}</span>
            {(isDoublePoints || isGoldenGoal) && (
              <span className="px-1.5 py-0.2 rounded bg-orange-500 text-white text-[10px]">
                {isGoldenGoal ? 'هدف ذهبي' : '×2'}
              </span>
            )}
          </div>

          {phase === 'PLAYING' && possession && (
            <div
              className="pointer-events-none absolute inset-x-0 z-30 flex justify-center px-4"
              style={{ top: 'calc(62px + env(safe-area-inset-top, 0px))' }}
            >
              <div
                key={possession === 'free' ? 'free' : possession.name + String(possession.glove)}
                dir="rtl"
                style={{
                  borderColor:
                    possession === 'free'
                      ? 'rgba(255,255,255,0.35)'
                      : possession.teamIdx === 0
                        ? teamThemes.left.hex
                        : teamThemes.right.hex,
                }}
                className="animate-card-enter flex items-center gap-1.5 rounded-full bg-slate-950/90 border-2 px-3 py-0.5 text-[11px] sm:text-xs font-black text-white shadow-lg whitespace-nowrap max-w-full"
              >
                <span aria-hidden="true">{possession !== 'free' && possession.glove ? '🧤' : '⚽'}</span>
                {possession === 'free' ? (
                  <span>الكورة حرة — اجري عليها!</span>
                ) : possession.glove ? (
                  <>
                    <span className="truncate max-w-[150px]">{possession.name} مسكها! صوّب وارمي</span>
                    <span className="text-emerald-300">· الوقت واقف</span>
                  </>
                ) : (
                  <>
                    <span className="truncate max-w-[110px]">الكورة مع {possession.name}</span>
                    <span style={{ color: possession.teamIdx === 0 ? teamThemes.left.hex : teamThemes.right.hex }}>
                      · {TEAM_LABELS[possession.teamIdx].name}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {activePowerHud.length > 0 && (
            <div
              dir="rtl"
              className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center justify-center flex-wrap gap-1.5 max-w-[60%]"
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
              className="pointer-events-none absolute top-[92px] left-1/2 -translate-x-1/2 z-30 rounded-full bg-amber-500/95 border border-white/50 px-3 py-0.5 text-[11px] font-black text-slate-950 shadow-lg whitespace-nowrap animate-card-enter"
            >
              {activePowerNotice}
            </div>
          )}

          <canvas ref={canvasRef} style={{ touchAction: 'none' }} className="w-full h-full block bg-[#07130C]" />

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
                اسحب وصوّب ثم ارفع صباعك للشوت! 🧤 اللي في منطقة جزاؤه يمسك الكورة
              </div>
            </div>
          )}

          {goalBanner && (
            <div
              dir="rtl"
              className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 flex items-center justify-center px-4"
            >
              <div
                style={{ borderColor: goalBanner.teamIdx === 0 ? teamThemes.left.hex : teamThemes.right.hex }}
                className="relative animate-goal-pop rounded-2xl bg-[#0F172A]/95 border-4 px-7 py-4 text-center shadow-2xl"
              >
                <div className="text-[11px] font-black tracking-[0.22em] text-amber-200/90 uppercase mb-0.5">GOAL!</div>
                <div className="text-3xl sm:text-4xl font-black text-[#FACC15] drop-shadow mb-1">
                  {goalBanner.points === 2 ? 'جوووون ×2! 🔥⚽' : 'جووووون الشارع! ⚽🔥'}
                </div>
                <div
                  style={{ color: goalBanner.teamIdx === 0 ? teamThemes.left.hex : teamThemes.right.hex }}
                  className="text-sm sm:text-base font-black"
                >
                  {goalBanner.scorerName ? `بقدم ${goalBanner.scorerName}!` : TEAM_LABELS[goalBanner.teamIdx].name}
                </div>
              </div>
            </div>
          )}

          {/* Corner multi-touch joysticks in the side columns, outside the pitch */}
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
                onPointerCancel={handleJoyCancel}
                onLostPointerCapture={handleJoyCancel}
                className={`absolute ${SLOT_CORNER_POS[def.slot]} z-20 w-[72px] h-[72px] sm:w-[82px] sm:h-[82px] rounded-full cursor-pointer select-none flex items-center justify-center`}
              >
                <div
                  ref={(el) => {
                    joyRingRefs.current[idx] = el;
                  }}
                  style={{ borderColor: teamHex, backgroundColor: 'rgba(15, 23, 42, 0.56)' }}
                  className="pointer-events-none relative w-full h-full rounded-full border-[3px] shadow-[0_4px_0_rgba(0,0,0,0.4)] flex items-center justify-center"
                >
                  <span
                    style={{ backgroundColor: teamHex, textOverflow: 'ellipsis' }}
                    className={`pointer-events-none absolute px-2 py-0.5 rounded-full border border-white/45 text-[10px] font-black text-white whitespace-nowrap overflow-hidden max-w-[74px] shadow ${
                      def.isTop ? 'rotate-180 -bottom-3.5' : '-top-3.5'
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
                      borderRadius: def.teamIdx === 0 ? '9999px' : '22%',
                      transform: 'translate3d(0px, 0px, 0) scale(1)',
                    }}
                    className="pointer-events-none w-8 h-8 border-[3px] shadow-[0_3px_0_#111827]"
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
            <h1 className="text-2xl font-black text-[#1E293B] dark:text-[#F8FAFC]">نتيجة كورة الشارع</h1>
            <div className="w-20 flex justify-end">{goHome && <HomeLogoBadge onClick={goHome} />}</div>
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
