import { describe, expect, it } from 'vitest';
import { FixedStepClock } from '../src/core/fixedStep';
import { createQuickRaceConfig, PLAYER_ID } from '../src/core/quickRace';
import { RaceSimulation } from '../src/core/raceSimulation';
import { canTransition } from '../src/core/race/racePhase';
import { allAiConfig, FULL_THROTTLE, startRace } from './helpers/fixtures';

describe('race phases', () => {
  it('follows the explicit state machine', () => {
    expect(canTransition('menu', 'preRace')).toBe(true);
    expect(canTransition('menu', 'racing')).toBe(false);
    expect(canTransition('finished', 'racing')).toBe(false);
    expect(canTransition('paused', 'racing')).toBe(true);
  });

  it('keeps every car still on the grid until GO, then starts the clock', () => {
    const sim = new RaceSimulation(createQuickRaceConfig());
    expect(sim.phase).toBe('preRace');
    const start = sim.cars.map((c) => [c.state.x, c.state.y]);
    sim.step(FULL_THROTTLE); // preRace: ignored
    sim.startCountdown();
    const values: number[] = [];
    while (sim.phase === 'countdown') {
      sim.step(FULL_THROTTLE);
      for (const e of sim.drainEvents()) if (e.type === 'countdown') values.push(e.value);
    }
    expect(values).toEqual([3, 2, 1]);
    expect(sim.cars.map((c) => [c.state.x, c.state.y])).toEqual(start);
    expect(sim.raceTime).toBe(0);
    expect(sim.phase).toBe('racing');
    sim.step(FULL_THROTTLE);
    expect(sim.raceTime).toBeCloseTo(1 / 60, 12);
  });
});

describe('pause and resume', () => {
  it('freezes race time and every car while paused', () => {
    const sim = new RaceSimulation(createQuickRaceConfig());
    startRace(sim);
    for (let i = 0; i < 120; i++) sim.step(FULL_THROTTLE);
    expect(sim.pause()).toBe(true);
    const time = sim.raceTime;
    const poses = sim.cars.map((c) => [c.state.x, c.state.y, c.state.heading, c.state.vx]);
    for (let i = 0; i < 600; i++) sim.step(FULL_THROTTLE);
    expect(sim.raceTime).toBe(time);
    expect(sim.cars.map((c) => [c.state.x, c.state.y, c.state.heading, c.state.vx])).toEqual(poses);
  });

  it('resumes without a time jump when the clock is reset on resume', () => {
    const sim = new RaceSimulation(createQuickRaceConfig());
    const clock = new FixedStepClock(1 / 60, 5);
    startRace(sim);
    sim.pause();
    // A long real-time pause (e.g. 30 s) must not turn into catch-up steps.
    clock.advance(30);
    clock.reset();
    sim.resume();
    const before = sim.raceTime;
    const steps = clock.advance(1 / 60);
    for (let i = 0; i < steps; i++) sim.step(FULL_THROTTLE);
    expect(sim.raceTime - before).toBeCloseTo(1 / 60, 9);
  });

  it('pausing during the countdown resumes the countdown', () => {
    const sim = new RaceSimulation(createQuickRaceConfig());
    sim.startCountdown();
    sim.step();
    sim.pause();
    expect(sim.getHudSnapshot().countdown).toBe(3);
    sim.resume();
    expect(sim.phase).toBe('countdown');
  });

  it('cannot pause in preRace or after finishing', () => {
    const sim = new RaceSimulation(createQuickRaceConfig());
    expect(sim.pause()).toBe(false);
    expect(sim.resume()).toBe(false);
  });
});

