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

interface StreetSoccerGameProps {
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
  kickRecoilUntil: number;
  kickRecoilDx: number;
  kickRecoilDy: number;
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

interface StreetRingEffect {
  x: number;
  y: number;
  z: number;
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

interface StreetPerspectiveFrame {
  centerX: number;
  farY: number;
  nearY: number;
  farHalfW: number;
  nearHalfW: number;
  wallHeightPx: number;
  curbDepthPx: number;
  goalScreenDepth: number;
}

const WORLD_W = 800;
const WORLD_H = 440;
const WORLD_CX = WORLD_W / 2;
const WORLD_CY = WORLD_H / 2;
const WORLD_GOAL_DEPTH = 38;

const JOYSTICK_MAX_R = 29;
// Drag feedback thresholds: below RELEASE the shot/dash is cancelled on release,
// so the aim arrow turns grey there; above it the arrow/meter show real power.
const RELEASE_PULL_MIN = 0.26;
const AIM_SHOW_PULL_MIN = 0.08;

function getAimPowerColor(pull: number): string {
  if (pull < RELEASE_PULL_MIN) return '#94A3B8'; // cancel zone
  if (pull < 0.55) return '#22C55E';
  if (pull < 0.8) return '#FACC15';
  if (pull < 0.95) return '#F97316';
  return '#EF4444';
}
const PLAYER_R = 19;
const BALL_R = 12.5;
const POST_R = 6;
const CRATE_R = 18;
const RUN_SPEED = 250;
const DASH_SPEED = 560;
const DEFAULT_MATCH_SECONDS = 75;
const DEFAULT_TARGET_GOALS = 3;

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
  wideLeftGoal: boolean,
  wideRightGoal: boolean
): StreetPitchBounds {
  const baseGoalHalfH = 46;
  const wideGoalHalfH = 72;
  return {
    left: 0,
    right: WORLD_W,
    top: 0,
    bottom: WORLD_H,
    goalDepth: WORLD_GOAL_DEPTH,
    baseGoalHalfH,
    leftGoalHalfH: wideLeftGoal ? wideGoalHalfH : baseGoalHalfH,
    rightGoalHalfH: wideRightGoal ? wideGoalHalfH : baseGoalHalfH,
  };
}

function getStreetPerspectiveFrame(w: number, h: number): StreetPerspectiveFrame {
  const topReserve = Math.max(58, Math.min(64, h * 0.165));
  const bottomReserve = Math.max(28, Math.min(34, h * 0.085));
  const wallHeightPx = Math.max(18, Math.min(24, h * 0.058));
  const curbDepthPx = Math.max(8, Math.min(12, h * 0.026));

  const farY = topReserve + wallHeightPx;
  const nearY = Math.max(farY + 140, h - bottomReserve - curbDepthPx);
  const courtSpanY = nearY - farY;

  const joyWidth = w >= 640 ? 82 : 72;
  const sideClearance = joyWidth + 14;
  const apronRatio = 1 + (WORLD_GOAL_DEPTH + 18) / WORLD_CX + 0.015;
  const maxNearW = Math.max(240, (w - sideClearance * 2) / apronRatio);
  const nearW = Math.min(maxNearW, courtSpanY * 2.22);
  const nearHalfW = nearW / 2;
  const farHalfW = nearHalfW * 0.87;

  return {
    centerX: w / 2,
    farY,
    nearY,
    farHalfW,
    nearHalfW,
    wallHeightPx,
    curbDepthPx,
    goalScreenDepth: Math.max(20, Math.min(30, w * 0.036)),
  };
}

function projectWorldToScreen(
  wx: number,
  wy: number,
  wz: number,
  frame: StreetPerspectiveFrame
): { x: number; y: number; depthScale: number; unitScale: number } {
  const ty = wy / WORLD_H;
  const halfW = frame.farHalfW + (frame.nearHalfW - frame.farHalfW) * ty;
  const nx = (wx - WORLD_CX) / WORLD_CX;
  const depthScale = halfW / frame.nearHalfW;
  const unitScale = halfW / WORLD_CX;
  const x = frame.centerX + nx * halfW;
  const y = frame.farY + ty * (frame.nearY - frame.farY) - wz * unitScale;
  return { x, y, depthScale, unitScale };
}

function getStreetBumpers(pb: StreetPitchBounds): StreetBumper[] {
  const cx = (pb.left + pb.right) / 2;
  const cy = (pb.top + pb.bottom) / 2;
  const offsetY = 134;
  return [
    { x: cx, y: cy - offsetY, r: 20 },
    { x: cx, y: cy + offsetY, r: 20 },
  ];
}

function getStreetSpringPads(pb: StreetPitchBounds): StreetSpringPad[] {
  const cx = (pb.left + pb.right) / 2;
  const padW = 108;
  const padH = 14;
  return [
    { id: 'top', x: cx, y: pb.top + padH / 2, w: padW, h: padH, normalY: 1 },
    { id: 'bottom', x: cx, y: pb.bottom - padH / 2, w: padW, h: padH, normalY: -1 },
  ];
}

interface StreetAABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function resolveCircleAABB(
  x: number,
  y: number,
  r: number,
  box: StreetAABB
): { hit: boolean; x: number; y: number; nx: number; ny: number } {
  const qx = Math.max(box.minX, Math.min(box.maxX, x));
  const qy = Math.max(box.minY, Math.min(box.maxY, y));
  const dx = x - qx;
  const dy = y - qy;
  const distSq = dx * dx + dy * dy;

  if (distSq >= r * r) {
    return { hit: false, x, y, nx: 0, ny: 0 };
  }

  if (distSq > 1e-6) {
    const d = Math.sqrt(distSq);
    const nx = dx / d;
    const ny = dy / d;
    return { hit: true, x: qx + nx * r, y: qy + ny * r, nx, ny };
  }

  // Circle center is inside AABB: push out along nearest face
  const penLeft = x - box.minX;
  const penRight = box.maxX - x;
  const penTop = y - box.minY;
  const penBot = box.maxY - y;
  const minPen = Math.min(penLeft, penRight, penTop, penBot);
  if (minPen === penLeft) return { hit: true, x: box.minX - r, y, nx: -1, ny: 0 };
  if (minPen === penRight) return { hit: true, x: box.maxX + r, y, nx: 1, ny: 0 };
  if (minPen === penTop) return { hit: true, x, y: box.minY - r, nx: 0, ny: -1 };
  return { hit: true, x, y: box.maxY + r, nx: 0, ny: 1 };
}

function segmentIntersectsAABB(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  box: StreetAABB
): boolean {
  let tMin = 0;
  let tMax = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;

  const checkAxis = (p0: number, dp: number, bMin: number, bMax: number): boolean => {
    if (Math.abs(dp) < 1e-8) {
      return p0 >= bMin && p0 <= bMax;
    }
    let t1 = (bMin - p0) / dp;
    let t2 = (bMax - p0) / dp;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    return tMin <= tMax;
  };

  return checkAxis(x1, dx, box.minX, box.maxX) && checkAxis(y1, dy, box.minY, box.maxY);
}

// Swept circle vs AABB: earliest entry of the segment into the box expanded by r.
// Returns null when the segment starts already inside the expanded box (the plain
// resolveCircleAABB handles that case) or never enters it.
function sweptCircleVsAABB(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r: number,
  box: StreetAABB
): { t: number; nx: number; ny: number } | null {
  const minX = box.minX - r;
  const maxX = box.maxX + r;
  const minY = box.minY - r;
  const maxY = box.maxY + r;
  if (x1 > minX && x1 < maxX && y1 > minY && y1 < maxY) return null;
  const dx = x2 - x1;
  const dy = y2 - y1;
  let tEnter = 0;
  let tExit = 1;
  let nx = 0;
  let ny = 0;
  const slab = (p0: number, dp: number, lo: number, hi: number, axis: 'x' | 'y'): boolean => {
    if (Math.abs(dp) < 1e-8) return p0 >= lo && p0 <= hi;
    let t1 = (lo - p0) / dp;
    let t2 = (hi - p0) / dp;
    const sign = dp > 0 ? -1 : 1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tEnter) {
      tEnter = t1;
      nx = axis === 'x' ? sign : 0;
      ny = axis === 'y' ? sign : 0;
    }
    tExit = Math.min(tExit, t2);
    return tEnter <= tExit;
  };
  if (!slab(x1, dx, minX, maxX, 'x')) return null;
  if (!slab(y1, dy, minY, maxY, 'y')) return null;
  if (tEnter < 0 || tEnter > 1 || (nx === 0 && ny === 0)) return null;
  return { t: tEnter, nx, ny };
}

function constrainPlayerToPitch(
  p: { x: number; y: number },
  pb: StreetPitchBounds,
  bumpers: StreetBumper[],
  barrierBox: StreetAABB | null
) {
  for (let pass = 0; pass < 2; pass++) {
    p.x = Math.max(pb.left + PLAYER_R, Math.min(pb.right - PLAYER_R, p.x));
    p.y = Math.max(pb.top + PLAYER_R, Math.min(pb.bottom - PLAYER_R, p.y));

    for (const bm of bumpers) {
      const dx = p.x - bm.x;
      const dy = p.y - bm.y;
      const dist = Math.hypot(dx, dy);
      const minD = PLAYER_R + bm.r;
      if (dist < minD) {
        const nx = dist > 1e-5 ? dx / dist : 1;
        const ny = dist > 1e-5 ? dy / dist : 0;
        p.x = bm.x + nx * minD;
        p.y = bm.y + ny * minD;
      }
    }

    if (barrierBox) {
      const res = resolveCircleAABB(p.x, p.y, PLAYER_R, barrierBox);
      if (res.hit) {
        p.x = res.x;
        p.y = res.y;
      }
    }
  }
  p.x = Math.max(pb.left + PLAYER_R, Math.min(pb.right - PLAYER_R, p.x));
  p.y = Math.max(pb.top + PLAYER_R, Math.min(pb.bottom - PLAYER_R, p.y));
}

