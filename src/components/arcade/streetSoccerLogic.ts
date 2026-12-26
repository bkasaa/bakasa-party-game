// Pure simulation logic for top-down street soccer (قعدة الشلة v3.4.0).
//
// Everything here is deterministic and game-clock based: callers pass `now`
// (milliseconds on the match clock) in, and no setTimeout / wall-clock reads
// happen inside. That keeps the goalkeeper-gloves state machine testable
// (see streetSoccerLogic.test.ts) and immune to tab-switch timer drift.
//
// Pitch: fixed camera, whole pitch visible, landscape ~1.65:1, goals left
// and right like normal football. Team 0 defends the LEFT goal and attacks
// right (+x); team 1 defends the RIGHT goal and attacks left (-x).

export type TeamIdx = 0 | 1;

export const PITCH = {
  W: 990,
  H: 600,
  CX: 495,
  CY: 300,
  GOAL_DEPTH: 42,
  GOAL_HALF: 70,
  GOAL_WIDE_HALF: 98,
  PEN_DEPTH: 168,
  PEN_HALF: 188,
  CHAMFER: 48,
  WALL_RESTITUTION: 0.76,
  PLAYER_R: 19,
  BALL_R: 12.5,
  POST_R: 6,
  MAX_SHOT_SPEED: 1020,
} as const;

export const GLOVES = {
  HOLD_MS: 5000,
  CATCH_RADIUS: 38,
  /** Shots faster than this fraction of max shot speed are parried, not caught. */
  STRONG_SHOT_FRAC: 0.75,
  MANUAL_POWER_MIN: 0.5,
  MANUAL_POWER_MAX: 0.85,
  EXPIRY_POWER: 0.55,
  /** Release aim may deviate at most this far from straight forward. */
  MAX_RELEASE_ANGLE_RAD: (65 * Math.PI) / 180,
  PLAYER_COOLDOWN_MS: 2500,
  TEAM_COOLDOWN_MS: 3000,
  PARRY_RECOVERY_MS: 700,
  /** Holder may shuffle this far from the catch point before it counts as moving. */
  MOVE_RELEASE_DIST: 34,
  MOVE_RELEASE_SPEED: 90,
  MOVE_GRACE_MS: 300,
} as const;

/** Drag-charge: full power needs ~1s of held drag (cap inside 0.9–1.2s spec). */
export const CHARGE_CAP_MS = 1000;

export interface PlayerSnapshot {
  idx: number;
  team: TeamIdx;
  x: number;
  y: number;
  frozen?: boolean;
}

export interface BallSnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  possessorIdx: number | null;
  lastTouchTeam: TeamIdx | null;
}

export function forwardDir(team: TeamIdx): 1 | -1 {
  return team === 0 ? 1 : -1;
}

export function ownGoalCenter(team: TeamIdx): { x: number; y: number } {
  return { x: team === 0 ? 0 : PITCH.W, y: PITCH.CY };
}

/** Is (x,y) inside `team`'s own penalty area? */
export function isInOwnPenaltyArea(team: TeamIdx, x: number, y: number): boolean {
  if (Math.abs(y - PITCH.CY) > PITCH.PEN_HALF) return false;
  return team === 0 ? x <= PITCH.PEN_DEPTH : x >= PITCH.W - PITCH.PEN_DEPTH;
}

/**
 * The one gloved keeper per team: the teammate inside their own penalty area
 * closest to their own goal. Ties break to the lower player index so the
 * choice is stable frame to frame. Returns null when nobody is in the area.
 */
export function selectKeeper(players: PlayerSnapshot[], team: TeamIdx): number | null {
  const goal = ownGoalCenter(team);
  let best: number | null = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p.team !== team || p.frozen) continue;
    if (!isInOwnPenaltyArea(team, p.x, p.y)) continue;
    const d = Math.hypot(p.x - goal.x, p.y - goal.y);
    if (d < bestDist - 1e-9) {
      bestDist = d;
      best = p.idx;
    }
  }
  return best;
}

