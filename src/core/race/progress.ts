import { clamp, mod } from '../../shared/math';
import type { Track } from '../track/trackTypes';
import type { LapState } from './lapTracker';

export interface LegalSegment {
  /** Lap distance of the last gate passed (0 = start/finish line). */
  start: number;
  /** Lap distance of the next gate to cross (track length = finish line). */
  end: number;
}

/** The stretch of track between the last legally passed gate and the next one. */
export function legalSegment(track: Pick<Track, 'checkpoints' | 'length'>, lap: LapState): LegalSegment {
  const cps = track.checkpoints;
  const start = lap.nextGate === 0 ? 0 : cps[lap.nextGate - 1].distance;
  const end = lap.nextGate < cps.length ? cps[lap.nextGate].distance : track.length;
  return { start, end };
}

/**
 * Lap-relative distance of a car, measured from the start line but confined to
 * its legal segment: a car can never appear further ahead than the next gate it
 * still has to cross. Positions just behind the segment start (e.g. the grid,
 * which sits behind the start line) come out negative.
 */
export function legalLapDistance(
  track: Pick<Track, 'checkpoints' | 'length'>,
  lap: LapState,
  trackDistance: number,
): number {
  const { start, end } = legalSegment(track, lap);
  const segLen = end - start;
  let d = mod(trackDistance - start, track.length);
  // Closer to being behind the segment than past its end → treat as behind.
  if (d > segLen + (track.length - segLen) / 2) d -= track.length;
  return start + clamp(d, -Infinity, segLen);
}

/**
 * Total race progress used for standings: completed legal laps plus legal
 * distance into the current lap. Finished cars are ranked by finish order
 * instead, see `computeStandings`.
 */
export function raceProgress(track: Pick<Track, 'checkpoints' | 'length'>, lap: LapState, trackDistance: number): number {
  return lap.lapsCompleted * track.length + legalLapDistance(track, lap, trackDistance);
}

/** How far behind its legal position a recovered car is placed. */
export const RECOVERY_BACKOFF = 60;

/**
 * Lap distance at which a recovered car is placed. Never ahead of the car's
 * legal position, and never behind the last gate it passed (so recovery can
 * neither skip nor undo checkpoints).
 */
export function recoveryLapDistance(
  track: Pick<Track, 'checkpoints' | 'length'>,
  lap: LapState,
  trackDistance: number,
): number {
  const legal = legalLapDistance(track, lap, trackDistance);
  const { start } = legalSegment(track, lap);
  const floor = start + 5;
  if (legal <= floor) return legal;
  return Math.max(floor, legal - RECOVERY_BACKOFF);
}
