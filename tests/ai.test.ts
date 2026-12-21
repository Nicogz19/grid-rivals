import { describe, expect, it } from 'vitest';
import { AiDriver, targetSpeedAt } from '../src/core/ai/aiController';
import { AI_PROFILES } from '../src/core/ai/aiProfiles';
import { createVehicleState } from '../src/core/physics/vehicle';
import { DEFAULT_VEHICLE } from '../src/core/physics/vehicleConfig';
import { RaceSimulation } from '../src/core/raceSimulation';
import { projectOnTrack } from '../src/core/track/projection';
import { allAiConfig, startRace, track } from './helpers/fixtures';

/** Distance of the tightest point of the circuit (the hairpin apex). */
function tightestCornerDistance(): number {
  let best = track.samples[0];
  for (const s of track.samples) if (Math.abs(s.curvature) > Math.abs(best.curvature)) best = s;
  return best.distance;
}

describe('AI target speed', () => {
  const apex = tightestCornerDistance();
  const profile = AI_PROFILES.balanced;

  it('is lower approaching a sharp corner than on the open straight', () => {
    const straight = targetSpeedAt(track, 300, 550, profile, DEFAULT_VEHICLE);
    const beforeCorner = targetSpeedAt(track, apex - 50, 550, profile, DEFAULT_VEHICLE);
    const atApex = targetSpeedAt(track, apex, 550, profile, DEFAULT_VEHICLE);
    expect(beforeCorner).toBeLessThan(straight * 0.85);
    expect(atApex).toBeLessThan(straight * 0.7);
  });

  it('decreases monotonically while approaching the apex', () => {
    const speeds = [600, 400, 250, 100, 0].map((back) => targetSpeedAt(track, apex - back, 550, profile, DEFAULT_VEHICLE));
    for (let i = 1; i < speeds.length; i++) expect(speeds[i]).toBeLessThanOrEqual(speeds[i - 1] + 1e-9);
  });

  it('cautious drivers corner slower than fast drivers', () => {
    const cautious = targetSpeedAt(track, apex, 400, AI_PROFILES.cautious, DEFAULT_VEHICLE);
    const fast = targetSpeedAt(track, apex, 400, AI_PROFILES.fast, DEFAULT_VEHICLE);
    expect(cautious).toBeLessThan(fast);
  });
});

describe('AI driver', () => {
  it('brakes when arriving too fast at the hairpin', () => {
    const apex = tightestCornerDistance();
    const s = track.samples.find((p) => p.distance >= apex - 120)!;
    const car = createVehicleState(s.x, s.y, Math.atan2(s.ty, s.tx));
    car.vx = s.tx * 600;
    car.vy = s.ty * 600;
    car.forwardSpeed = 600;
    const driver = new AiDriver(AI_PROFILES.fast, DEFAULT_VEHICLE);
    const input = driver.computeInput(car, projectOnTrack(track, car.x, car.y), track, [], 1 / 60);
    expect(input.brake).toBeGreaterThan(0);
    expect(input.throttle).toBe(0);
  });

  it('actually slows down through the hairpin and steers without oscillating off track', () => {
    const sim = new RaceSimulation(allAiConfig());
    startRace(sim);
    const car = sim.cars[0];
    const apex = tightestCornerDistance();
    let maxSpeed = 0;
    let apexSpeed = Infinity;
    let maxLateral = 0;
    let steerFlips = 0;
    let lastSign = 0;
    for (let i = 0; i < 60 * 25; i++) {
      sim.step();
      const speed = Math.hypot(car.state.vx, car.state.vy);
      maxSpeed = Math.max(maxSpeed, speed);
      if (Math.abs(car.projection.distance - apex) < 30) apexSpeed = Math.min(apexSpeed, speed);
      maxLateral = Math.max(maxLateral, Math.abs(car.projection.lateral));
      const sign = Math.sign(Math.round(car.lastInput.steer * 4));
      if (sign !== 0 && lastSign !== 0 && sign !== lastSign) steerFlips++;
      if (sign !== 0) lastSign = sign;
    }
    expect(apexSpeed).toBeLessThan(maxSpeed * 0.85);
    expect(maxLateral).toBeLessThan(track.halfWidth);
    // A smooth driver changes steering direction a handful of times per lap, not every frame.
    expect(steerFlips).toBeLessThan(120);
  });
});
