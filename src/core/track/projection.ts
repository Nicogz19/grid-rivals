import type { SurfaceKind } from '../physics/vehicleConfig';
import type { Track, TrackProjection } from './trackTypes';

/** Samples searched either side of a hint before falling back to a global search. */
const LOCAL_SEARCH_WINDOW = 40;

/**
 * Projects a world point onto the closed centerline. With a `hintSegment` (the
 * car's previous segment) only a local window is searched, which is both faster
 * and immune to jumping to a different part of the circuit. If the local result
 * is implausibly far from the road, a full search is used instead.
 */
export function projectOnTrack(track: Track, x: number, y: number, hintSegment?: number): TrackProjection {
  const n = track.samples.length;
  if (hintSegment !== undefined && hintSegment >= 0 && hintSegment < n) {
    const local = searchRange(track, x, y, hintSegment - LOCAL_SEARCH_WINDOW, hintSegment + LOCAL_SEARCH_WINDOW);
    if (Math.abs(local.lateral) <= track.barrierOffset * 1.5) return local;
  }
  return searchRange(track, x, y, 0, n - 1);
}

function searchRange(track: Track, x: number, y: number, from: number, to: number): TrackProjection {
  const { samples, length } = track;
  const n = samples.length;
  let bestDistSq = Infinity;
  let best: TrackProjection | null = null;

  for (let k = from; k <= to; k++) {
    const i = ((k % n) + n) % n;
    const a = samples[i];
    const b = samples[(i + 1) % n];
    const sx = b.x - a.x;
    const sy = b.y - a.y;
    const segLenSq = sx * sx + sy * sy;
    let t = segLenSq > 0 ? ((x - a.x) * sx + (y - a.y) * sy) / segLenSq : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = a.x + sx * t;
    const cy = a.y + sy * t;
    const dx = x - cx;
    const dy = y - cy;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      const segLen = Math.sqrt(segLenSq) || 1;
      const tx = sx / segLen;
      const ty = sy / segLen;
      // Right-hand normal is (-ty, tx).
      const lateral = dx * -ty + dy * tx;
      const segEnd = i + 1 < n ? b.distance : length;
      let distance = a.distance + (segEnd - a.distance) * t;
      if (distance >= length) distance -= length;
      best = { segmentIndex: i, distance, lateral, closestX: cx, closestY: cy, tx, ty };
    }
  }
  // `from <= to` always holds for callers, so `best` is set.
  return best as TrackProjection;
}

/** Surface under a point at the given lateral offset. Curbs count as asphalt. */
export function surfaceAt(track: Track, lateral: number): SurfaceKind {
  return Math.abs(lateral) <= track.halfWidth ? 'asphalt' : 'grass';
}
