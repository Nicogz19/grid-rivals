import { approach, clamp, isFiniteNumber, lerp } from '../../shared/math';
import type { SurfaceConfig, VehicleConfig } from './vehicleConfig';

/** Normalised driver input. Produced by the keyboard (player) or the AI controller. */
export interface DriveInput {
  /** 0..1 */
  throttle: number;
  /** 0..1 – brakes while moving forward, reverses when (almost) stopped. */
  brake: number;
  /** -1 (left) .. 1 (right) */
  steer: number;
  handbrake: boolean;
}

export const NEUTRAL_INPUT: Readonly<DriveInput> = Object.freeze({
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
});

/**
 * Mutable physical state of one car. Heading is in radians, 0 = +x, and grows
 * clockwise on a y-down screen. Velocity is stored in world space; the forward /
 * lateral split is derived each step from the heading, so when the body rotates
 * faster than the velocity can follow, lateral slip (drift) appears naturally.
 */
export interface VehicleState {
  x: number;
  y: number;
  heading: number;
  vx: number;
  vy: number;
  yawRate: number;
  /** Velocity along the heading, refreshed every step (units/s). */
  forwardSpeed: number;
  /** Velocity across the heading (positive = sliding to the car's right). */
  lateralSpeed: number;
  drifting: boolean;
}

export function createVehicleState(x: number, y: number, heading: number): VehicleState {
  return {
    x,
    y,
    heading,
    vx: 0,
    vy: 0,
    yawRate: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    drifting: false,
  };
}

export function speedOf(state: VehicleState): number {
  return Math.hypot(state.vx, state.vy);
}

function sanitizeInput(input: DriveInput): DriveInput {
  return {
    throttle: isFiniteNumber(input.throttle) ? clamp(input.throttle, 0, 1) : 0,
    brake: isFiniteNumber(input.brake) ? clamp(input.brake, 0, 1) : 0,
    steer: isFiniteNumber(input.steer) ? clamp(input.steer, -1, 1) : 0,
    handbrake: input.handbrake === true,
  };
}

/** Steering authority 0..1 as a function of forward speed. */
export function steeringAuthority(forwardSpeed: number, config: VehicleConfig): number {
  const speed = Math.abs(forwardSpeed);
  const lowSpeed = clamp(speed / config.fullSteerSpeed, 0, 1);
  const highT = clamp(
    (speed - config.fullSteerSpeed) / Math.max(1, config.topSpeed - config.fullSteerSpeed),
    0,
    1,
  );
  return lowSpeed * lerp(1, config.highSpeedSteerFactor, highT);
}

/**
 * Advances one car by `dt` seconds. Pure arcade model: engine/brake forces and
 * drag act along the heading, tyre grip removes lateral velocity up to a
 * maximum lateral acceleration (beyond that, the car slides), and the yaw rate
 * is driven by steering scaled with forward speed so a stopped car cannot spin.
 */
export function stepVehicle(
  state: VehicleState,
  rawInput: DriveInput,
  config: VehicleConfig,
  surface: SurfaceConfig,
  dt: number,
): void {
  const input = sanitizeInput(rawInput);
  const cos = Math.cos(state.heading);
  const sin = Math.sin(state.heading);

  // Decompose the world velocity into the car's frame.
  let vF = state.vx * cos + state.vy * sin;
  let vL = -state.vx * sin + state.vy * cos;

  // --- Longitudinal --------------------------------------------------------
  const accel = config.engineAccel * surface.accelFactor;
  const top = Math.max(1, config.topSpeed * surface.topSpeedFactor);
  // Quadratic drag chosen so that full throttle settles exactly at `top`.
  const dragCoef = Math.max(1e-6, (accel - config.rollingResistance - surface.extraDrag) / (top * top));

  let drive = 0;
  if (input.throttle > 0) {
    // Throttle while rolling backwards acts as a brake first.
    drive += vF < -1 ? config.brakeDecel * input.throttle : accel * input.throttle;
  }
  if (input.brake > 0) {
    drive -= vF > config.reverseEngageSpeed ? config.brakeDecel * input.brake : config.reverseAccel * input.brake;
  }
  vF += drive * dt;

  const noPedal = input.throttle === 0 && input.brake === 0;
  const resistance =
    config.rollingResistance +
    surface.extraDrag +
    dragCoef * vF * vF +
    (noPedal ? config.coastDecel : 0) +
    (input.handbrake ? config.handbrakeDecel : 0);
  // Resistive forces only ever pull speed toward zero, never past it.
  vF = approach(vF, 0, resistance * dt);
  vF = Math.max(vF, -config.reverseTopSpeed);

  // --- Lateral grip --------------------------------------------------------
  const grip = config.lateralGrip * surface.gripFactor * (input.handbrake ? config.handbrakeGripFactor : 1);
  vL = approach(vL, 0, grip * dt);

  // --- Yaw -------------------------------------------------------------------
  const direction = vF >= 0 ? 1 : -1;
  const boost = input.handbrake ? config.handbrakeYawBoost : 1;
  const targetYaw = input.steer * config.maxYawRate * steeringAuthority(vF, config) * direction * boost;
  state.yawRate += (targetYaw - state.yawRate) * Math.min(1, config.steerResponse * dt);

  // Rebuild the world velocity with the *current* heading, then rotate the body.
  // Next step the heading change shows up as lateral slip.
  let vx = vF * cos - vL * sin;
  let vy = vF * sin + vL * cos;

  // Kill numerical creep when the car is effectively at rest.
  if (noPedal && Math.abs(vF) < 2 && Math.abs(vL) < 2) {
    vx = 0;
    vy = 0;
    vF = 0;
    vL = 0;
  }

  const prevX = state.x;
  const prevY = state.y;
  state.heading += state.yawRate * dt;
  state.vx = vx;
  state.vy = vy;
  state.x += vx * dt;
  state.y += vy * dt;
  state.forwardSpeed = vF;
  state.lateralSpeed = vL;
  state.drifting = Math.abs(vL) > config.driftSlipThreshold;

  sanitizeState(state, config, prevX, prevY);
}

/** Guards against NaN/Infinity and runaway speeds. */
export function sanitizeState(state: VehicleState, config: VehicleConfig, fallbackX: number, fallbackY: number): void {
  if (!isFiniteNumber(state.x) || !isFiniteNumber(state.y)) {
    state.x = isFiniteNumber(fallbackX) ? fallbackX : 0;
    state.y = isFiniteNumber(fallbackY) ? fallbackY : 0;
  }
  if (!isFiniteNumber(state.heading)) state.heading = 0;
  if (!isFiniteNumber(state.vx) || !isFiniteNumber(state.vy) || !isFiniteNumber(state.yawRate)) {
    state.vx = 0;
    state.vy = 0;
    state.yawRate = 0;
    state.forwardSpeed = 0;
    state.lateralSpeed = 0;
  }
  const maxSpeed = config.topSpeed * 1.5;
  const speed = Math.hypot(state.vx, state.vy);
  if (speed > maxSpeed) {
    const k = maxSpeed / speed;
    state.vx *= k;
    state.vy *= k;
  }
  // Keep the heading bounded so long races don't lose float precision.
  if (Math.abs(state.heading) > 1000) state.heading = Math.atan2(Math.sin(state.heading), Math.cos(state.heading));
}

/** Stops the car completely (used on respawn and on the grid). */
export function haltVehicle(state: VehicleState): void {
  state.vx = 0;
  state.vy = 0;
  state.yawRate = 0;
  state.forwardSpeed = 0;
  state.lateralSpeed = 0;
  state.drifting = false;
}