export function segmentPointDistance(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  px: number,
  py: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq < 1e-9 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

/** Effective shot pull: drag distance scaled by how long the drag was charged. */
export function chargePower(pull: number, heldMs: number): number {
  const clampedPull = Math.max(0, Math.min(1, pull));
  const chargeFrac = Math.max(0, Math.min(1, heldMs / CHARGE_CAP_MS));
  return clampedPull * (0.55 + 0.45 * chargeFrac);
}

// ---------------------------------------------------------------------------
// Goalkeeper gloves state machine
// ---------------------------------------------------------------------------

export type GloveReleaseReason = 'manual' | 'expiry' | 'left-area' | 'movement' | 'frozen';

export interface GloveRelease {
  holderIdx: number;
  team: TeamIdx;
  reason: GloveReleaseReason;
  vx: number;
  vy: number;
  powerFrac: number;
}

export interface GloveState {
  holderIdx: number | null;
  holderTeam: TeamIdx | null;
  caughtAt: number | null;
  deadline: number | null;
  catchX: number;
  catchY: number;
  lastTickSecond: number | null;
  cooldownUntilByPlayer: Record<number, number>;
  cooldownUntilByTeam: [number, number];
  /** After a release a team cannot re-catch until an opponent touches the ball. */
  blockedUntilOpponentTouch: [boolean, boolean];
}

export function createGloveState(): GloveState {
  return {
    holderIdx: null,
    holderTeam: null,
    caughtAt: null,
    deadline: null,
    catchX: 0,
    catchY: 0,
    lastTickSecond: null,
    cooldownUntilByPlayer: {},
    cooldownUntilByTeam: [0, 0],
    blockedUntilOpponentTouch: [false, false],
  };
}

export function isGloveHolder(state: GloveState, playerIdx: number): boolean {
  return state.holderIdx === playerIdx;
}

export function gloveRemainingMs(state: GloveState, now: number): number {
  if (state.holderIdx === null || state.deadline === null) return 0;
  return Math.max(0, state.deadline - now);
}

/** Record a ball touch: an opponent touch re-arms the other team's gloves. */
export function noteBallTouch(state: GloveState, touchingTeam: TeamIdx): void {
  state.blockedUntilOpponentTouch[touchingTeam === 0 ? 1 : 0] = false;
}

/**
 * Clamp an aim direction so it always points forward (away from the holder's
 * own goal), at most MAX_RELEASE_ANGLE from straight forward. A keeper can
 * therefore never throw the ball into their own goal, and the direction is
 * never random: a backwards aim collapses to the nearest forward edge.
 */
export function clampForwardAim(
  team: TeamIdx,
  dx: number,
  dy: number
): { dx: number; dy: number } {
  const fwd = forwardDir(team);
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { dx: fwd, dy: 0 };
  const nx = dx / len;
  const ny = dy / len;
  const forwardComponent = nx * fwd;
  const maxSide = Math.sin(GLOVES.MAX_RELEASE_ANGLE_RAD);
  const minForward = Math.cos(GLOVES.MAX_RELEASE_ANGLE_RAD);
  if (forwardComponent >= minForward) return { dx: nx, dy: ny };
  const sideSign = ny !== 0 ? Math.sign(ny) : 1;
  return { dx: fwd * minForward, dy: sideSign * maxSide };
}

/** Deterministic forward/center release direction from a holder position. */
export function forwardCenterAim(
  team: TeamIdx,
  x: number,
  y: number
): { dx: number; dy: number } {
  // Aim at a point ahead of the holder pulled toward the center line, so an
  // expiry throw goes up-field and infield, never sideways into touch.
  const fwd = forwardDir(team);
  const targetX = x + fwd * PITCH.W * 0.42;
  const targetY = PITCH.CY + (y - PITCH.CY) * 0.35;
  return clampForwardAim(team, targetX - x, targetY - y);
}

export function computeReleaseVelocity(
  team: TeamIdx,
  x: number,
  y: number,
  reason: GloveReleaseReason,
  aim?: { dx: number; dy: number; pull: number }
): { vx: number; vy: number; powerFrac: number } {
  if (reason === 'manual' && aim) {
    const dir = clampForwardAim(team, aim.dx, aim.dy);
    const pull = Math.max(0, Math.min(1, aim.pull));
    const powerFrac =
      GLOVES.MANUAL_POWER_MIN + (GLOVES.MANUAL_POWER_MAX - GLOVES.MANUAL_POWER_MIN) * pull;
    const speed = powerFrac * PITCH.MAX_SHOT_SPEED;
    return { vx: dir.dx * speed, vy: dir.dy * speed, powerFrac };
  }
  const dir = forwardCenterAim(team, x, y);
  const powerFrac = reason === 'expiry' ? GLOVES.EXPIRY_POWER : 0.5;
  const speed = powerFrac * PITCH.MAX_SHOT_SPEED;
  return { vx: dir.dx * speed, vy: dir.dy * speed, powerFrac };
}

function applyRelease(
  state: GloveState,
  now: number,
  reason: GloveReleaseReason,
  aim?: { dx: number; dy: number; pull: number }
): GloveRelease | null {
  if (state.holderIdx === null || state.holderTeam === null) return null;
  const holderIdx = state.holderIdx;
  const team = state.holderTeam;
  const vel = computeReleaseVelocity(team, state.catchX, state.catchY, reason, aim);
  state.holderIdx = null;
  state.holderTeam = null;
  state.caughtAt = null;
  state.deadline = null;
  state.lastTickSecond = null;
  // Anti-stall cooldowns: neither this player nor their team can immediately
  // re-catch, and the gloves stay disarmed until an opponent touches the ball.
  state.cooldownUntilByPlayer[holderIdx] = now + GLOVES.PLAYER_COOLDOWN_MS;
  state.cooldownUntilByTeam[team] = now + GLOVES.TEAM_COOLDOWN_MS;
  state.blockedUntilOpponentTouch[team] = true;
  return { holderIdx, team, reason, vx: vel.vx, vy: vel.vy, powerFrac: vel.powerFrac };
}

/** Manual aimed throw by the holder (drag + release). Power 50–85% of max. */
export function manualGloveRelease(
  state: GloveState,
  now: number,
  aimDx: number,
  aimDy: number,
  pull: number
): GloveRelease | null {
  return applyRelease(state, now, 'manual', { dx: aimDx, dy: aimDy, pull });
}

export type KeeperContactResult =
  | { kind: 'none' }
  | { kind: 'catch'; keeperIdx: number; team: TeamIdx }
  | { kind: 'parry'; keeperIdx: number; team: TeamIdx; vx: number; vy: number; speed: number };

/**
 * Swept keeper contact for one physics sub-step: the ball travelled from
 * (prevX,prevY) to (ball.x,ball.y). A fast shot can therefore never tunnel
 * through the keeper's gloves. Mutates `state` on catch/parry.
 *
 * Catch rules: ball loose, last touch opponent or nobody (a teammate's pass
 * is never "caught" — it is collected as normal possession by the caller),
 * keeper is the designated gloved player, cooldowns expired, and the shot is
 * not strong (>75% of max shot speed is parried away instead).
 */
export function evaluateKeeperContact(
  state: GloveState,
  now: number,
  players: PlayerSnapshot[],
  prevX: number,
  prevY: number,
  ball: BallSnapshot
): KeeperContactResult {
  if (ball.possessorIdx !== null || state.holderIdx !== null) return { kind: 'none' };
  // Ball already across a goal line is a goal, not a save.
  if (ball.x + PITCH.BALL_R <= 0 || ball.x - PITCH.BALL_R >= PITCH.W) return { kind: 'none' };

  const speed = Math.hypot(ball.vx, ball.vy);
  let best: { keeper: PlayerSnapshot; dist: number } | null = null;
  for (const team of [0, 1] as TeamIdx[]) {
    if (ball.lastTouchTeam === team) continue; // teammate pass / own touch
    if (state.blockedUntilOpponentTouch[team]) continue;
    if (now < state.cooldownUntilByTeam[team]) continue;
    const keeperIdx = selectKeeper(players, team);
    if (keeperIdx === null) continue;
    if (now < (state.cooldownUntilByPlayer[keeperIdx] ?? 0)) continue;
    const keeper = players.find((p) => p.idx === keeperIdx);
    if (!keeper) continue;
    const dist = segmentPointDistance(prevX, prevY, ball.x, ball.y, keeper.x, keeper.y);
    if (dist <= GLOVES.CATCH_RADIUS && (!best || dist < best.dist)) {
      best = { keeper, dist };
    }
  }
  if (!best) return { kind: 'none' };

  const { keeper } = best;
  if (speed > GLOVES.STRONG_SHOT_FRAC * PITCH.MAX_SHOT_SPEED) {
    // Parry: deflect forward and toward the nearer touchline, deterministically.
    const fwd = forwardDir(keeper.team);
    const sideSign =
      ball.y !== keeper.y ? Math.sign(ball.y - keeper.y) : ball.vy !== 0 ? Math.sign(ball.vy) : 1;
    const angle = (38 * Math.PI) / 180;
    const parrySpeed = Math.max(340, Math.min(560, speed * 0.48));
    state.cooldownUntilByPlayer[keeper.idx] = now + GLOVES.PARRY_RECOVERY_MS;
    return {
      kind: 'parry',
      keeperIdx: keeper.idx,
      team: keeper.team,
      vx: fwd * Math.cos(angle) * parrySpeed,
      vy: sideSign * Math.sin(angle) * parrySpeed,
      speed,
    };
  }

  state.holderIdx = keeper.idx;
  state.holderTeam = keeper.team;
  state.caughtAt = now;
  state.deadline = now + GLOVES.HOLD_MS;
  state.catchX = keeper.x;
  state.catchY = keeper.y;
  state.lastTickSecond = Math.ceil(GLOVES.HOLD_MS / 1000);
  return { kind: 'catch', keeperIdx: keeper.idx, team: keeper.team };
}

export type GloveTickResult =
  | { kind: 'none' }
  | { kind: 'tick'; second: number }
  | { kind: 'release'; release: GloveRelease };

/**
 * Advance the hold. The deadline is fixed at catch time and never resets —
 * leaving the area releases the ball (with cooldowns), so exit/re-enter can
 * never buy a fresh 5 seconds. Movement beyond a small shuffle, being
 * frozen, or the deadline expiring also release, always forward/center.
 */
export function tickGloves(
  state: GloveState,
  now: number,
  holder: { x: number; y: number; vx: number; vy: number; frozen?: boolean } | null
): GloveTickResult {
  if (state.holderIdx === null || state.holderTeam === null || state.deadline === null) {
    return { kind: 'none' };
  }
  if (!holder) {
    const release = applyRelease(state, now, 'expiry');
    return release ? { kind: 'release', release } : { kind: 'none' };
  }
  if (holder.frozen) {
    const release = applyRelease(state, now, 'frozen');
    return release ? { kind: 'release', release } : { kind: 'none' };
  }
  if (!isInOwnPenaltyArea(state.holderTeam, holder.x, holder.y)) {
    const release = applyRelease(state, now, 'left-area');
    return release ? { kind: 'release', release } : { kind: 'none' };
  }
  const heldFor = now - (state.caughtAt ?? now);
  const displaced = Math.hypot(holder.x - state.catchX, holder.y - state.catchY);
  const holderSpeed = Math.hypot(holder.vx, holder.vy);
  if (
    heldFor > GLOVES.MOVE_GRACE_MS &&
    (displaced > GLOVES.MOVE_RELEASE_DIST || holderSpeed > GLOVES.MOVE_RELEASE_SPEED)
  ) {
    const release = applyRelease(state, now, 'movement');
    return release ? { kind: 'release', release } : { kind: 'none' };
  }
  if (now >= state.deadline) {
    const release = applyRelease(state, now, 'expiry');
    return release ? { kind: 'release', release } : { kind: 'none' };
  }
  const second = Math.ceil((state.deadline - now) / 1000);
  if (second <= 3 && second >= 1 && second !== state.lastTickSecond) {
    state.lastTickSecond = second;
    return { kind: 'tick', second };
  }
  return { kind: 'none' };
}

// ---------------------------------------------------------------------------
// Pitch geometry: chamfered closed walls, goal mouths, player constraint
// ---------------------------------------------------------------------------

export interface MutableBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const CHAMFER_CORNERS: Array<{ ax: number; ay: number; bx: number; by: number; nx: number; ny: number }> = (() => {
  const c = PITCH.CHAMFER;
  const s = Math.SQRT1_2;
  return [
    { ax: c, ay: 0, bx: 0, by: c, nx: s, ny: s }, // top-left
    { ax: PITCH.W - c, ay: 0, bx: PITCH.W, by: c, nx: -s, ny: s }, // top-right
    { ax: PITCH.W, ay: PITCH.H - c, bx: PITCH.W - c, by: PITCH.H, nx: -s, ny: -s }, // bottom-right
    { ax: 0, ay: PITCH.H - c, bx: c, by: PITCH.H, nx: s, ny: -s }, // bottom-left
  ];
})();

function pushOutOfChamfers(p: { x: number; y: number; vx?: number; vy?: number }, r: number): boolean {
  let hit = false;
  for (const corner of CHAMFER_CORNERS) {
    // Only the corner's own quadrant can interact with its diagonal.
    const nearX = corner.nx > 0 ? p.x < PITCH.CHAMFER + r : p.x > PITCH.W - PITCH.CHAMFER - r;
    const nearY = corner.ny > 0 ? p.y < PITCH.CHAMFER + r : p.y > PITCH.H - PITCH.CHAMFER - r;
    if (!nearX || !nearY) continue;
    const dist = segmentPointDistance(corner.ax, corner.ay, corner.bx, corner.by, p.x, p.y);
    // Signed distance to the diagonal line, positive on the pitch side.
    const signed = (p.x - corner.ax) * corner.nx + (p.y - corner.ay) * corner.ny;
    if (signed < r && dist < PITCH.CHAMFER + r) {
      const push = r - signed;
      p.x += corner.nx * push;
      p.y += corner.ny * push;
      hit = true;
      if (p.vx !== undefined && p.vy !== undefined) {
        const dot = p.vx * corner.nx + p.vy * corner.ny;
        if (dot < 0) {
          p.vx = (p.vx - (1 + PITCH.WALL_RESTITUTION) * dot * corner.nx);
          p.vy = (p.vy - (1 + PITCH.WALL_RESTITUTION) * dot * corner.ny);
        }
      }
    }
  }
  return hit;
}

/** Keep a player inside the closed pitch (never inside the goal net). */
export function constrainPlayerToPitch(p: { x: number; y: number }): void {
  p.x = Math.max(PITCH.PLAYER_R, Math.min(PITCH.W - PITCH.PLAYER_R, p.x));
  p.y = Math.max(PITCH.PLAYER_R, Math.min(PITCH.H - PITCH.PLAYER_R, p.y));
  pushOutOfChamfers(p, PITCH.PLAYER_R);
  p.x = Math.max(PITCH.PLAYER_R, Math.min(PITCH.W - PITCH.PLAYER_R, p.x));
  p.y = Math.max(PITCH.PLAYER_R, Math.min(PITCH.H - PITCH.PLAYER_R, p.y));
}

/**
 * Closed-wall ball collision with restitution ~0.76 and chamfered corners.
 * The only openings are the two goal mouths; inside a mouth the side nets
 * contain the ball until it fully crosses the line (reported as a goal).
 */
export function collideBallWithWalls(
  ball: MutableBall,
  leftGoalHalf: number,
  rightGoalHalf: number
): { bounced: boolean; goal: 'left' | 'right' | null } {
  const r = PITCH.BALL_R;
  const rest = PITCH.WALL_RESTITUTION;
  let bounced = false;

  if (ball.y - r <= 0) {
    ball.y = r;
    if (ball.vy < 0) ball.vy = -ball.vy * rest;
    bounced = true;
  } else if (ball.y + r >= PITCH.H) {
    ball.y = PITCH.H - r;
    if (ball.vy > 0) ball.vy = -ball.vy * rest;
    bounced = true;
  }

  const inLeftMouth = Math.abs(ball.y - PITCH.CY) <= leftGoalHalf - PITCH.POST_R * 0.35;
  const inRightMouth = Math.abs(ball.y - PITCH.CY) <= rightGoalHalf - PITCH.POST_R * 0.35;

  if (ball.x - r <= 0 && !inLeftMouth) {
    ball.x = r;
    if (ball.vx < 0) ball.vx = -ball.vx * rest;
    bounced = true;
  } else if (ball.x < 0) {
    const topNet = PITCH.CY - leftGoalHalf + r * 0.65;
    const botNet = PITCH.CY + leftGoalHalf - r * 0.65;
    if (ball.y < topNet) { ball.y = topNet; ball.vy = Math.abs(ball.vy) * 0.7; }
    if (ball.y > botNet) { ball.y = botNet; ball.vy = -Math.abs(ball.vy) * 0.7; }
    if (ball.x < -PITCH.GOAL_DEPTH + r) {
      ball.x = -PITCH.GOAL_DEPTH + r;
      if (ball.vx < 0) ball.vx = -ball.vx * 0.35;
    }
  }

  if (ball.x + r >= PITCH.W && !inRightMouth) {
    ball.x = PITCH.W - r;
    if (ball.vx > 0) ball.vx = -ball.vx * rest;
    bounced = true;
  } else if (ball.x > PITCH.W) {
    const topNet = PITCH.CY - rightGoalHalf + r * 0.65;
    const botNet = PITCH.CY + rightGoalHalf - r * 0.65;
    if (ball.y < topNet) { ball.y = topNet; ball.vy = Math.abs(ball.vy) * 0.7; }
    if (ball.y > botNet) { ball.y = botNet; ball.vy = -Math.abs(ball.vy) * 0.7; }
    if (ball.x > PITCH.W + PITCH.GOAL_DEPTH - r) {
      ball.x = PITCH.W + PITCH.GOAL_DEPTH - r;
      if (ball.vx > 0) ball.vx = -ball.vx * 0.35;
    }
  }

  if (pushOutOfChamfers(ball, r)) bounced = true;

  let goal: 'left' | 'right' | null = null;
  if (ball.x + r <= 0 && Math.abs(ball.y - PITCH.CY) <= leftGoalHalf - PITCH.POST_R * 0.3) {
    goal = 'left';
  } else if (ball.x - r >= PITCH.W && Math.abs(ball.y - PITCH.CY) <= rightGoalHalf - PITCH.POST_R * 0.3) {
    goal = 'right';
  }
  return { bounced, goal };
}

/**
 * Fair power-up spawn: neutral midfield band only, never in a penalty area
 * (so a crate can never decide a goalmouth scramble), and clear of the ball,
 * every player, and other crates.
 */
export function isCrateSpotSafe(
  x: number,
  y: number,
  ball: { x: number; y: number } | null,
  players: Array<{ x: number; y: number }>,
  crates: Array<{ x: number; y: number }>
): boolean {
  if (x < PITCH.W * 0.3 || x > PITCH.W * 0.7) return false;
  if (y < 52 || y > PITCH.H - 52) return false;
  if (isInOwnPenaltyArea(0, x, y) || isInOwnPenaltyArea(1, x, y)) return false;
  if (ball && Math.hypot(ball.x - x, ball.y - y) < 96) return false;
  if (players.some((p) => Math.hypot(p.x - x, p.y - y) < 92)) return false;
  if (crates.some((c) => Math.hypot(c.x - x, c.y - y) < 110)) return false;
  return true;
}
