import { detectGateCrossing } from '../track/gates';
import type { Gate, Track } from '../track/trackTypes';

/**
 * Per-car lap legality state.
 *
 * `nextGate` is the index of the gate the car must cross next: 0..C-1 are the
 * checkpoints, C (= checkpoint count) is the finish line. Only two crossings
 * change state:
 *   - crossing the expected gate forwards advances it;
 *   - crossing the most recently passed gate backwards revokes it (so reversing
 *     back over a gate, including the finish line, undoes the progress).
 * Every other crossing (out-of-order gates, wrong-way driving, the start line on
 * the opening lap) is ignored, which makes skipped checkpoints and shortcuts
 * worthless.
 */
export interface LapState {
  lapsCompleted: number;
  nextGate: number;
  /** Completed lap times in seconds of simulation time. */
  lapTimes: number[];
  finished: boolean;
  finishTime: number | null;
}

export type LapEvent =
  | { type: 'checkpoint'; index: number }
  | { type: 'checkpointRevoked'; index: number }
  | { type: 'lap'; lapNumber: number; lapTime: number }
  | { type: 'lapRevoked'; lapNumber: number }
  | { type: 'finished'; totalTime: number };

export function createLapState(): LapState {
  return { lapsCompleted: 0, nextGate: 0, lapTimes: [], finished: false, finishTime: null };
}

/** Gates in lap order: checkpoints followed by the finish line. */
export function orderedGates(track: Pick<Track, 'checkpoints' | 'finish'>): readonly Gate[] {
  return [...track.checkpoints, track.finish];
}

function sum(values: readonly number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

/**
 * Applies one movement segment (from → to) to the lap state.
 * Must not be called for teleports (respawns), only for continuous motion.
 */
export function updateLapState(
  lap: LapState,
  gates: readonly Gate[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  raceTime: number,
  totalLaps: number,
): LapEvent[] {
  if (lap.finished) return [];
  const checkpointCount = gates.length - 1;
  const events: LapEvent[] = [];

  const expected = gates[lap.nextGate];
  if (detectGateCrossing(expected, x0, y0, x1, y1) === 1) {
    if (lap.nextGate < checkpointCount) {
      events.push({ type: 'checkpoint', index: lap.nextGate });
      lap.nextGate++;
    } else {
      const lapTime = raceTime - sum(lap.lapTimes);
      lap.lapTimes.push(lapTime);
      lap.lapsCompleted++;
      lap.nextGate = 0;
      events.push({ type: 'lap', lapNumber: lap.lapsCompleted, lapTime });
      if (lap.lapsCompleted >= totalLaps) {
        lap.finished = true;
        lap.finishTime = raceTime;
        events.push({ type: 'finished', totalTime: raceTime });
      }
    }
    return events;
  }

  if (lap.nextGate > 0) {
    const previous = gates[lap.nextGate - 1];
    if (detectGateCrossing(previous, x0, y0, x1, y1) === -1) {
      lap.nextGate--;
      events.push({ type: 'checkpointRevoked', index: lap.nextGate });
    }
  } else if (lap.lapsCompleted > 0) {
    // Reversing back over the finish line undoes the lap just completed.
    const finish = gates[checkpointCount];
    if (detectGateCrossing(finish, x0, y0, x1, y1) === -1) {
      events.push({ type: 'lapRevoked', lapNumber: lap.lapsCompleted });
      lap.lapsCompleted--;
      lap.lapTimes.pop();
      lap.nextGate = checkpointCount;
    }
  }
  return events;
}

/** Best (lowest) completed lap time, or null. */
export function bestLapTime(lap: LapState): number | null {
  return lap.lapTimes.length > 0 ? Math.min(...lap.lapTimes) : null;
}
