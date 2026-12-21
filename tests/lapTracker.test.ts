import { describe, expect, it } from 'vitest';
import { createLapState, orderedGates, updateLapState, type LapState } from '../src/core/race/lapTracker';
import { legalLapDistance, raceProgress, recoveryLapDistance } from '../src/core/race/progress';
import type { Gate } from '../src/core/track/trackTypes';
import { nearGate, track } from './helpers/fixtures';

const gates = orderedGates(track);
const LAPS = 3;

/** Moves across a gate in the given direction and returns the events. */
function cross(lap: LapState, gate: Gate, direction: 1 | -1, time = 0) {
  const a = nearGate(gate, -4 * direction);
  const b = nearGate(gate, 4 * direction);
  return updateLapState(lap, gates, a.x, a.y, b.x, b.y, time, LAPS);
}

function driveLegalLap(lap: LapState, endTime: number) {
  for (const cp of track.checkpoints) cross(lap, cp, 1, endTime - 1);
  return cross(lap, track.finish, 1, endTime);
}

describe('lap legality', () => {
  it('counts a lap only after checkpoints 1→2→3→4 and then the finish line', () => {
    const lap = createLapState();
    const events = driveLegalLap(lap, 20);
    expect(lap.lapsCompleted).toBe(1);
    expect(lap.lapTimes).toEqual([20]);
    expect(events).toContainEqual({ type: 'lap', lapNumber: 1, lapTime: 20 });
  });

  it('does not create a phantom lap when crossing the start line at the start', () => {
    const lap = createLapState();
    cross(lap, track.finish, 1);
    expect(lap.lapsCompleted).toBe(0);
    expect(lap.nextGate).toBe(0);
  });

  it('ignores the finish line when a checkpoint was skipped', () => {
    const lap = createLapState();
    cross(lap, track.checkpoints[0], 1);
    cross(lap, track.checkpoints[1], 1);
    // checkpoint 3 (index 2) skipped
    cross(lap, track.checkpoints[3], 1);
    cross(lap, track.finish, 1);
    expect(lap.lapsCompleted).toBe(0);
    expect(lap.nextGate).toBe(2);
  });

  it('ignores checkpoints crossed out of order', () => {
    const lap = createLapState();
    cross(lap, track.checkpoints[1], 1);
    cross(lap, track.checkpoints[2], 1);
    expect(lap.nextGate).toBe(0);
  });

  it('never counts laps when driving the circuit in reverse', () => {
    const lap = createLapState();
    for (let k = 0; k < 3; k++) {
      cross(lap, track.finish, -1);
      for (let i = 3; i >= 0; i--) cross(lap, track.checkpoints[i], -1);
    }
    expect(lap.lapsCompleted).toBe(0);
  });

  it('revokes a checkpoint when reversing back across it', () => {
    const lap = createLapState();
    cross(lap, track.checkpoints[0], 1);
    cross(lap, track.checkpoints[1], 1);
    cross(lap, track.checkpoints[1], -1);
    expect(lap.nextGate).toBe(1);
    // Re-crossing it forward restores it; no double counting.
    cross(lap, track.checkpoints[1], 1);
    expect(lap.nextGate).toBe(2);
  });

  it('revokes a completed lap when reversing back over the finish line', () => {
    const lap = createLapState();
    driveLegalLap(lap, 20);
    cross(lap, track.finish, -1, 21);
    expect(lap.lapsCompleted).toBe(0);
    expect(lap.lapTimes).toEqual([]);
    expect(lap.nextGate).toBe(4);
    // Crossing forward again re-awards the same lap without needing checkpoints again.
    cross(lap, track.finish, 1, 22);
    expect(lap.lapsCompleted).toBe(1);
  });

  it('finishes after the configured number of laps and then freezes', () => {
    const lap = createLapState();
    driveLegalLap(lap, 20);
    driveLegalLap(lap, 41);
    const events = driveLegalLap(lap, 60);
    expect(lap.finished).toBe(true);
    expect(lap.finishTime).toBe(60);
    expect(lap.lapTimes).toEqual([20, 21, 19]);
    expect(events.at(-1)).toEqual({ type: 'finished', totalTime: 60 });
    expect(cross(lap, track.finish, -1, 61)).toEqual([]);
    expect(lap.lapsCompleted).toBe(3);
  });
});

describe('legal progress', () => {
  it('is negative on the grid (behind the start line)', () => {
    const lap = createLapState();
    expect(legalLapDistance(track, lap, track.grid[0].distance)).toBeLessThan(0);
  });

  it('cannot run ahead of the next unvisited checkpoint (shortcuts gain nothing)', () => {
    const lap = createLapState();
    const farAhead = track.checkpoints[2].distance + 100;
    expect(legalLapDistance(track, lap, farAhead)).toBeLessThanOrEqual(track.checkpoints[0].distance);
  });

  it('combines completed laps with distance into the lap', () => {
    const lap = createLapState();
    driveLegalLap(lap, 20);
    cross(lap, track.checkpoints[0], 1);
    const d = track.checkpoints[0].distance + 50;
    expect(raceProgress(track, lap, d)).toBeCloseTo(track.length + d, 6);
  });
});

describe('recovery placement', () => {
  it('never places the car ahead of its legal position', () => {
    const lap = createLapState();
    cross(lap, track.checkpoints[0], 1);
    for (const d of [track.checkpoints[0].distance + 10, track.checkpoints[1].distance - 1, track.checkpoints[3].distance]) {
      const legal = legalLapDistance(track, lap, d);
      expect(recoveryLapDistance(track, lap, d)).toBeLessThanOrEqual(legal);
    }
  });

  it('never places the car behind the last checkpoint it passed (cannot undo or skip gates)', () => {
    const lap = createLapState();
    cross(lap, track.checkpoints[0], 1);
    const justPast = track.checkpoints[0].distance + 20;
    const r = recoveryLapDistance(track, lap, justPast);
    expect(r).toBeGreaterThan(track.checkpoints[0].distance);
  });

  it('on the opening grid does not jump the car across the start line', () => {
    const lap = createLapState();
    expect(recoveryLapDistance(track, lap, track.grid[3].distance)).toBeLessThan(0);
  });
});
