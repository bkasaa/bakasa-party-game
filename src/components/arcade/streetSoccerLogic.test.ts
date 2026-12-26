// Logic tests for the goalkeeper-gloves state machine + pitch geometry.
// Runnable with: bun test src/components/arcade/streetSoccerLogic.test.ts
// (plain node:assert so `tsc --noEmit` stays clean without bun types.)
import assert from 'node:assert/strict';
import {
  GLOVES,
  PITCH,
  chargePower,
  clampForwardAim,
  collideBallWithWalls,
  createGloveState,
  evaluateKeeperContact,
  isCrateSpotSafe,
  manualGloveRelease,
  noteBallTouch,
  selectKeeper,
  tickGloves,
  type PlayerSnapshot,
} from './streetSoccerLogic';

let passed = 0;
function check(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

// Team 0 defends left goal; keeper at (60,300) inside own penalty area.
const keeper: PlayerSnapshot = { idx: 0, team: 0, x: 60, y: PITCH.CY };
const shooter: PlayerSnapshot = { idx: 2, team: 1, x: 500, y: PITCH.CY };

function looseBall(vx: number, lastTouchTeam: 0 | 1 | null, x = 84, y = PITCH.CY) {
  return { x, y, vx, vy: 0, possessorIdx: null, lastTouchTeam };
}

check('strong shot (>75% max) is parried, not caught', () => {
  const state = createGloveState();
  const ball = looseBall(-0.9 * PITCH.MAX_SHOT_SPEED, 1);
  const res = evaluateKeeperContact(state, 1000, [keeper, shooter], 120, PITCH.CY, ball);
  assert.equal(res.kind, 'parry');
  assert.equal(state.holderIdx, null);
  if (res.kind === 'parry') {
    assert.ok(res.vx > 0, 'parry must deflect away from own (left) goal');
    assert.ok(Math.hypot(res.vx, res.vy) < Math.abs(ball.vx), 'parry kills pace');
  }
});

check('swept contact: fast ball cannot tunnel through gloves', () => {
  const state = createGloveState();
  // Ball jumped from x=140 to x=10 in one step, passing straight over keeper.
  const ball = looseBall(-600, 1, 10);
  const res = evaluateKeeperContact(state, 1000, [keeper, shooter], 140, PITCH.CY, ball);
  assert.equal(res.kind, 'catch');
  assert.equal(state.holderIdx, 0);
  assert.equal(state.deadline, 1000 + GLOVES.HOLD_MS);
});

check('teammate pass is never caught by gloves', () => {
  const state = createGloveState();
  const ball = looseBall(-300, 0); // last touch: keeper's own team
  const res = evaluateKeeperContact(state, 1000, [keeper, shooter], 120, PITCH.CY, ball);
  assert.equal(res.kind, 'none');
  assert.equal(state.holderIdx, null);
});

check('loose ball (no last touch) can be caught', () => {
  const state = createGloveState();
  const res = evaluateKeeperContact(state, 0, [keeper, shooter], 120, PITCH.CY, looseBall(-200, null));
  assert.equal(res.kind, 'catch');
});

check('two teammates in area: only closest to goal gets gloves', () => {
  const near: PlayerSnapshot = { idx: 0, team: 0, x: 55, y: PITCH.CY };
  const far: PlayerSnapshot = { idx: 1, team: 0, x: 150, y: PITCH.CY };
  assert.equal(selectKeeper([far, near], 0), 0);
  assert.equal(selectKeeper([near, far], 0), 0);
  // Nobody in the area -> no keeper.
  assert.equal(selectKeeper([{ idx: 0, team: 0, x: 400, y: PITCH.CY }], 0), null);
  // The far teammate cannot catch even if the ball reaches them first.
  const state = createGloveState();
  const ball = looseBall(-300, 1, 150);
  const res = evaluateKeeperContact(state, 0, [near, far, shooter], 185, PITCH.CY, ball);
  assert.equal(res.kind, 'none');
});

check('countdown ticks at 3/2/1 then expiry releases forward/center', () => {
  const state = createGloveState();
  evaluateKeeperContact(state, 0, [keeper, shooter], 120, PITCH.CY, looseBall(-300, 1));
  const still = { x: keeper.x, y: keeper.y, vx: 0, vy: 0 };
  assert.deepEqual(tickGloves(state, 2100, still), { kind: 'tick', second: 3 });
  assert.deepEqual(tickGloves(state, 2200, still), { kind: 'none' }); // no repeat
  assert.deepEqual(tickGloves(state, 3100, still), { kind: 'tick', second: 2 });
  assert.deepEqual(tickGloves(state, 4100, still), { kind: 'tick', second: 1 });
  const res = tickGloves(state, 5000, still);
  assert.equal(res.kind, 'release');
  if (res.kind === 'release') {
    assert.equal(res.release.reason, 'expiry');
    assert.ok(res.release.vx > 0, 'expiry throw goes forward (away from own goal)');
    assert.ok(res.release.powerFrac >= 0.45 && res.release.powerFrac <= 0.65);
    const speed = Math.hypot(res.release.vx, res.release.vy);
    assert.ok(Math.abs(speed - res.release.powerFrac * PITCH.MAX_SHOT_SPEED) < 1e-6);
  }
  assert.equal(state.holderIdx, null);
});

check('exit/re-enter never grants a fresh 5s (leaving releases + cooldowns)', () => {
  const state = createGloveState();
  evaluateKeeperContact(state, 0, [keeper, shooter], 120, PITCH.CY, looseBall(-300, 1));
  // Holder steps out of the penalty area at t=1000: immediate release.
  const out = tickGloves(state, 1000, { x: PITCH.PEN_DEPTH + 30, y: PITCH.CY, vx: 0, vy: 0 });
  assert.equal(out.kind, 'release');
  if (out.kind === 'release') assert.equal(out.release.reason, 'left-area');
  // Back inside at t=1500, opponent shoots again: still no catch (cooldowns
  // + blocked until opponent touch is cleared only by an opponent touch —
  // here the shot itself is the opponent touch, but cooldowns still apply).
  noteBallTouch(state, 1);
  const again = evaluateKeeperContact(state, 1500, [keeper, shooter], 120, PITCH.CY, looseBall(-300, 1));
  assert.equal(again.kind, 'none');
  assert.equal(state.deadline, null);
  // After player+team cooldowns expire a new catch is possible again.
  const later = evaluateKeeperContact(state, 4501, [keeper, shooter], 120, PITCH.CY, looseBall(-300, 1));
  assert.equal(later.kind, 'catch');
  assert.equal(state.deadline, 4501 + GLOVES.HOLD_MS);
});

check('no re-catch until opponent touch, even after cooldowns', () => {
  const state = createGloveState();
  evaluateKeeperContact(state, 0, [keeper, shooter], 120, PITCH.CY, looseBall(-300, 1));
  manualGloveRelease(state, 500, 1, 0, 0.5);
  // A loose ball (lastTouch cleared by caller after a deflection, say) at
  // t=10000: cooldowns long gone, but gloves stay disarmed.
  const res = evaluateKeeperContact(state, 10000, [keeper, shooter], 120, PITCH.CY, looseBall(-300, null));
  assert.equal(res.kind, 'none');
  noteBallTouch(state, 1); // opponent touches -> re-armed
  const res2 = evaluateKeeperContact(state, 10100, [keeper, shooter], 120, PITCH.CY, looseBall(-300, 1));
  assert.equal(res2.kind, 'catch');
});

check('manual release: aimed, 50-85% power, never backwards into own goal', () => {
  const state = createGloveState();
  evaluateKeeperContact(state, 0, [keeper, shooter], 120, PITCH.CY, looseBall(-300, 1));
  // Aim straight back at own goal with full pull: clamped to forward edge.
  const rel = manualGloveRelease(state, 800, -1, 0.2, 1);
  assert.ok(rel);
  assert.equal(rel.reason, 'manual');
  assert.ok(rel.vx > 0, 'clamped forward, no own goal');
  assert.equal(rel.powerFrac, GLOVES.MANUAL_POWER_MAX);
  // Minimum pull still throws at 50%.
  const state2 = createGloveState();
  evaluateKeeperContact(state2, 0, [keeper, shooter], 120, PITCH.CY, looseBall(-300, 1));
  const rel2 = manualGloveRelease(state2, 800, 1, 0, 0);
  assert.ok(rel2);
  assert.equal(rel2.powerFrac, GLOVES.MANUAL_POWER_MIN);
  assert.ok(rel2.vx > 0 && Math.abs(rel2.vy) < 1e-9);
});

check('movement releases; small shuffle does not', () => {
  const state = createGloveState();
  evaluateKeeperContact(state, 0, [keeper, shooter], 120, PITCH.CY, looseBall(-300, 1));
  const shuffle = tickGloves(state, 1000, { x: keeper.x + 12, y: keeper.y + 8, vx: 20, vy: 0 });
  assert.equal(shuffle.kind, 'none');
  const run = tickGloves(state, 1500, { x: keeper.x + 60, y: keeper.y, vx: 200, vy: 0 });
  assert.equal(run.kind, 'release');
  if (run.kind === 'release') {
    assert.equal(run.release.reason, 'movement');
    assert.ok(run.release.vx > 0);
  }
});

check('clampForwardAim keeps forward aims untouched, mirrors per team', () => {
  assert.deepEqual(clampForwardAim(0, 1, 0), { dx: 1, dy: 0 });
  assert.deepEqual(clampForwardAim(1, -1, 0), { dx: -1, dy: 0 });
  const clamped = clampForwardAim(1, 1, -0.1); // right-team keeper aiming at own goal
  assert.ok(clamped.dx < 0, 'right keeper release must head left (forward)');
});

check('charge power caps at ~1s and quick flicks stay weaker', () => {
  assert.ok(Math.abs(chargePower(1, 0) - 0.55) < 1e-9);
  assert.ok(Math.abs(chargePower(1, 1000) - 1) < 1e-9);
  assert.ok(Math.abs(chargePower(1, 5000) - 1) < 1e-9);
  assert.ok(chargePower(0.5, 1000) === 0.5);
});

check('chamfered corner deflects ball back into pitch with restitution', () => {
  const ball = { x: 16, y: 16, vx: -300, vy: -300 };
  const res = collideBallWithWalls(ball, PITCH.GOAL_HALF, PITCH.GOAL_HALF);
  assert.equal(res.goal, null);
  assert.ok(ball.vx > 0 && ball.vy > 0, 'corner sends ball back infield');
  assert.ok(Math.hypot(ball.vx, ball.vy) < Math.hypot(300, 300), 'restitution < 1');
  assert.ok(ball.x >= PITCH.BALL_R - 1e-9 && ball.y >= PITCH.BALL_R - 1e-9);
});

check('goal only when ball fully crosses inside the mouth', () => {
  const inNet = { x: -PITCH.BALL_R - 1, y: PITCH.CY, vx: -400, vy: 0 };
  assert.equal(collideBallWithWalls(inNet, PITCH.GOAL_HALF, PITCH.GOAL_HALF).goal, 'left');
  const besideGoal = { x: 4, y: PITCH.CY - PITCH.GOAL_HALF - 40, vx: -400, vy: 0 };
  const res = collideBallWithWalls(besideGoal, PITCH.GOAL_HALF, PITCH.GOAL_HALF);
  assert.equal(res.goal, null);
  assert.ok(besideGoal.vx > 0, 'wall beside goal bounces ball back');
});

check('crate spots: neutral band only, clear of ball/players', () => {
  const players = [{ x: 300, y: 300 }];
  assert.equal(isCrateSpotSafe(PITCH.CX, 150, { x: PITCH.CX, y: PITCH.CY }, players, []), true);
  assert.equal(isCrateSpotSafe(80, PITCH.CY, null, [], []), false); // penalty area
  assert.equal(isCrateSpotSafe(PITCH.CX, PITCH.CY, { x: PITCH.CX, y: PITCH.CY }, [], []), false);
  assert.equal(isCrateSpotSafe(PITCH.CX, 150, null, [{ x: PITCH.CX, y: 150 }], []), false);
});

check('frozen player in area gets no gloves', () => {
  const frozenKeeper: PlayerSnapshot = { ...keeper, frozen: true };
  assert.equal(selectKeeper([frozenKeeper], 0), null);
  const state = createGloveState();
  const res = evaluateKeeperContact(state, 0, [frozenKeeper, shooter], 120, PITCH.CY, looseBall(-300, 1));
  assert.equal(res.kind, 'none');
});

console.log(`\n${passed} streetSoccerLogic checks passed`);
