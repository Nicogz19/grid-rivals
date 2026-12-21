import type { Vec2 } from '../../shared/math';
import type { VehicleState } from './vehicle';

export interface CollisionTuning {
  /** Bounciness of car-to-car contacts (0 = plastic, 1 = elastic). */
  readonly carRestitution: number;
  /** Fraction of relative sliding speed removed on car-to-car contact. */
  readonly carFriction: number;
  /** Bounciness off barriers. */
  readonly wallRestitution: number;
  /** Fraction of the speed along the barrier kept after an impact (scrubbing). */
  readonly wallTangentRetention: number;
  /** Yaw-rate damping applied on any impact. */
  readonly impactYawDamping: number;
}

export const DEFAULT_COLLISION: CollisionTuning = {
  carRestitution: 0.35,
  carFriction: 0.12,
  wallRestitution: 0.25,
  wallTangentRetention: 0.82,
  impactYawDamping: 0.5,
};

/**
 * Resolves overlap between two equal-mass cars modelled as circles. Positions are
 * separated symmetrically and an impulse is applied only when they approach each
 * other. Momentum is conserved and kinetic energy can only decrease (restitution
 * < 1 and friction ≤ 1), so collisions never accelerate the pair.
 *
 * @returns the closing speed of the impact (0 if no impulse was applied).
 */
export function resolveCarPair(a: VehicleState, b: VehicleState, radius: number, tuning: CollisionTuning): number {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let dist = Math.hypot(dx, dy);
  const minDist = radius * 2;
  if (dist >= minDist) return 0;

  const overlap = minDist - dist;
  if (dist < 1e-6) {
    // Perfectly stacked: pick a deterministic separation axis.
    dx = 1;
    dy = 0;
    dist = 1;
  }
  const nx = dx / dist;
  const ny = dy / dist;
  const push = overlap / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;

  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const closing = rvx * nx + rvy * ny;
  if (closing >= 0) return 0;

  const j = (-(1 + tuning.carRestitution) * closing) / 2;
  a.vx -= j * nx;
  a.vy -= j * ny;
  b.vx += j * nx;
  b.vy += j * ny;

  // Tangential friction: shrink the relative sliding velocity symmetrically.
  const tx = -ny;
  const ty = nx;
  const slide = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
  const f = (slide * tuning.carFriction) / 2;
  a.vx += f * tx;
  a.vy += f * ty;
  b.vx -= f * tx;
  b.vy -= f * ty;

  a.yawRate *= tuning.impactYawDamping;
  b.yawRate *= tuning.impactYawDamping;
  return -closing;
}

/**
 * Pushes a car out of a barrier along `inwardNormal` by `penetration` and
 * reflects the outward part of its velocity with restitution, scrubbing the
 * tangential part. Speed never increases.
 *
 * @returns the impact speed into the wall (0 if the car was moving away).
 */
export function resolveWallContact(
  state: VehicleState,
  inwardNormal: Vec2,
  penetration: number,
  tuning: CollisionTuning,
): number {
  if (penetration <= 0) return 0;
  state.x += inwardNormal.x * penetration;
  state.y += inwardNormal.y * penetration;

  const vn = state.vx * inwardNormal.x + state.vy * inwardNormal.y;
  if (vn >= 0) return 0;

  const tvx = state.vx - vn * inwardNormal.x;
  const tvy = state.vy - vn * inwardNormal.y;
  const bounce = -vn * tuning.wallRestitution;
  state.vx = tvx * tuning.wallTangentRetention + inwardNormal.x * bounce;
  state.vy = tvy * tuning.wallTangentRetention + inwardNormal.y * bounce;
  state.yawRate *= tuning.impactYawDamping;
  return -vn;
}