function resolveSafeCarriedBallPos(
  ownerX: number,
  ownerY: number,
  angle: number,
  pb: StreetPitchBounds,
  bumpers: StreetBumper[],
  barrierBox: StreetAABB | null
): { x: number; y: number } {
  const dribbleDist = PLAYER_R + BALL_R - 1.5;
  let bx = ownerX + Math.cos(angle) * dribbleDist;
  let by = ownerY + Math.sin(angle) * dribbleDist;
  const cy = (pb.top + pb.bottom) / 2;

  // Sweep/clamp against timed mid-pitch barrier so carried ball stays strictly on owner's side
  if (barrierBox) {
    const expanded: StreetAABB = {
      minX: barrierBox.minX - BALL_R * 0.85,
      maxX: barrierBox.maxX + BALL_R * 0.85,
      minY: barrierBox.minY - BALL_R * 0.85,
      maxY: barrierBox.maxY + BALL_R * 0.85,
    };
    const res0 = resolveCircleAABB(bx, by, BALL_R, barrierBox);
    if (res0.hit || segmentIntersectsAABB(ownerX, ownerY, bx, by, expanded)) {
      if (ownerX <= barrierBox.minX) {
        bx = Math.min(bx, barrierBox.minX - BALL_R - 0.5);
      } else if (ownerX >= barrierBox.maxX) {
        bx = Math.max(bx, barrierBox.maxX + BALL_R + 0.5);
      } else if (ownerY <= barrierBox.minY) {
        by = Math.min(by, barrierBox.minY - BALL_R - 0.5);
      } else if (ownerY >= barrierBox.maxY) {
        by = Math.max(by, barrierBox.maxY + BALL_R + 0.5);
      }
      const res1 = resolveCircleAABB(bx, by, BALL_R, barrierBox);
      if (res1.hit) {
        bx = res1.x;
        by = res1.y;
      }
    }
  }

  // Keep carried ball out of tire bumpers
  for (const bm of bumpers) {
    const dx = bx - bm.x;
    const dy = by - bm.y;
    const d = Math.hypot(dx, dy);
    const minD = BALL_R + bm.r;
    if (d < minD) {
      const nx = d > 1e-5 ? dx / d : ownerX >= bm.x ? 1 : -1;
      const ny = d > 1e-5 ? dy / d : ownerY >= bm.y ? 1 : -1;
      bx = bm.x + nx * minD;
      by = bm.y + ny * minD;
    }
  }

  // Keep carried ball out of goalposts
  const posts = [
    { x: pb.left, y: cy - pb.leftGoalHalfH },
    { x: pb.left, y: cy + pb.leftGoalHalfH },
    { x: pb.right, y: cy - pb.rightGoalHalfH },
    { x: pb.right, y: cy + pb.rightGoalHalfH },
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

  // Constrain carried ball to arena side/top/bottom walls (allow open goal mouths)
  by = Math.max(pb.top + BALL_R, Math.min(pb.bottom - BALL_R, by));
  const inLeftMouth = Math.abs(by - cy) <= pb.leftGoalHalfH - POST_R * 0.4;
  const inRightMouth = Math.abs(by - cy) <= pb.rightGoalHalfH - POST_R * 0.4;
  if (!inLeftMouth) bx = Math.max(pb.left + BALL_R, bx);
  if (!inRightMouth) bx = Math.min(pb.right - BALL_R, bx);

  return { x: bx, y: by };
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
  teamHex: string,
  frame: StreetPerspectiveFrame,
  reducedMotion: boolean
) {
  const isDashing = p.dashUntil > now;
  const isFrozen = p.frozenUntil > now;
  const isStunned = p.stunCooldownUntil > now && !hasBall;
  const hasFire = p.fireUntil > now;
  const hasTurbo = p.turboUntil > now;

  const ground = projectWorldToScreen(p.x, p.y, 0, frame);
  const s = ground.unitScale;
  const pr = PLAYER_R * s;

  // Ground drop shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(ground.x + s, ground.y + 3 * s, pr * (isDashing ? 1.1 : 0.92), pr * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Possession marker: pulsing team ring on the ground so everyone can see
  // at a glance who has the ball (this game is simultaneous, there are no turns).
  if (hasBall) {
    const pulse = reducedMotion ? 0 : Math.sin(now * 0.012) * 0.12;
    ctx.save();
    ctx.strokeStyle = teamHex;
    ctx.lineWidth = Math.max(2.4, 3.4 * s);
    ctx.beginPath();
    ctx.ellipse(
      ground.x,
      ground.y + 2 * s,
      pr * (1.45 + pulse),
      pr * (1.45 + pulse) * 0.62,
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.restore();
  }

  // Neon aim/slingshot guide arrow projected directly onto the perspective ground
  if (aimMag > AIM_SHOW_PULL_MIN && !isFrozen) {
    const pull = Math.min(1, aimMag);
    const willFire = pull >= RELEASE_PULL_MIN;
    const powerColor = hasBall && hasFire && willFire ? '#F97316' : getAimPowerColor(pull);
    const startDist = PLAYER_R + 5;
    const len = hasBall ? 44 + pull * 92 : 30 + pull * 44;
    const p0 = projectWorldToScreen(p.x + aimDx * startDist, p.y + aimDy * startDist, 2, frame);
    const p1 = projectWorldToScreen(p.x + aimDx * len, p.y + aimDy * len, 2, frame);
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);

    ctx.save();
    // Wide translucent under-stroke = cheap glow, core stroke carries the power color.
    // Grey + dashed below the release threshold means "let go now = cancelled".
    ctx.lineCap = 'round';
    ctx.strokeStyle = willFire ? powerColor : 'rgba(148,163,184,0.55)';
    ctx.globalAlpha = willFire ? 0.32 : 0.5;
    ctx.lineWidth = Math.max(5, (hasBall ? 9 : 6) * s) * (0.6 + pull * 0.7);
    if (!willFire) ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = willFire ? powerColor : '#CBD5E1';
    ctx.lineWidth = Math.max(2, (hasBall ? 4 : 2.6) * s) * (0.6 + pull * 0.7);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const headSz = Math.max(6, (7 + pull * 6) * s);
    ctx.fillStyle = willFire ? powerColor : '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(p1.x + Math.cos(ang) * headSz, p1.y + Math.sin(ang) * headSz);
    ctx.lineTo(p1.x + Math.cos(ang + 2.4) * headSz, p1.y + Math.sin(ang + 2.4) * headSz);
    ctx.lineTo(p1.x + Math.cos(ang - 2.4) * headSz, p1.y + Math.sin(ang - 2.4) * headSz);
    ctx.closePath();
    ctx.fill();

    // Power arc around the player: filled fraction = current drag pull.
    ctx.strokeStyle = 'rgba(15,23,42,0.65)';
    ctx.lineWidth = Math.max(3, 4.5 * s);
    ctx.beginPath();
    ctx.arc(ground.x, ground.y, pr + 9 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = powerColor;
    ctx.beginPath();
    ctx.arc(
      ground.x,
      ground.y,
      pr + 9 * s,
      -Math.PI / 2,
      -Math.PI / 2 + pull * Math.PI * 2
    );
    ctx.stroke();

    // Numeric power readout for the shooter (kick only, dash stays arrow-only).
    if (hasBall && willFire) {
      ctx.font = `900 ${Math.max(10, Math.round(12 * ground.depthScale))}px Cairo, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      const powerText = `⚡${Math.round(pull * 100)}%`;
      ctx.strokeText(powerText, ground.x, ground.y + pr + 18 * s);
      ctx.fillStyle = powerColor;
      ctx.fillText(powerText, ground.x, ground.y + pr + 18 * s);
    }
    ctx.restore();
  }

  const recoilFrac =
    p.kickRecoilUntil > now ? Math.max(0, Math.min(1, (p.kickRecoilUntil - now) / 130)) : 0;
  const recoilWorldX = recoilFrac > 0 ? p.kickRecoilDx * 5.5 * recoilFrac : 0;
  const recoilWorldY = recoilFrac > 0 ? p.kickRecoilDy * 5.5 * recoilFrac : 0;
  const body = projectWorldToScreen(p.x + recoilWorldX, p.y + recoilWorldY, 4, frame);

  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(p.angle);

  // Fire / Turbo aura
  if (hasFire || hasTurbo) {
    ctx.strokeStyle = hasFire ? 'rgba(249, 115, 22, 0.85)' : 'rgba(250, 204, 21, 0.9)';
    ctx.lineWidth = Math.max(2.2, 4 * s);
    ctx.beginPath();
    ctx.arc(0, 0, pr + 6.5 * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Team ring
  ctx.strokeStyle = isFrozen ? '#38BDF8' : teamHex;
  ctx.lineWidth = Math.max(2, 3 * s);
  ctx.beginPath();
  ctx.arc(0, 0, pr + 3.2 * s, 0, Math.PI * 2);
  ctx.stroke();

  // Dashing neon streaks
  if (isDashing) {
    ctx.fillStyle = teamHex;
    ctx.beginPath();
    ctx.roundRect(-pr * 1.35, -pr * 0.4, pr * 0.75, pr * 0.8, 3);
    ctx.fill();
  }

  // Street jersey body
  ctx.fillStyle = isFrozen ? '#BAE6FD' : p.hex;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = Math.max(1.8, 2.6 * s);
  ctx.beginPath();
  ctx.ellipse(0, 0, pr * (isDashing ? 1.05 : 0.84), pr * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Street headband / cap detail
  ctx.fillStyle = isStunned ? '#CBD5E1' : p.darkHex;
  ctx.beginPath();
  ctx.arc(1.5 * s, 0, pr * 0.54, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eyes
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(4.5 * s, -2.2 * s, Math.max(1.4, 2 * s), 0, Math.PI * 2);
  ctx.arc(4.5 * s, 2.2 * s, Math.max(1.4, 2 * s), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Ice block overlay
  if (isFrozen) {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-pr - 3, -pr - 3, (pr + 3) * 2, (pr + 3) * 2, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Bouncing chevron over the ball carrier (static under reduced motion)
  if (hasBall) {
    const bounce = reducedMotion ? 0 : Math.abs(Math.sin(now * 0.008)) * 4 * s;
    const chevY = body.y - pr - 30 * s - bounce;
    const chevW = Math.max(6, 8 * s);
    ctx.save();
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(body.x - chevW, chevY - chevW * 0.7);
    ctx.lineTo(body.x + chevW, chevY - chevW * 0.7);
    ctx.lineTo(body.x, chevY + chevW * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Player name tag
  ctx.save();
  ctx.font = `900 ${Math.max(9, Math.round(11 * ground.depthScale))}px Cairo, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
  const tagText = hasFire
    ? `🔥 ${p.name}`
    : hasTurbo
      ? `⚡ ${p.name}`
      : isFrozen
        ? `❄️ ${p.name}`
        : p.name;
  ctx.strokeText(tagText, body.x, body.y - pr - 8);
  ctx.fillStyle = hasBall ? '#FACC15' : '#F8FAFC';
  ctx.fillText(tagText, body.x, body.y - pr - 8);
  ctx.restore();
}

function drawStreetBall(
  ctx: CanvasRenderingContext2D,
  b: StreetBall,
  now: number,
  frame: StreetPerspectiveFrame
) {
  if (!b.visible) return;
  const ground = projectWorldToScreen(b.x, b.y, 0, frame);
  const ballPos = projectWorldToScreen(b.x, b.y, 3, frame);
  const br = BALL_R * ballPos.unitScale;

  // Ground shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(ground.x + 1.5, ground.y + 2, br * 0.95, br * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(ballPos.x, ballPos.y);

  // Fire glow
  if (b.isFire) {
    const pulse = 1 + Math.sin(now * 0.025) * 0.14;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.36)';
    ctx.beginPath();
    ctx.arc(0, 0, br * 1.75 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.rotate(b.spin);

  // Street graffiti ball (high contrast neon yellow/white panels)
  ctx.fillStyle = b.isFire ? '#FEF08A' : '#F8FAFC';
  ctx.strokeStyle = b.isFire ? '#EA580C' : '#0F172A';
  ctx.lineWidth = Math.max(1.6, 2.4 * ballPos.unitScale);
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
    teamIdx: 0 | 1;
    scorerName: string | null;
    points: number;
  } | null>(null);
  const [activePowerNotice, setActivePowerNotice] = useState<string | null>(null);
  const [activePowerHud, setActivePowerHud] = useState<ActivePowerHudItem[]>([]);
  const [muted, setMuted] = useState<boolean>(() => soundManager.isMuted());
  // Who has the ball right now ('free' = loose ball). This game is simultaneous
  // real-time, so possession is the honest equivalent of a turn indicator.
  const [possession, setPossession] = useState<
    { name: string; teamIdx: 0 | 1 } | 'free' | null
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
  const ballsRef = useRef<StreetBall[]>([]);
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
  const springBounceAtRef = useRef<Record<string, number>>({});
  const goalRippleRef = useRef<{ side: 'left' | 'right'; until: number } | null>(null);
  const goalFlashUntilRef = useRef<number>(0);
  const shakeUntilRef = useRef<number>(0);
  const shakeMagRef = useRef<number>(0);
  const lastHudSyncMsRef = useRef<number>(0);
  const lastHudKeyRef = useRef<string>('');
  const nextCrateAtRef = useRef<number>(0);
  const nextCrateIdRef = useRef<number>(1);
  const activeBarrierBoxRef = useRef<StreetAABB | null>(null);
  const lastBounceSoundAtRef = useRef<number>(0);

  const joysRef = useRef<Record<number, JoystickState>>({});
  const joyRectCacheRef = useRef<Record<number, DOMRect>>({});
  const joyRingRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const joyKnobRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const pointerToPlayerRef = useRef<Map<number, number>>(new Map());
  const possessionKeyRef = useRef<string>('none');
  // Timed barrier state machine: it only rises when its footprint is clear of
  // the ball and every player, so it can never spawn on top of the center ball.
  const barrierPhaseRef = useRef<'down' | 'up'>('down');
  const barrierPhaseStartRef = useRef<number>(0);
  const barrierProgressRef = useRef<number>(0);

  const cornerDefs = React.useMemo(
    () =>
      resolveCornerPlacements(players).map((placement) => ({
        ...placement,
        teamIdx: (placement.slot.includes('left') ? 0 : 1) as 0 | 1,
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
    (pIdx: number, kx: number, ky: number, active: boolean, pull = 0) => {
      const knob = joyKnobRefs.current[pIdx];
      const ring = joyRingRefs.current[pIdx];
      if (knob) {
        knob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0) scale(${
          active ? 1.05 + pull * 0.3 : 1
        })`;
      }
      if (ring) {
        // Conic fill = power meter under the thumb; grey while in the cancel zone.
        ring.style.background = active
          ? `conic-gradient(${getAimPowerColor(pull)} ${Math.round(
              pull * 360
            )}deg, rgba(15, 23, 42, 0.8) 0deg)`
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
    (keepExtras: boolean) => {
      const pb = getStreetPitchBounds(false, false);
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
        p.kickRecoilUntil = 0;
        p.kickRecoilDx = 0;
        p.kickRecoilDy = 0;
      });

      wideLeftUntilRef.current = 0;
      wideRightUntilRef.current = 0;
      ballTrailRef.current = [];
      ringEffectsRef.current = [];
      goalRippleRef.current = null;
      goalFlashUntilRef.current = 0;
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

  const initMatch = useCallback(() => {
    const pb = getStreetPitchBounds(false, false);
    const cx = (pb.left + pb.right) / 2;
    const cy = (pb.top + pb.bottom) / 2;
    const pitchW = pb.right - pb.left;
    const pitchH = pb.bottom - pb.top;

    entitiesRef.current = players.map((p, idx) => {
      const def = cornerDefs[idx];
      const theme = ARCADE_COLORS[p.colorId];
      const teamPlayers = cornerDefs.filter((c) => c.teamIdx === def.teamIdx);
      const idxInTeam =
        cornerDefs.slice(0, idx + 1).filter((c) => c.teamIdx === def.teamIdx).length - 1;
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
        kickRecoilUntil: 0,
        kickRecoilDx: 0,
        kickRecoilDy: 0,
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
  }, [players, cornerDefs, matchSeconds, applyJoyDom]);

  // Sync crisp DPR canvas dimensions + logical landscape coordinates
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
      if (entitiesRef.current.length === 0) {
        initMatch();
      }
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

  // Countdown tick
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
        // Clamp release origin strictly on owner's side of barriers/obstacles before kicking
        const wideLeft = wideLeftUntilRef.current > now;
        const wideRight = wideRightUntilRef.current > now;
        const pb = getStreetPitchBounds(wideLeft, wideRight);
        const safePos = resolveSafeCarriedBallPos(
          p.x,
          p.y,
          p.angle,
          pb,
          getStreetBumpers(pb),
          activeBarrierBoxRef.current
        );
        heldBall.x = safePos.x;
        heldBall.y = safePos.y;

        // Release-to-kick!
        const hasFire = p.fireUntil > now;
        const speed = (hasFire ? 880 : 620) + pullFrac * (hasFire ? 450 : 400);
        heldBall.possessorIdx = null;
        heldBall.lastTouchIdx = pIdx;
        heldBall.vx = aimDx * speed;
        heldBall.vy = aimDy * speed;
        heldBall.isFire = hasFire;
        p.stunCooldownUntil = now + 220;
        p.kickRecoilUntil = now + 130;
        p.kickRecoilDx = -aimDx;
        p.kickRecoilDy = -aimDy;

        ringEffectsRef.current.push({
          x: heldBall.x,
          y: heldBall.y,
          z: 3,
          r: 8,
          maxR: hasFire ? 44 : 30,
          color: hasFire ? '#F97316' : '#FACC15',
          life: 0.24,
          maxLife: 0.24,
        });

        for (let i = 0; i < (hasFire ? 16 : 9); i++) {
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

        shakeUntilRef.current = now + (hasFire ? 135 : 85);
        shakeMagRef.current = hasFire ? 5 : 2.6;
        soundManager.play(hasFire ? 'powerup' : 'hit');
        triggerHaptic(hasFire ? 30 : 18);
      } else if (now >= p.dashCooldownUntil) {
        // Quick Dash Tackle!
        p.dashUntil = now + 170;
        p.dashCooldownUntil = now + 680;
        p.dashVx = aimDx * DASH_SPEED;
        p.dashVy = aimDy * DASH_SPEED;
        p.angle = Math.atan2(aimDy, aimDx);
        ringEffectsRef.current.push({
          x: p.x,
          y: p.y,
          z: 2,
          r: 10,
          maxR: 32,
          color: p.hex,
          life: 0.22,
          maxLife: 0.22,
        });
        for (let i = 0; i < 6; i++) {
          const ang = Math.atan2(-aimDy, -aimDx) + (Math.random() - 0.5) * 0.9;
          const sp = 60 + Math.random() * 90;
          particlesRef.current.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp,
            color: '#E2E8F0',
            size: 3.4,
            life: 0.3,
            maxLife: 0.3,
          });
        }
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
        lastValidPull: pull,
      };
      applyJoyDom(pIdx, kx, ky, true, pull);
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
        lastValidPull: pull,
      };
      applyJoyDom(pIdx, kx, ky, true, pull);
    },
    [isRotatedPortrait, applyJoyDom]
  );

  const resetJoy = useCallback(
    (pIdx: number) => {
      const joy = joysRef.current[pIdx];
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
    [applyJoyDom]
  );

  const handleJoyUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const pIdx = pointerToPlayerRef.current.get(e.pointerId);
      if (pIdx === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      // Measure the release point itself (not the furthest drag): pulling back
      // into the grey zone before letting go cancels the kick/dash.
      const rect = joyRectCacheRef.current[pIdx];
      const joy = joysRef.current[pIdx];
      let pull = joy ? Math.hypot(joy.dx, joy.dy) : 0;
      let aimDx = joy?.lastValidDx || (cornerDefs[pIdx]?.teamIdx === 0 ? 1 : -1);
      let aimDy = joy?.lastValidDy || 0;
      if (rect) {
        const { dx: mapDx, dy: mapDy } = mapScreenDeltaToLandscape(
          e.clientX - (rect.left + rect.width / 2),
          e.clientY - (rect.top + rect.height / 2),
          isRotatedPortrait
        );
        const dist = Math.hypot(mapDx, mapDy);
        pull = Math.min(dist, JOYSTICK_MAX_R) / JOYSTICK_MAX_R;
        if (dist > 0) {
          aimDx = mapDx / dist;
          aimDy = mapDy / dist;
        }
      }
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      pointerToPlayerRef.current.delete(e.pointerId);
      delete joyRectCacheRef.current[pIdx];

      if (pull >= RELEASE_PULL_MIN) {
        triggerReleaseAction(pIdx, aimDx, aimDy, Math.min(1, pull));
      }
      resetJoy(pIdx);
    },
    [cornerDefs, isRotatedPortrait, triggerReleaseAction, resetJoy]
  );

  // Pointer cancelled / capture lost = abort the drag, never fire a kick.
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

      const { w, h } = logicalSizeRef.current;
      const dpr = Math.max(1, canvas.width / Math.max(1, w));
      const wideLeft = wideLeftUntilRef.current > now;
      const wideRight = wideRightUntilRef.current > now;
      const pb = getStreetPitchBounds(wideLeft, wideRight);
      const frame = getStreetPerspectiveFrame(w, h);
      const cx = (pb.left + pb.right) / 2;
      const cy = (pb.top + pb.bottom) / 2;
      const bumpers = getStreetBumpers(pb);
      const springPads = getStreetSpringPads(pb);

      if (phase === 'COUNTDOWN') {
        matchStartMs = now;
      }

      // Timed midfield street barrier: 3.5s down -> 3.5s up, but it only rises
      // once its footprint is clear of the ball and every player (exclusion zone),
      // so it can never spawn overlapping the center ball after a kickoff reset.
      const barrierHalfH = 54;
      const barrierHalfW = 9;
      const barrierFootprint: StreetAABB = {
        minX: cx - barrierHalfW,
        maxX: cx + barrierHalfW,
        minY: cy - barrierHalfH,
        maxY: cy + barrierHalfH,
      };
      const insideExpanded = (x: number, y: number, pad: number) =>
        x > barrierFootprint.minX - pad &&
        x < barrierFootprint.maxX + pad &&
        y > barrierFootprint.minY - pad &&
        y < barrierFootprint.maxY + pad;
      const barrierFootprintClear =
        !ballsRef.current.some(
          (b) => b.visible && !b.goalLocked && insideExpanded(b.x, b.y, BALL_R + 10)
        ) &&
        !entitiesRef.current.some((pl) => insideExpanded(pl.x, pl.y, PLAYER_R + 6));

      let barrierWaiting = false;
      if (phase === 'COUNTDOWN') {
        barrierPhaseRef.current = 'down';
        barrierPhaseStartRef.current = now;
        barrierProgressRef.current = 0;
      } else if (phase === 'PLAYING') {
        const phaseAgeMs = now - barrierPhaseStartRef.current;
        if (barrierPhaseRef.current === 'down' && phaseAgeMs >= 3500) {
          if (barrierFootprintClear) {
            barrierPhaseRef.current = 'up';
            barrierPhaseStartRef.current = now;
          } else {
            barrierWaiting = true; // hold down, retry next frame
          }
        } else if (barrierPhaseRef.current === 'up' && phaseAgeMs >= 3500) {
          barrierPhaseRef.current = 'down';
          barrierPhaseStartRef.current = now;
        }
      }
      const barrierActive = phase === 'PLAYING' && barrierPhaseRef.current === 'up';
      {
        const target = barrierActive ? 1 : 0;
        const step = dt / (barrierActive ? 0.35 : 0.3);
        barrierProgressRef.current += Math.max(
          -step,
          Math.min(step, target - barrierProgressRef.current)
        );
      }
      const barrierProgress = barrierProgressRef.current;
      const barrierBox: StreetAABB | null =
        barrierActive && barrierProgress > 0.35 ? barrierFootprint : null;
      activeBarrierBoxRef.current = barrierBox;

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

      // 2. Spawn Street Power-Up Crates (exclusion zone: never on/near the ball,
      // any player, another crate, a bumper, or the barrier footprint)
      if (
        phase === 'PLAYING' &&
        !matchEndLockRef.current &&
        !kickoffPendingRef.current &&
        now >= nextCrateAtRef.current &&
        cratesRef.current.length < 2
      ) {
        const crateSpotClear = (x: number, y: number, margin: number): boolean => {
          if (
            ballsRef.current.some(
              (b) =>
                b.visible &&
                Math.hypot(b.x - x, b.y - y) < CRATE_R + BALL_R + 46 * margin
            )
          )
            return false;
          if (
            entitiesRef.current.some(
              (pl) => Math.hypot(pl.x - x, pl.y - y) < CRATE_R + PLAYER_R + 42 * margin
            )
          )
            return false;
          if (
            cratesRef.current.some((c) => Math.hypot(c.x - x, c.y - y) < 76 * margin)
          )
            return false;
          if (
            bumpers.some((bm) => Math.hypot(bm.x - x, bm.y - y) < CRATE_R + bm.r + 26 * margin)
          )
            return false;
          // Barrier footprint (even while down: it may rise onto the crate)
          const qx = Math.max(barrierFootprint.minX, Math.min(barrierFootprint.maxX, x));
          const qy = Math.max(barrierFootprint.minY, Math.min(barrierFootprint.maxY, y));
          if (Math.hypot(x - qx, y - qy) < CRATE_R + 24 * margin) return false;
          return true;
        };

        const laneOffsets = [-0.17, 0.17];
        let spot: { x: number; y: number } | null = null;
        for (let attempt = 0; attempt < 24 && !spot; attempt++) {
          const laneY =
            cy +
            laneOffsets[Math.floor(Math.random() * laneOffsets.length)] *
              (pb.bottom - pb.top) +
            (Math.random() - 0.5) * 36;
          const sideX =
            cx +
            (Math.random() < 0.5 ? -1 : 1) * (pb.right - pb.left) * (0.15 + Math.random() * 0.14);
          const x = Math.max(pb.left + 44, Math.min(pb.right - 44, sideX));
          const y = Math.max(pb.top + 38, Math.min(pb.bottom - 38, laneY));
          if (crateSpotClear(x, y, 1)) spot = { x, y };
        }
        if (!spot) {
          // Deterministic fallback grid with relaxed margins
          outer: for (const xOff of [150, -150, 220, -220, 285, -285]) {
            for (const yOff of [-95, 95, -45, 45, -140, 140]) {
              const x = cx + xOff;
              const y = cy + yOff;
              if (crateSpotClear(x, y, 0.55)) {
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
          // Nowhere fair to spawn right now: retry shortly instead of overlapping.
          nextCrateAtRef.current = now + 1200;
        }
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
            // Response curve: a short drag already moves meaningfully (audit:
            // "drags barely move"), full drag still tops out at the same speed.
            const joyMag = Math.hypot(joy.dx, joy.dy);
            const curved = joyMag > 0.01 ? Math.pow(joyMag, 0.65) / joyMag : 0;
            p.vx = joy.dx * curved * speed;
            p.vy = joy.dy * curved * speed;
            if (Math.hypot(joy.dx, joy.dy) > 0.15) {
              p.angle = Math.atan2(joy.dy, joy.dx);
            }
          } else {
            p.vx *= 0.78;
            p.vy *= 0.78;
          }

          const moveDist = Math.hypot(p.vx, p.vy) * dt;
          const moveSteps = Math.max(
            1,
            Math.min(6, Math.ceil(moveDist / (PLAYER_R * 0.5)))
          );
          for (let ms = 0; ms < moveSteps; ms++) {
            p.x += (p.vx * dt) / moveSteps;
            p.y += (p.vy * dt) / moveSteps;
            constrainPlayerToPitch(p, pb, bumpers, barrierBox);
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
              for (let k = 0; k < 14; k++) {
                const a = (k / 14) * Math.PI * 2 + Math.random() * 0.25;
                const sp = 75 + Math.random() * 145;
                particlesRef.current.push({
                  x: crate.x,
                  y: crate.y,
                  vx: Math.cos(a) * sp,
                  vy: Math.sin(a) * sp,
                  color: k % 3 === 0 ? '#FFFFFF' : meta.color,
                  size: 3.5 + Math.random() * 2,
                  life: 0.42,
                  maxLife: 0.42,
                });
              }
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
        // Re-project bumped players out of walls/bumpers/barriers so bumps never push anyone into obstacles
        for (const p of entitiesRef.current) {
          constrainPlayerToPitch(p, pb, bumpers, barrierBox);
        }
      }

      // 4. Ball Physics, Dribbling, Tire Bumpers, Anti-Stuck & Single-Goal Scoring
      if (phase === 'PLAYING' && !matchEndLockRef.current) {
        const playWallBounce = () => {
          if (now - lastBounceSoundAtRef.current >= 55) {
            lastBounceSoundAtRef.current = now;
            soundManager.play('wallBounce');
          }
        };

        const posts = [
          { x: pb.left, y: cy - pb.leftGoalHalfH },
          { x: pb.left, y: cy + pb.leftGoalHalfH },
          { x: pb.right, y: cy - pb.rightGoalHalfH },
          { x: pb.right, y: cy + pb.rightGoalHalfH },
        ];

        ballsRef.current.forEach((ball) => {
          if (!ball.visible || ball.goalLocked) return;

          if (ball.possessorIdx !== null) {
            const owner = entitiesRef.current[ball.possessorIdx];
            if (!owner || owner.frozenUntil > now) {
              ball.possessorIdx = null;
            } else {
              const safePos = resolveSafeCarriedBallPos(
                owner.x,
                owner.y,
                owner.angle,
                pb,
                bumpers,
                barrierBox
              );
              ball.x = safePos.x;
              ball.y = safePos.y;
              ball.vx = owner.vx;
              ball.vy = owner.vy;
              ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.08;
              ball.stuckMs = 0;
              ball.isFire = owner.fireUntil > now;
            }
          } else {
            // Sub-stepped loose ball physics prevents tunneling through barriers/posts at high shot speeds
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
              ballTrailRef.current.push({
                x: ball.x,
                y: ball.y,
                fire: ball.isFire,
                alpha: ball.isFire ? 0.65 : 0.38,
              });
              if (ballTrailRef.current.length > 14) {
                ballTrailRef.current.shift();
              }
            }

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

            const subSteps = Math.max(1, Math.min(16, Math.ceil((spd * dt) / (BALL_R * 0.35))));
            const subDt = dt / subSteps;

            for (let stepIdx = 0; stepIdx < subSteps; stepIdx++) {
              const prevBallX = ball.x;
              const prevBallY = ball.y;
              ball.x += ball.vx * subDt;
              ball.y += ball.vy * subDt;

              // Spring Bounce Pads (angled mid-sideline catapults)
              for (const pad of springPads) {
                const nearX = Math.abs(ball.x - pad.x) <= pad.w * 0.5 + BALL_R * 0.65;
                const hitTop = pad.normalY === 1 && ball.y - BALL_R <= pad.y + pad.h * 0.5;
                const hitBot = pad.normalY === -1 && ball.y + BALL_R >= pad.y - pad.h * 0.5;
                if (nearX && (hitTop || hitBot)) {
                  ball.y =
                    pad.normalY === 1
                      ? pad.y + pad.h * 0.5 + BALL_R
                      : pad.y - pad.h * 0.5 - BALL_R;
                  const offsetFrac = (ball.x - pad.x) / Math.max(1, pad.w * 0.5);
                  ball.vx = Math.max(-520, Math.min(520, ball.vx * 1.08 + offsetFrac * 180));
                  ball.vy =
                    pad.normalY * Math.max(360, Math.min(580, Math.abs(ball.vy) * 1.28 + 140));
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
              }

              // Timed Mid-Pitch Street Barrier: swept segment test first (a fast
              // shot from close range can never jump over/through it), then the
              // exact circle-vs-AABB resolution as a safety net.
              if (barrierBox) {
                const swept = sweptCircleVsAABB(
                  prevBallX,
                  prevBallY,
                  ball.x,
                  ball.y,
                  BALL_R,
                  barrierBox
                );
                if (swept) {
                  ball.x = prevBallX + (ball.x - prevBallX) * swept.t + swept.nx * 0.5;
                  ball.y = prevBallY + (ball.y - prevBallY) * swept.t + swept.ny * 0.5;
                  const dot = ball.vx * swept.nx + ball.vy * swept.ny;
                  if (dot < 0) {
                    ball.vx = (ball.vx - 2 * dot * swept.nx) * 0.9;
                    ball.vy = (ball.vy - 2 * dot * swept.ny) * 0.9;
                    playWallBounce();
                  }
                } else {
                  const res = resolveCircleAABB(ball.x, ball.y, BALL_R, barrierBox);
                  if (res.hit) {
                    ball.x = res.x;
                    ball.y = res.y;
                    const dot = ball.vx * res.nx + ball.vy * res.ny;
                    if (dot < 0) {
                      ball.vx = (ball.vx - 2 * dot * res.nx) * 0.9;
                      ball.vy = (ball.vy - 2 * dot * res.ny) * 0.9;
                      playWallBounce();
                    }
                  }
                }
              }

              // Top / bottom wall bounce
              if (ball.y - BALL_R <= pb.top) {
                ball.y = pb.top + BALL_R;
                ball.vy = Math.abs(ball.vy) * 0.85;
                playWallBounce();
              } else if (ball.y + BALL_R >= pb.bottom) {
                ball.y = pb.bottom - BALL_R;
                ball.vy = -Math.abs(ball.vy) * 0.85;
                playWallBounce();
              }

              // Tire bumper bounce
              for (const bm of bumpers) {
                const dx = ball.x - bm.x;
                const dy = ball.y - bm.y;
                const d = Math.hypot(dx, dy);
                const minD = BALL_R + bm.r;
                if (d < minD) {
                  const nx = d > 1e-5 ? dx / d : 1;
                  const ny = d > 1e-5 ? dy / d : 0;
                  ball.x = bm.x + nx * minD;
                  ball.y = bm.y + ny * minD;
                  const dot = ball.vx * nx + ball.vy * ny;
                  if (dot < 0) {
                    ball.vx = (ball.vx - 2 * dot * nx) * 0.94 + nx * 95;
                    ball.vy = (ball.vy - 2 * dot * ny) * 0.94 + ny * 95;
                    playWallBounce();
                  }
                }
              }

              // Goal posts collision
              for (const pt of posts) {
                const dx = ball.x - pt.x;
                const dy = ball.y - pt.y;
                const d = Math.hypot(dx, dy);
                const minD = BALL_R + POST_R;
                if (d < minD) {
                  const nx = d > 1e-5 ? dx / d : 0;
                  const ny = d > 1e-5 ? dy / d : 1;
                  ball.x = pt.x + nx * minD;
                  ball.y = pt.y + ny * minD;
                  const dot = ball.vx * nx + ball.vy * ny;
                  if (dot < 0) {
                    ball.vx = (ball.vx - 2 * dot * nx) * 0.84;
                    ball.vy = (ball.vy - 2 * dot * ny) * 0.84;
                    ringEffectsRef.current.push({
                      x: pt.x,
                      y: pt.y,
                      z: 4,
                      r: 6,
                      maxR: 32,
                      color: '#FDE047',
                      life: 0.24,
                      maxLife: 0.24,
                    });
                    for (let si = 0; si < 9; si++) {
                      const ang = Math.atan2(ny, nx) + (Math.random() - 0.5) * 1.4;
                      const sp = 90 + Math.random() * 140;
                      particlesRef.current.push({
                        x: pt.x + nx * POST_R,
                        y: pt.y + ny * POST_R,
                        vx: Math.cos(ang) * sp,
                        vy: Math.sin(ang) * sp,
                        color: si % 2 === 0 ? '#FEF08A' : '#FFFFFF',
                        size: 3.6,
                        life: 0.34,
                        maxLife: 0.34,
                      });
                    }
                    shakeUntilRef.current = Math.max(shakeUntilRef.current, now + 80);
                    shakeMagRef.current = Math.max(shakeMagRef.current, 3);
                    playWallBounce();
                    triggerHaptic(16);
                  }
                }
              }

              // Left/Right side walls outside goal mouth + side-net containment inside goal throat
              const inLeftMouth = Math.abs(ball.y - cy) <= pb.leftGoalHalfH - POST_R * 0.35;
              const inRightMouth = Math.abs(ball.y - cy) <= pb.rightGoalHalfH - POST_R * 0.35;

              if (ball.x - BALL_R <= pb.left && !inLeftMouth) {
                ball.x = pb.left + BALL_R;
                ball.vx = Math.abs(ball.vx) * 0.85;
                playWallBounce();
              } else if (ball.x < pb.left) {
                const topNet = cy - pb.leftGoalHalfH + BALL_R * 0.65;
                const botNet = cy + pb.leftGoalHalfH - BALL_R * 0.65;
                if (ball.y < topNet) {
                  ball.y = topNet;
                  ball.vy = Math.abs(ball.vy) * 0.75;
                } else if (ball.y > botNet) {
                  ball.y = botNet;
                  ball.vy = -Math.abs(ball.vy) * 0.75;
                }
              }

              if (ball.x + BALL_R >= pb.right && !inRightMouth) {
                ball.x = pb.right - BALL_R;
                ball.vx = -Math.abs(ball.vx) * 0.85;
                playWallBounce();
              } else if (ball.x > pb.right) {
                const topNet = cy - pb.rightGoalHalfH + BALL_R * 0.65;
                const botNet = cy + pb.rightGoalHalfH - BALL_R * 0.65;
                if (ball.y < topNet) {
                  ball.y = topNet;
                  ball.vy = Math.abs(ball.vy) * 0.75;
                } else if (ball.y > botNet) {
                  ball.y = botNet;
                  ball.vy = -Math.abs(ball.vy) * 0.75;
                }
              }

              // Stop sub-stepping early if ball has fully crossed goal line
              const inLeftGoalStep = Math.abs(ball.y - cy) <= pb.leftGoalHalfH - POST_R * 0.3;
              const inRightGoalStep = Math.abs(ball.y - cy) <= pb.rightGoalHalfH - POST_R * 0.3;
              if (
                (ball.x + BALL_R <= pb.left && inLeftGoalStep) ||
                (ball.x - BALL_R >= pb.right && inRightGoalStep)
              ) {
                break;
              }
            }

            // Pick up loose ball (only if no barrier blocks the owner->ball line)
            const curSpd = Math.hypot(ball.vx, ball.vy);
            entitiesRef.current.forEach((p, pIdx) => {
              if (ball.possessorIdx !== null) return;
              if (p.stunCooldownUntil > now || p.frozenUntil > now) return;
              const alreadyCarrying = ballsRef.current.some(
                (other) => other.visible && other.possessorIdx === pIdx
              );
              if (alreadyCarrying) return;
              const d = Math.hypot(ball.x - p.x, ball.y - p.y);
              if (d <= PLAYER_R + BALL_R + 3) {
                if (barrierBox && segmentIntersectsAABB(p.x, p.y, ball.x, ball.y, barrierBox)) {
                  return;
                }
                if (ball.isFire && curSpd > 560 && ball.lastTouchIdx !== pIdx) {
                  p.stunCooldownUntil = now + 450;
                  const nx = (p.x - ball.x) / Math.max(1, d);
                  const ny = (p.y - ball.y) / Math.max(1, d);
                  p.x += nx * 10;
                  p.y += ny * 10;
                  constrainPlayerToPitch(p, pb, bumpers, barrierBox);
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

            // Anti-stuck safeguard in corners/bumpers
            const nearCorner =
              (ball.x < pb.left + 26 || ball.x > pb.right - 26) &&
              (ball.y < pb.top + 26 || ball.y > pb.bottom - 26);
            if (curSpd < 14 && nearCorner) {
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

          // Goal line crossing check (ball must fully cross inside tighter posts!)
          const inLeftMouthNow = Math.abs(ball.y - cy) <= pb.leftGoalHalfH - POST_R * 0.3;
          const inRightMouthNow = Math.abs(ball.y - cy) <= pb.rightGoalHalfH - POST_R * 0.3;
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

            const goalLineX = scoringTeam === 1 ? pb.left : pb.right;
            const scorerHex = scoringTeam === 0 ? teamThemes.left.hex : teamThemes.right.hex;
            ringEffectsRef.current.push(
              {
                x: goalLineX,
                y: ball.y,
                z: 4,
                r: 10,
                maxR: 72,
                color: '#FACC15',
                life: 0.42,
                maxLife: 0.42,
              },
              {
                x: goalLineX,
                y: ball.y,
                z: 4,
                r: 6,
                maxR: 52,
                color: scorerHex,
                life: 0.34,
                maxLife: 0.34,
              }
            );
            goalRippleRef.current = {
              side: scoringTeam === 1 ? 'left' : 'right',
              until: now + 650,
            };
            goalFlashUntilRef.current = now + 220;
            shakeUntilRef.current = now + 260;
            shakeMagRef.current = 7;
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
                if (!matchEndLockRef.current) {
                  resetPositions(false);
                }
              }, 1050);
            }
          }
        });
      }

      // 5. Update trails, particles & banners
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

      // Possession indicator sync (setState only when the carrier actually changes)
      {
        const liveBall = ballsRef.current.find((b) => b.visible && !b.goalLocked);
        const carrier =
          phase === 'PLAYING' && liveBall && liveBall.possessorIdx !== null
            ? entitiesRef.current[liveBall.possessorIdx]
            : undefined;
        const key =
          phase !== 'PLAYING' || !liveBall
            ? 'none'
            : carrier
              ? `p${carrier.playerIdx}`
              : 'free';
        if (key !== possessionKeyRef.current) {
          possessionKeyRef.current = key;
          setPossession(
            key === 'none'
              ? null
              : key === 'free' || !carrier
                ? 'free'
                : { name: carrier.name, teamIdx: carrier.teamIdx }
          );
        }
      }

      // ======================== DRAW COMPLETE 2.5D STREET ARENA ========================
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (!reducedMotion && now < shakeUntilRef.current) {
        const frac = Math.max(0, (shakeUntilRef.current - now) / 260);
        const mag = shakeMagRef.current * frac;
        ctx.translate((Math.random() - 0.5) * 2 * mag, (Math.random() - 0.5) * 2 * mag);
      }

      const proj = (wx: number, wy: number, wz = 0) => projectWorldToScreen(wx, wy, wz, frame);

      // Night street backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#070D19');
      bgGrad.addColorStop(0.55, '#0F172A');
      bgGrad.addColorStop(1, '#09101E');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-16, -16, w + 32, h + 32);

      // Court 4 ground corners in perspective
      const cTL = proj(0, 0, 0);
      const cTR = proj(WORLD_W, 0, 0);
      const cBR = proj(WORLD_W, WORLD_H, 0);
      const cBL = proj(0, WORLD_H, 0);

      // Outer Sidewalk Apron Frame around the entire pitch + goals (completely inside viewport!)
      const apronMarginX = WORLD_GOAL_DEPTH + 18;
      const aTL = proj(-apronMarginX, -14, 0);
      const aTR = proj(WORLD_W + apronMarginX, -14, 0);
      const aBR = proj(WORLD_W + apronMarginX, WORLD_H + 14, 0);
      const aBL = proj(-apronMarginX, WORLD_H + 14, 0);

      ctx.fillStyle = '#162033';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(aTL.x, aTL.y);
      ctx.lineTo(aTR.x, aTR.y);
      ctx.lineTo(aBR.x, aBR.y);
      ctx.lineTo(aBL.x, aBL.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sidewalk expansion joint lines along the outer apron
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= WORLD_W; gx += 160) {
        const t1 = proj(gx, -14, 0);
        const t2 = proj(gx, 0, 0);
        const b1 = proj(gx, WORLD_H, 0);
        const b2 = proj(gx, WORLD_H + 14, 0);
        ctx.beginPath();
        ctx.moveTo(t1.x, t1.y);
        ctx.lineTo(t2.x, t2.y);
        ctx.moveTo(b1.x, b1.y);
        ctx.lineTo(b2.x, b2.y);
        ctx.stroke();
      }

      // Far Concrete Back Wall rising above the far touchline (strictly inside frame.farY - wallHeightPx!)
      const wallTopY = frame.farY - frame.wallHeightPx;
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(aTL.x, aTL.y);
      ctx.lineTo(aTL.x, wallTopY);
      ctx.lineTo(aTR.x, wallTopY);
      ctx.lineTo(aTR.x, aTR.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Street curb hazard chevrons along far wall base
      const wallSteps = 14;
      for (let i = 0; i < wallSteps; i++) {
        const x1 = cTL.x + (i / wallSteps) * (cTR.x - cTL.x);
        const x2 = cTL.x + ((i + 0.55) / wallSteps) * (cTR.x - cTL.x);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(250, 204, 21, 0.45)' : 'rgba(249, 115, 22, 0.35)';
        ctx.fillRect(x1, cTL.y - 6, x2 - x1, 4);
      }

      // Chain-link fence posts along far wall top
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(aTL.x, wallTopY + 5);
      ctx.lineTo(aTR.x, wallTopY + 5);
      ctx.stroke();
      for (let i = 0; i <= 10; i++) {
        const px = aTL.x + (i / 10) * (aTR.x - aTL.x);
        ctx.beginPath();
        ctx.moveTo(px, wallTopY);
        ctx.lineTo(px, cTL.y - 3);
        ctx.stroke();
      }

      // Warm corner streetlamp glow cones over far corners (clipped cleanly inside outer slab)
      for (const lampX of [cTL.x + 28, cTR.x - 28]) {
        const lampGrad = ctx.createRadialGradient(lampX, wallTopY + 4, 4, lampX, wallTopY + 34, 88);
        lampGrad.addColorStop(0, 'rgba(253, 224, 71, 0.22)');
        lampGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = lampGrad;
        ctx.beginPath();
        ctx.arc(lampX, wallTopY + 26, 88, 0, Math.PI * 2);
        ctx.fill();
      }

      // Front Beveled Curb Slab Lip below near touchline (3D platform thickness!)
      ctx.fillStyle = '#0B1324';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(aBL.x, aBL.y);
      ctx.lineTo(aBR.x, aBR.y);
      ctx.lineTo(aBR.x, aBR.y + frame.curbDepthPx);
      ctx.lineTo(aBL.x, aBL.y + frame.curbDepthPx);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Asphalt Court Surface (complete 4-corner perspective trapezoid)
      const asphaltGrad = ctx.createLinearGradient(0, cTL.y, 0, cBL.y);
      asphaltGrad.addColorStop(0, '#1B2638');
      asphaltGrad.addColorStop(0.5, '#27354A');
      asphaltGrad.addColorStop(1, '#1F2C40');
      ctx.fillStyle = asphaltGrad;
      ctx.beginPath();
      ctx.moveTo(cTL.x, cTL.y);
      ctx.lineTo(cTR.x, cTR.y);
      ctx.lineTo(cBR.x, cBR.y);
      ctx.lineTo(cBL.x, cBL.y);
      ctx.closePath();
      ctx.fill();

      // Perspective-aligned diagonal asphalt street wear lines clipped cleanly to pitch polygon
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cTL.x, cTL.y);
      ctx.lineTo(cTR.x, cTR.y);
      ctx.lineTo(cBR.x, cBR.y);
      ctx.lineTo(cBL.x, cBL.y);
      ctx.closePath();
      ctx.clip();

      ctx.strokeStyle = 'rgba(255,255,255,0.045)';
      ctx.lineWidth = 1.6;
      for (let sx = 60; sx < WORLD_W; sx += 72) {
        const sTop = proj(sx, 0, 0);
        const sBot = proj(sx - 44, WORLD_H, 0);
        ctx.beginPath();
        ctx.moveTo(sTop.x, sTop.y);
        ctx.lineTo(sBot.x, sBot.y);
        ctx.stroke();
      }

      // Alternating subtle perspective asphalt mowing/tar bands
      ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
      for (let b = 0; b < 8; b += 2) {
        const xA = (b / 8) * WORLD_W;
        const xB = ((b + 1) / 8) * WORLD_W;
        const p1 = proj(xA, 0, 0);
        const p2 = proj(xB, 0, 0);
        const p3 = proj(xB, WORLD_H, 0);
        const p4 = proj(xA, WORLD_H, 0);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Double-points neon outer pitch border (complete 4-sided chalk perimeter)
      ctx.strokeStyle =
        doubleActiveNow || isGoldenGoal ? '#F97316' : 'rgba(250, 204, 21, 0.78)';
      ctx.lineWidth = doubleActiveNow || isGoldenGoal ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(cTL.x, cTL.y);
      ctx.lineTo(cTR.x, cTR.y);
      ctx.lineTo(cBR.x, cBR.y);
      ctx.lineTo(cBL.x, cBL.y);
      ctx.closePath();
      ctx.stroke();

      // Neon chalk midfield line
      const midTop = proj(WORLD_CX, 0, 0);
      const midBot = proj(WORLD_CX, WORLD_H, 0);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.56)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(midTop.x, midTop.y);
      ctx.lineTo(midBot.x, midBot.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Perspective-projected center circle
      ctx.beginPath();
      const centerCircleR = 76;
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const pt = proj(WORLD_CX + Math.cos(a) * centerCircleR, WORLD_CY + Math.sin(a) * centerCircleR, 0);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.stroke();

      // Left & Right perspective penalty boxes (proportional to tighter goals)
      const penW = 94;
      const penHalfH = 92;
      for (const isLeft of [true, false]) {
        const xInner = isLeft ? penW : WORLD_W - penW;
        const xLine = isLeft ? 0 : WORLD_W;
        const p1 = proj(xLine, WORLD_CY - penHalfH, 0);
        const p2 = proj(xInner, WORLD_CY - penHalfH, 0);
        const p3 = proj(xInner, WORLD_CY + penHalfH, 0);
        const p4 = proj(xLine, WORLD_CY + penHalfH, 0);
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.36)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.stroke();
      }

      // Corner quarter-arcs on all 4 corners
      const cornerArcR = 26;
      const corners = [
        { cx: 0, cy: 0, start: 0, end: Math.PI / 2 },
        { cx: WORLD_W, cy: 0, start: Math.PI / 2, end: Math.PI },
        { cx: WORLD_W, cy: WORLD_H, start: Math.PI, end: Math.PI * 1.5 },
        { cx: 0, cy: WORLD_H, start: Math.PI * 1.5, end: Math.PI * 2 },
      ];
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.52)';
      ctx.lineWidth = 2;
      for (const c of corners) {
        ctx.beginPath();
        for (let i = 0; i <= 10; i++) {
          const a = c.start + (i / 10) * (c.end - c.start);
          const pt = proj(c.cx + Math.cos(a) * cornerArcR, c.cy + Math.sin(a) * cornerArcR, 0);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      }

      // Street graffiti center watermark
      const midCenter = proj(WORLD_CX, WORLD_CY, 0);
      ctx.save();
      ctx.font = `900 ${Math.max(13, Math.round(18 * midCenter.depthScale))}px Cairo, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillText('STREET SOCCER', midCenter.x, midCenter.y);
      ctx.restore();

      // Spring / Bounce Pads on midfield touchlines (projected in perspective)
      springPads.forEach((pad) => {
        const hitAgo = now - (springBounceAtRef.current[pad.id] ?? 0);
        const recoil = hitAgo < 240 ? Math.sin((hitAgo / 240) * Math.PI) * 7 : 0;
        const padCenterY = pad.y + pad.normalY * recoil;
        const tl = proj(pad.x - pad.w * 0.5, padCenterY - pad.h * 0.5, 4);
        const tr = proj(pad.x + pad.w * 0.5, padCenterY - pad.h * 0.5, 4);
        const br = proj(pad.x + pad.w * 0.5, padCenterY + pad.h * 0.5, 4);
        const bl = proj(pad.x - pad.w * 0.5, padCenterY + pad.h * 0.5, 4);

        ctx.save();
        ctx.fillStyle = hitAgo < 200 ? '#FDE047' : '#F97316';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(tl.x, tl.y);
        ctx.lineTo(tr.x, tr.y);
        ctx.lineTo(br.x, br.y);
        ctx.lineTo(bl.x, bl.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.8;
        for (let sx = -pad.w * 0.3; sx <= pad.w * 0.3; sx += 16) {
          const pL = proj(pad.x + sx - 5, padCenterY - 3 * pad.normalY, 4);
          const pM = proj(pad.x + sx, padCenterY + 3 * pad.normalY, 4);
          const pR = proj(pad.x + sx + 5, padCenterY - 3 * pad.normalY, 4);
          ctx.beginPath();
          ctx.moveTo(pL.x, pL.y);
          ctx.lineTo(pM.x, pM.y);
          ctx.lineTo(pR.x, pR.y);
          ctx.stroke();
        }
        ctx.restore();
      });

      // Complete 3D Perspective Street Goals (with back frame, roof, side nets, and dynamic score ripple)
      const drawStreetGoal3D = (
        side: 'left' | 'right',
        halfH: number,
        colorHex: string,
        widened: boolean
      ) => {
        const rippleActive =
          goalRippleRef.current?.side === side && now < goalRippleRef.current.until;
        const rippleFrac =
          rippleActive && goalRippleRef.current
            ? (goalRippleRef.current.until - now) / 650
            : 0;
        const netPull = rippleActive
          ? Math.sin((1 - rippleFrac) * Math.PI * 5) * 10 * rippleFrac
          : 0;

        const frontX = side === 'left' ? 0 : WORLD_W;
        const backX =
          side === 'left'
            ? -WORLD_GOAL_DEPTH - Math.abs(netPull)
            : WORLD_W + WORLD_GOAL_DEPTH + Math.abs(netPull);
        const topY = WORLD_CY - halfH;
        const botY = WORLD_CY + halfH;
        const goalH3D = 22;

        const fTopG = proj(frontX, topY, 0);
        const fBotG = proj(frontX, botY, 0);
        const bTopG = proj(backX, topY, 0);
        const bBotG = proj(backX, botY, 0);

        const fTopR = proj(frontX, topY, goalH3D);
        const fBotR = proj(frontX, botY, goalH3D);
        const bTopR = proj(backX, topY, goalH3D * 0.85);
        const bBotR = proj(backX, botY, goalH3D * 0.85);

        const netFill = rippleActive
          ? 'rgba(250, 204, 21, 0.28)'
          : widened
            ? 'rgba(34, 197, 94, 0.22)'
            : 'rgba(15, 23, 42, 0.62)';
        const netGrid = rippleActive ? 'rgba(254, 240, 138, 0.65)' : 'rgba(255,255,255,0.22)';
        const frameCol = rippleActive ? '#FACC15' : widened ? '#22C55E' : colorHex;

        // Ground shadow floor of goal cage
        ctx.fillStyle = netFill;
        ctx.beginPath();
        ctx.moveTo(fTopG.x, fTopG.y);
        ctx.lineTo(bTopG.x, bTopG.y);
        ctx.lineTo(bBotG.x, bBotG.y);
        ctx.lineTo(fBotG.x, fBotG.y);
        ctx.closePath();
        ctx.fill();

        // Back net face
        ctx.fillStyle = netFill;
        ctx.beginPath();
        ctx.moveTo(bTopG.x, bTopG.y);
        ctx.lineTo(bBotG.x, bBotG.y);
        ctx.lineTo(bBotR.x, bBotR.y);
        ctx.lineTo(bTopR.x, bTopR.y);
        ctx.closePath();
        ctx.fill();

        // Top side net + Bottom side net + Roof mesh
        ctx.strokeStyle = netGrid;
        ctx.lineWidth = 1;
        for (let i = 1; i <= 5; i++) {
          const f = i / 6;
          // Back vertical mesh strands
          ctx.beginPath();
          ctx.moveTo(
            bTopG.x + (bBotG.x - bTopG.x) * f,
            bTopG.y + (bBotG.y - bTopG.y) * f
          );
          ctx.lineTo(
            bTopR.x + (bBotR.x - bTopR.x) * f,
            bTopR.y + (bBotR.y - bTopR.y) * f
          );
          ctx.stroke();

          // Roof cross strands
          ctx.beginPath();
          ctx.moveTo(
            fTopR.x + (bTopR.x - fTopR.x) * f,
            fTopR.y + (bTopR.y - fTopR.y) * f
          );
          ctx.lineTo(
            fBotR.x + (bBotR.x - fBotR.x) * f,
            fBotR.y + (bBotR.y - fBotR.y) * f
          );
          ctx.stroke();
        }

        // 3D Cage struts
        ctx.strokeStyle = frameCol;
        ctx.lineWidth = rippleActive ? 3.5 : 2.6;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        // Ground frame
        ctx.moveTo(fTopG.x, fTopG.y);
        ctx.lineTo(bTopG.x, bTopG.y);
        ctx.lineTo(bBotG.x, bBotG.y);
        ctx.lineTo(fBotG.x, fBotG.y);
        // Back vertical posts
        ctx.moveTo(bTopG.x, bTopG.y);
        ctx.lineTo(bTopR.x, bTopR.y);
        ctx.moveTo(bBotG.x, bBotG.y);
        ctx.lineTo(bBotR.x, bBotR.y);
        // Roof perimeter & front crossbar
        ctx.moveTo(fTopR.x, fTopR.y);
        ctx.lineTo(bTopR.x, bTopR.y);
        ctx.lineTo(bBotR.x, bBotR.y);
        ctx.lineTo(fBotR.x, fBotR.y);
        ctx.lineTo(fTopR.x, fTopR.y);
        // Front vertical posts
        ctx.moveTo(fTopG.x, fTopG.y);
        ctx.lineTo(fTopR.x, fTopR.y);
        ctx.moveTo(fBotG.x, fBotG.y);
        ctx.lineTo(fBotR.x, fBotR.y);
        ctx.stroke();

        // Front Goalpost Bases
        for (const pPost of [fTopG, fBotG]) {
          ctx.fillStyle = '#F8FAFC';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pPost.x, pPost.y, POST_R * pPost.unitScale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      };

      drawStreetGoal3D('left', pb.leftGoalHalfH, teamThemes.left.hex, wideLeft);
      drawStreetGoal3D('right', pb.rightGoalHalfH, teamThemes.right.hex, wideRight);

      // Timed Mid-Pitch Street Barrier (3D rising yellow/black bollard block)
      {
        const bHeight = barrierProgress > 0.12 ? 22 * barrierProgress : 0;
        const g1 = proj(WORLD_CX - barrierHalfW, WORLD_CY - barrierHalfH, 0);
        const g2 = proj(WORLD_CX + barrierHalfW, WORLD_CY - barrierHalfH, 0);
        const g3 = proj(WORLD_CX + barrierHalfW, WORLD_CY + barrierHalfH, 0);
        const g4 = proj(WORLD_CX - barrierHalfW, WORLD_CY + barrierHalfH, 0);

        if (bHeight > 2) {
          const t1 = proj(WORLD_CX - barrierHalfW, WORLD_CY - barrierHalfH, bHeight);
          const t2 = proj(WORLD_CX + barrierHalfW, WORLD_CY - barrierHalfH, bHeight);
          const t3 = proj(WORLD_CX + barrierHalfW, WORLD_CY + barrierHalfH, bHeight);
          const t4 = proj(WORLD_CX - barrierHalfW, WORLD_CY + barrierHalfH, bHeight);

          ctx.save();
          // Front south cap + left/right bevels
          ctx.fillStyle = barrierActive ? '#CA8A04' : 'rgba(202, 138, 4, 0.35)';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(g4.x, g4.y);
          ctx.lineTo(g3.x, g3.y);
          ctx.lineTo(t3.x, t3.y);
          ctx.lineTo(t4.x, t4.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = barrierActive ? '#FACC15' : 'rgba(250, 204, 21, 0.45)';
          ctx.beginPath();
          ctx.moveTo(t1.x, t1.y);
          ctx.lineTo(t2.x, t2.y);
          ctx.lineTo(t3.x, t3.y);
          ctx.lineTo(t4.x, t4.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.save();
          ctx.strokeStyle = barrierWaiting
            ? `rgba(250, 204, 21, ${reducedMotion ? 0.75 : 0.45 + Math.abs(Math.sin(now * 0.01)) * 0.45})`
            : 'rgba(250, 204, 21, 0.35)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(g1.x, g1.y);
          ctx.lineTo(g2.x, g2.y);
          ctx.lineTo(g3.x, g3.y);
          ctx.lineTo(g4.x, g4.y);
          ctx.closePath();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // Street Tire Bumpers (projected 3D stacked rubber tires)
      bumpers.forEach((bm) => {
        const base = proj(bm.x, bm.y, 0);
        const top = proj(bm.x, bm.y, 7);
        const rPx = bm.r * base.unitScale;
        ctx.save();
        // Sidewall base
        ctx.fillStyle = '#0B1120';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(base.x, base.y + 2, rPx, rPx * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Top tread
        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = Math.max(2, 2.8 * top.unitScale);
        ctx.beginPath();
        ctx.ellipse(top.x, top.y, rPx, rPx * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.ellipse(top.x, top.y, rPx * 0.56, rPx * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      });

      // Power-Up Crates (projected with ground shadow + hover bob)
      cratesRef.current.forEach((crate) => {
        const meta = POWER_META[crate.type];
        const bob = Math.sin(now * 0.006 + crate.id) * 3.5;
        const ground = proj(crate.x, crate.y, 0);
        const box = proj(crate.x, crate.y, 8 + bob);
        const cr = CRATE_R * box.unitScale;

        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.ellipse(ground.x, ground.y + 2, cr * 0.95, cr * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(box.x, box.y);
        ctx.fillStyle = meta.bg;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-cr, -cr, cr * 2, cr * 2, 6);
        ctx.fill();
        ctx.stroke();

        ctx.font = `${Math.max(12, Math.round(15 * box.depthScale))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.emoji, 0, 1);
        ctx.restore();
      });

      // Expanding shockwave / kick / post-hit rings (projected onto ground)
      ringEffectsRef.current.forEach((rg) => {
        const rp = proj(rg.x, rg.y, rg.z);
        const radiusPx = rg.r * rp.unitScale;
        ctx.save();
        ctx.globalAlpha = Math.max(0, (rg.life / rg.maxLife) * 0.82);
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(1.8, 3 * rp.unitScale);
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, radiusPx, radiusPx * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Particles (projected)
      particlesRef.current.forEach((pt) => {
        const pp = proj(pt.x, pt.y, 3);
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, pt.size * pp.unitScale, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // Ball motion trail (projected)
      ballTrailRef.current.forEach((tr, idx) => {
        const frac = (idx + 1) / Math.max(1, ballTrailRef.current.length);
        const tp = proj(tr.x, tr.y, 3);
        const r = BALL_R * tp.unitScale * (0.35 + frac * 0.55);
        ctx.fillStyle = tr.fire
          ? `rgba(249, 115, 22, ${tr.alpha * 0.85})`
          : `rgba(248, 250, 252, ${tr.alpha * 0.65})`;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Depth-sorted Players + Ball (back-to-front by world Y)
      const renderItems: Array<{ y: number; draw: () => void }> = [];
      entitiesRef.current.forEach((p, idx) => {
        const teamHex = p.teamIdx === 0 ? teamThemes.left.hex : teamThemes.right.hex;
        const hasBall = ballsRef.current.some((b) => b.visible && b.possessorIdx === idx);
        const joy = joysRef.current[idx];
        const aimMag = joy?.active ? Math.hypot(joy.dx, joy.dy) : 0;
        const aimDx = aimMag > 0 ? joy.dx / aimMag : Math.cos(p.angle);
        const aimDy = aimMag > 0 ? joy.dy / aimMag : Math.sin(p.angle);
        renderItems.push({
          y: p.y,
          draw: () =>
            drawStreetPlayer(ctx, p, hasBall, aimDx, aimDy, aimMag, now, teamHex, frame, reducedMotion),
        });
      });
      ballsRef.current.forEach((ball) => {
        renderItems.push({
          y: ball.y + 0.5,
          draw: () => drawStreetBall(ctx, ball, now, frame),
        });
      });
      renderItems.sort((a, b) => a.y - b.y);
      renderItems.forEach((item) => item.draw());

      // Floating Power Popups (projected)
      bannersRef.current.forEach((bn) => {
        const bp = proj(bn.x, bn.y, 26);
        ctx.save();
        ctx.globalAlpha = Math.min(1, bn.life);
        ctx.font = '900 12px Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#0F172A';
        ctx.strokeText(bn.text, bp.x, bp.y);
        ctx.fillStyle = bn.color;
        ctx.fillText(bn.text, bp.x, bp.y);
        ctx.restore();
      });

      if (!reducedMotion && now < goalFlashUntilRef.current) {
        const flashAlpha = Math.max(0, ((goalFlashUntilRef.current - now) / 220) * 0.28);
        ctx.fillStyle = `rgba(250, 204, 21, ${flashAlpha.toFixed(3)})`;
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
    isGoldenGoal,
    finishMatch,
    resetPositions,
    showPowerToast,
    reducedMotion,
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
            style={{ top: 'calc(34px + env(safe-area-inset-top, 0px))' }}
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full bg-black/85 border border-white/15 px-3 py-0.5 shadow-md text-[11px] sm:text-xs font-black text-white tabular-nums whitespace-nowrap"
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

          {/* Possession indicator: who has the ball, in their team color.
              Simultaneous real-time game, so this replaces a turn indicator. */}
          {phase === 'PLAYING' && possession && (
            <div
              className="pointer-events-none absolute inset-x-0 z-30 flex justify-center px-4"
              style={{ top: 'calc(62px + env(safe-area-inset-top, 0px))' }}
            >
              <div
                key={possession === 'free' ? 'free' : possession.name}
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
                <span aria-hidden="true">⚽</span>
                {possession === 'free' ? (
                  <span>الكورة حرة — اجري عليها!</span>
                ) : (
                  <>
                    <span className="truncate max-w-[110px]">الكورة مع {possession.name}</span>
                    <span
                      style={{
                        color:
                          possession.teamIdx === 0
                            ? teamThemes.left.hex
                            : teamThemes.right.hex,
                      }}
                    >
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
                <div className="text-[11px] font-black tracking-[0.22em] text-amber-200/90 uppercase mb-0.5">
                  GOAL!
                </div>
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

          {/* Zero-Re-Render Corner Multi-Touch Drag-to-Aim Joysticks (strictly in outer gutters) */}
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
                  style={{
                    borderColor: teamHex,
                    backgroundColor: 'rgba(15, 23, 42, 0.56)',
                  }}
                  className="pointer-events-none relative w-full h-full rounded-full border-[3px] shadow-[0_4px_0_rgba(0,0,0,0.4)] flex items-center justify-center"
                >
                  <span
                    style={{
                      backgroundColor: teamHex,
                      textOverflow: 'ellipsis',
                    }}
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
                      transform: 'translate3d(0px, 0px, 0) scale(1)',
                    }}
                    className="pointer-events-none w-8 h-8 rounded-full border-[3px] shadow-[0_3px_0_#111827]"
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
