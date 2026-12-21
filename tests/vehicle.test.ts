import { describe, expect, it } from 'vitest';
import { createVehicleState, speedOf, stepVehicle, type DriveInput, type VehicleState } from '../src/core/physics/vehicle';
import { DEFAULT_VEHICLE, SURFACES } from '../src/core/physics/vehicleConfig';

const DT = 1 / 60;
const asphalt = SURFACES.asphalt;
const input = (p: Partial<DriveInput>): DriveInput => ({ throttle: 0, brake: 0, steer: 0, handbrake: false, ...p });

function run(state: VehicleState, i: DriveInput, seconds: number, surface = asphalt) {
  for (let t = 0; t < Math.round(seconds / DT); t++) stepVehicle(state, i, DEFAULT_VEHICLE, surface, DT);
}

function atSpeed(speed: number): VehicleState {
  const s = createVehicleState(0, 0, 0);
  s.vx = speed;
  s.forwardSpeed = speed;
  return s;
}

describe('vehicle physics', () => {
  it('accelerates progressively toward, but not beyond, top speed', () => {
    const s = createVehicleState(0, 0, 0);
    run(s, input({ throttle: 1 }), 1);
    const after1 = speedOf(s);
    run(s, input({ throttle: 1 }), 1);
    const after2 = speedOf(s);
    expect(after1).toBeGreaterThan(200);
    expect(after2 - after1).toBeLessThan(after1); // acceleration tapers off
    run(s, input({ throttle: 1 }), 20);
    expect(speedOf(s)).toBeLessThanOrEqual(DEFAULT_VEHICLE.topSpeed + 1);
    expect(speedOf(s)).toBeGreaterThan(DEFAULT_VEHICLE.topSpeed * 0.97);
  });

  it('coasts down when the throttle is released and brakes much harder', () => {
    const coast = atSpeed(500);
    const brake = atSpeed(500);
    run(coast, input({}), 1);
    run(brake, input({ brake: 1 }), 0.4);
    expect(speedOf(coast)).toBeLessThan(500);
    expect(speedOf(brake)).toBeLessThan(speedOf(coast));
  });

  it('only reverses after (almost) stopping, and caps reverse speed', () => {
    const s = atSpeed(400);
    run(s, input({ brake: 1 }), 0.2);
    expect(s.forwardSpeed).toBeGreaterThan(0);
    run(s, input({ brake: 1 }), 5);
    expect(s.forwardSpeed).toBeLessThan(0);
    expect(s.forwardSpeed).toBeGreaterThanOrEqual(-DEFAULT_VEHICLE.reverseTopSpeed);
  });

  it('does not rotate when stopped, even with full steering', () => {
    const s = createVehicleState(10, 20, 1);
    run(s, input({ steer: 1 }), 2);
    expect(s.heading).toBeCloseTo(1, 9);
    expect(s.x).toBe(10);
    run(s, input({ steer: -1, handbrake: true }), 2);
    expect(s.heading).toBeCloseTo(1, 9);
  });

  it('turns at speed and steers the opposite way in reverse', () => {
    const fwd = atSpeed(300);
    run(fwd, input({ steer: 1, throttle: 0.5 }), 0.5);
    expect(fwd.heading).toBeGreaterThan(0.3);
    const rev = atSpeed(-120);
    run(rev, input({ steer: 1, brake: 1 }), 0.5);
    expect(rev.heading).toBeLessThan(0);
  });

  it('builds lateral slip in a hard turn, and much more with the handbrake', () => {
    const normal = atSpeed(520);
    const drift = atSpeed(520);
    let maxNormal = 0;
    let maxDrift = 0;
    for (let i = 0; i < 40; i++) {
      stepVehicle(normal, input({ steer: 1, throttle: 1 }), DEFAULT_VEHICLE, asphalt, DT);
      stepVehicle(drift, input({ steer: 1, throttle: 1, handbrake: true }), DEFAULT_VEHICLE, asphalt, DT);
      maxNormal = Math.max(maxNormal, Math.abs(normal.lateralSpeed));
      maxDrift = Math.max(maxDrift, Math.abs(drift.lateralSpeed));
    }
    expect(maxDrift).toBeGreaterThan(maxNormal * 2);
    expect(maxDrift).toBeGreaterThan(DEFAULT_VEHICLE.driftSlipThreshold);
    expect(drift.drifting).toBe(true);
  });

  it('regains grip after the handbrake is released', () => {
    const s = atSpeed(520);
    run(s, input({ steer: 1, throttle: 1, handbrake: true }), 0.6);
    run(s, input({ throttle: 1 }), 1.5);
    expect(Math.abs(s.lateralSpeed)).toBeLessThan(5);
    expect(s.drifting).toBe(false);
  });

  it('is slower and grips less on grass', () => {
    const road = createVehicleState(0, 0, 0);
    const grass = createVehicleState(0, 0, 0);
    run(road, input({ throttle: 1 }), 6);
    run(grass, input({ throttle: 1 }), 6, SURFACES.grass);
    expect(speedOf(grass)).toBeLessThan(speedOf(road) * 0.6);
  });

  it('stays numerically stable with garbage input and state', () => {
    const s = atSpeed(300);
    stepVehicle(s, { throttle: NaN, brake: Infinity, steer: -Infinity, handbrake: false }, DEFAULT_VEHICLE, asphalt, DT);
    for (const v of [s.x, s.y, s.vx, s.vy, s.heading, s.yawRate]) expect(Number.isFinite(v)).toBe(true);
    s.vx = NaN;
    stepVehicle(s, input({ throttle: 1 }), DEFAULT_VEHICLE, asphalt, DT);
    for (const v of [s.x, s.y, s.vx, s.vy, s.heading, s.yawRate]) expect(Number.isFinite(v)).toBe(true);
    s.vx = 1e9;
    stepVehicle(s, input({}), DEFAULT_VEHICLE, asphalt, DT);
    expect(speedOf(s)).toBeLessThanOrEqual(DEFAULT_VEHICLE.topSpeed * 1.5 + 1e-6);
  });

  it('does not creep when at rest with no input', () => {
    const s = createVehicleState(0, 0, 0);
    s.vx = 1;
    run(s, input({}), 1);
    expect(speedOf(s)).toBe(0);
  });
});