describe('full race', () => {
  it('four AI cars complete three legal laps with consistent, frozen results', () => {
    const sim = new RaceSimulation(allAiConfig());
    startRace(sim);
    const finishOrder: string[] = [];
    let steps = 0;
    while (!sim.cars.every((c) => c.lap.finished) && steps++ < 60 * 240) {
      sim.step();
      for (const e of sim.drainEvents()) if (e.type === 'finish') finishOrder.push(e.carId);
      for (const c of sim.cars) {
        expect(Number.isFinite(c.state.x) && Number.isFinite(c.state.y)).toBe(true);
      }
    }
    expect(sim.cars.every((c) => c.lap.finished)).toBe(true);
    expect(sim.phase).toBe('finished');
    const standings = sim.getStandings();
    expect(standings.map((s) => s.id)).toEqual(finishOrder);
    for (const row of standings) {
      expect(row.lapTimes).toHaveLength(3);
      expect(row.finishTime).toBeCloseTo(row.lapTimes.reduce((a, b) => a + b, 0), 6);
      // Sanity: a lap of ~10 km at arcade speeds takes 15–30 s.
      for (const t of row.lapTimes) expect(t).toBeGreaterThan(12);
    }
    // Finish times increase with finishing position.
    for (let i = 1; i < standings.length; i++) {
      expect(standings[i].finishTime!).toBeGreaterThanOrEqual(standings[i - 1].finishTime!);
    }
  });

  it('enters the finished phase when the player finishes and freezes the player clock', () => {
    const sim = new RaceSimulation(createQuickRaceConfig());
    const player = sim.player!;
    startRace(sim);
    // Fast-forward: give the player two legal laps and park it just behind the line.
    player.lap.lapsCompleted = 2;
    player.lap.lapTimes = [20, 20];
    player.lap.nextGate = 4;
    const finish = sim.config.track.finish;
    player.state.x = finish.x - finish.tx * 30;
    player.state.y = finish.y - finish.ty * 30;
    player.state.heading = Math.atan2(finish.ty, finish.tx);
    // Keep the car on the racing line's projection hint.
    player.projection = { ...player.projection, segmentIndex: sim.config.track.samples.length - 3 };
    let steps = 0;
    while (sim.phase === 'racing' && steps++ < 600) sim.step(FULL_THROTTLE);
    expect(sim.phase).toBe('finished');
    const hud = sim.getHudSnapshot();
    expect(hud.playerFinished).toBe(true);
    const frozen = hud.raceTime;
    for (let i = 0; i < 120; i++) sim.step();
    expect(sim.getHudSnapshot().raceTime).toBe(frozen);
    expect(sim.pause()).toBe(false);
  });
});

describe('recovery', () => {
  it('respawns on the track, stopped, without skipping checkpoints or gaining progress', () => {
    const sim = new RaceSimulation(createQuickRaceConfig());
    startRace(sim);
    for (let i = 0; i < 240; i++) sim.step(FULL_THROTTLE);
    const player = sim.player!;
    const nextGate = player.lap.nextGate;
    const progress = player.progress;
    expect(sim.requestRecovery(PLAYER_ID)).toBe(true);
    expect(player.lap.nextGate).toBe(nextGate);
    expect(player.progress).toBeLessThanOrEqual(progress);
    expect(Math.abs(player.projection.lateral)).toBeLessThan(1);
    expect(player.state.vx).toBe(0);
    // Penalty: the car is held for a moment and cannot request again.
    expect(sim.requestRecovery(PLAYER_ID)).toBe(false);
    const x = player.state.x;
    sim.step(FULL_THROTTLE);
    expect(player.state.x).toBe(x);
  });

  it('cannot be used to teleport past an unvisited checkpoint', () => {
    const sim = new RaceSimulation(createQuickRaceConfig());
    startRace(sim);
    const player = sim.player!;
    const cp2 = sim.config.track.checkpoints[1];
    // Simulate a car that somehow ended up beyond checkpoint 2 without visiting 1 or 2.
    player.state.x = cp2.x + cp2.tx * 200;
    player.state.y = cp2.y + cp2.ty * 200;
    player.projection = { ...player.projection, segmentIndex: 0 };
    sim.step();
    expect(player.lap.nextGate).toBe(0);
    expect(player.progress).toBeLessThanOrEqual(sim.config.track.checkpoints[0].distance);
    sim.step();
    while (player.recoveryTimer > 0) sim.step();
    sim.requestRecovery(PLAYER_ID);
    expect(player.progress).toBeLessThanOrEqual(sim.config.track.checkpoints[0].distance);
    expect(player.projection.distance).toBeLessThanOrEqual(sim.config.track.checkpoints[0].distance + 1);
  });

  it('automatically recovers a CPU car that is stuck', () => {
    const sim = new RaceSimulation(allAiConfig());
    startRace(sim);
    for (let i = 0; i < 300; i++) sim.step();
    const car = sim.cars[0];
    // Pin it into the barrier, facing outwards.
    const track = sim.config.track;
    const proj = car.projection;
    const nx = -proj.ty;
    const ny = proj.tx;
    let recovered = false;
    for (let i = 0; i < 60 * 8 && !recovered; i++) {
      car.state.x = proj.closestX + nx * (track.barrierOffset - 5);
      car.state.y = proj.closestY + ny * (track.barrierOffset - 5);
      car.state.heading = Math.atan2(ny, nx);
      car.state.vx = 0;
      car.state.vy = 0;
      sim.step();
      recovered = sim.drainEvents().some((e) => e.type === 'recovered' && e.carId === car.id);
    }
    expect(recovered).toBe(true);
    expect(Math.abs(car.projection.lateral)).toBeLessThan(1);
  });
});
