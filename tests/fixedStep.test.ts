import { describe, expect, it } from 'vitest';
import { FixedStepClock } from '../src/core/fixedStep';
import { RaceSimulation } from '../src/core/raceSimulation';
import type { DriveInput } from '../src/core/physics/vehicle';
import { createQuickRaceConfig } from '../src/core/quickRace';

/** Scripted player input as a function of the simulation step index. */
function scriptedInput(step: number): DriveInput {
  const t = step / 60;
  return { throttle: 1, brake: t > 6 && t < 6.5 ? 1 : 0, steer: Math.sin(t * 1.3) * 0.6, handbrake: t > 4 && t < 4.4 };
}

/** Runs ~10 s of render frames at `fps` through the fixed-step clock. */
function runAtFps(fps: number) {
  const sim = new RaceSimulation(createQuickRaceConfig());
  const clock = new FixedStepClock(1 / 60, 5);
  sim.startCountdown();
  for (let frame = 0; frame < fps * 10; frame++) {
    const steps = clock.advance(1 / fps);
    for (let i = 0; i < steps; i++) sim.step(scriptedInput(sim.stepCount));
  }
  return sim;
}

describe('FixedStepClock', () => {
  it('converts frame time into whole fixed steps', () => {
    const clock = new FixedStepClock(1 / 60, 5);
    expect(clock.advance(1 / 60)).toBe(1);
    expect(clock.advance(1 / 120)).toBe(0);
    expect(clock.advance(1 / 120)).toBe(1);
    expect(clock.advance(1 / 30)).toBe(2);
  });

  it('clamps huge frame deltas instead of spiralling', () => {
    const clock = new FixedStepClock(1 / 60, 5);
    expect(clock.advance(10)).toBe(5);
    expect(clock.advance(0)).toBeLessThanOrEqual(1);
    expect(clock.alpha).toBeGreaterThanOrEqual(0);
    expect(clock.alpha).toBeLessThanOrEqual(1);
  });

  it('ignores invalid deltas and can be reset', () => {
    const clock = new FixedStepClock(1 / 60, 5);
    expect(clock.advance(NaN)).toBe(0);
    expect(clock.advance(-1)).toBe(0);
    clock.advance(1 / 100);
    clock.reset();
    expect(clock.alpha).toBe(0);
  });
});

describe('deterministic fixed-step simulation', () => {
  it('produces (nearly) identical states at 30, 60 and 120 FPS rendering', () => {
    const runs = [30, 60, 120].map(runAtFps);
    const ref = runs[1];
    for (const sim of runs) {
      expect(Math.abs(sim.stepCount - ref.stepCount)).toBeLessThanOrEqual(1);
    }
    // Compare at the same step count: advance the shorter runs if needed.
    const target = Math.max(...runs.map((r) => r.stepCount));
    for (const sim of runs) while (sim.stepCount < target) sim.step(scriptedInput(sim.stepCount));
    for (const sim of runs) {
      sim.cars.forEach((car, i) => {
        const r = ref.cars[i].state;
        expect(car.state.x).toBeCloseTo(r.x, 6);
        expect(car.state.y).toBeCloseTo(r.y, 6);
        expect(car.state.heading).toBeCloseTo(r.heading, 6);
      });
      expect(sim.raceTime).toBeCloseTo(ref.raceTime, 9);
    }
  });

  it('is exactly reproducible for the same input sequence', () => {
    const a = runAtFps(60);
    const b = runAtFps(60);
    expect(a.cars.map((c) => [c.state.x, c.state.y])).toEqual(b.cars.map((c) => [c.state.x, c.state.y]));
  });
});
