/**
 * Typed handling configuration. All driving-feel numbers live here so they can
 * be tuned without touching the simulation code. Units are world units (≈ px at
 * zoom 1) and seconds.
 */
export interface VehicleConfig {
  /** Display name of the car model. */
  readonly name: string;
  /** Body length / width, used for rendering and the collision radius. */
  readonly length: number;
  readonly width: number;
  /** Radius of the circle used for car-to-car and wall collisions. */
  readonly collisionRadius: number;

  /** Engine acceleration at full throttle (units/s²). */
  readonly engineAccel: number;
  /** Terminal forward speed on asphalt (units/s); aero drag is derived from it. */
  readonly topSpeed: number;
  /** Constant rolling resistance (units/s²). */
  readonly rollingResistance: number;
  /** Extra deceleration when coasting with no pedal input (engine braking). */
  readonly coastDecel: number;
  /** Deceleration from the brake pedal while moving forward. */
  readonly brakeDecel: number;
  /** Forward speed below which the brake pedal engages reverse gear. */
  readonly reverseEngageSpeed: number;
  readonly reverseAccel: number;
  readonly reverseTopSpeed: number;

  /** Peak yaw rate (rad/s) at full steering lock. */
  readonly maxYawRate: number;
  /** Forward speed at which steering reaches full authority. */
  readonly fullSteerSpeed: number;
  /** Fraction of yaw rate that remains at top speed (stability at speed). */
  readonly highSpeedSteerFactor: number;
  /** How quickly the yaw rate follows the steering target (1/s). */
  readonly steerResponse: number;

  /** Max lateral acceleration the tyres can provide before sliding (units/s²). */
  readonly lateralGrip: number;
  /** Grip multiplier while the handbrake is held. */
  readonly handbrakeGripFactor: number;
  /** Yaw-rate multiplier while the handbrake is held (rear swings out). */
  readonly handbrakeYawBoost: number;
  /** Longitudinal deceleration added by the handbrake. */
  readonly handbrakeDecel: number;

  /** Lateral speed above which the car counts as drifting (for FX/skid marks). */
  readonly driftSlipThreshold: number;
}

/** Surface modifiers; the track geometry decides which surface a car is on. */
export interface SurfaceConfig {
  readonly gripFactor: number;
  readonly topSpeedFactor: number;
  readonly accelFactor: number;
  /** Extra constant drag (units/s²) while on this surface. */
  readonly extraDrag: number;
}

export type SurfaceKind = 'asphalt' | 'grass';

export const SURFACES: Readonly<Record<SurfaceKind, SurfaceConfig>> = {
  asphalt: { gripFactor: 1, topSpeedFactor: 1, accelFactor: 1, extraDrag: 0 },
  grass: { gripFactor: 0.55, topSpeedFactor: 0.45, accelFactor: 0.6, extraDrag: 120 },
};

export const DEFAULT_VEHICLE: VehicleConfig = {
  name: 'GR-1 Sprint',
  length: 46,
  width: 24,
  collisionRadius: 19,

  engineAccel: 520,
  topSpeed: 640,
  rollingResistance: 25,
  coastDecel: 90,
  brakeDecel: 900,
  reverseEngageSpeed: 25,
  reverseAccel: 320,
  reverseTopSpeed: 170,

  maxYawRate: 3.1,
  fullSteerSpeed: 170,
  highSpeedSteerFactor: 0.62,
  steerResponse: 12,

  lateralGrip: 1080,
  handbrakeGripFactor: 0.33,
  handbrakeYawBoost: 1.3,
  handbrakeDecel: 260,

  driftSlipThreshold: 75,
};

/** Converts world speed to the arcade km/h shown on the HUD. */
export const SPEED_TO_KMH = 0.42;
