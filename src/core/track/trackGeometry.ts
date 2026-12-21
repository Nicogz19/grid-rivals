import { mod, wrapAngle, type Vec2 } from '../../shared/math';
import { resampleClosed, sampleClosedCatmullRom } from './spline';
import type { Gate, GateKind, GridSlot, Track, TrackDefinition, TrackSample } from './trackTypes';

const SPLINE_STEPS_PER_SEGMENT = 48;
const CURVATURE_SMOOTHING_RADIUS = 3;
/** Gates extend slightly past the barriers so they can never be driven around. */
const GATE_EXTRA_LENGTH = 12;

/** Builds the runtime track (samples, gates, grid) from its authoring definition. */
export function buildTrack(def: TrackDefinition): Track {
  validateDefinition(def);
  const dense = sampleClosedCatmullRom(def.controlPoints, SPLINE_STEPS_PER_SEGMENT);
  const points = resampleClosed(dense, def.sampleSpacing);
  const n = points.length;

  const distances: number[] = [0];
  for (let i = 1; i < n; i++) {
    distances.push(distances[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  const last = points[n - 1];
  const length = distances[n - 1] + Math.hypot(points[0].x - last.x, points[0].y - last.y);
  const spacing = length / n;

  const tangents: Vec2[] = points.map((_, i) => {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len };
  });

  const rawCurvature = tangents.map((t, i) => {
    const next = tangents[(i + 1) % n];
    return wrapAngle(Math.atan2(next.y, next.x) - Math.atan2(t.y, t.x)) / spacing;
  });
  const curvature = rawCurvature.map((_, i) => {
    let sum = 0;
    for (let k = -CURVATURE_SMOOTHING_RADIUS; k <= CURVATURE_SMOOTHING_RADIUS; k++) {
      sum += rawCurvature[mod(i + k, n)];
    }
    return sum / (CURVATURE_SMOOTHING_RADIUS * 2 + 1);
  });

  const samples: TrackSample[] = points.map((p, i) => ({
    x: p.x,
    y: p.y,
    tx: tangents[i].x,
    ty: tangents[i].y,
    nx: -tangents[i].y,
    ny: tangents[i].x,
    distance: distances[i],
    curvature: curvature[i],
  }));

  const halfWidth = def.roadWidth / 2;
  const barrierOffset = halfWidth + def.runoffWidth;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }

  const partial = {
    id: def.id,
    name: def.name,
    roadWidth: def.roadWidth,
    halfWidth,
    runoffWidth: def.runoffWidth,
    barrierOffset,
    length,
    spacing,
    samples,
    bounds: {
      minX: minX - barrierOffset,
      minY: minY - barrierOffset,
      maxX: maxX + barrierOffset,
      maxY: maxY + barrierOffset,
    },
  };

  const makeGate = (index: number, kind: GateKind, distance: number): Gate => {
    const p = pointAtDistance(partial, distance);
    return {
      index,
      kind,
      distance: mod(distance, length),
      x: p.x,
      y: p.y,
      tx: p.tx,
      ty: p.ty,
      nx: -p.ty,
      ny: p.tx,
      halfLength: barrierOffset + GATE_EXTRA_LENGTH,
    };
  };

  const checkpoints = def.checkpointFractions.map((f, i) => makeGate(i, 'checkpoint', f * length));
  const finish = makeGate(checkpoints.length, 'finish', 0);

  const grid: GridSlot[] = [];
  for (let k = 0; k < def.grid.slots; k++) {
    const back = def.grid.firstSlotBack + k * def.grid.slotGap;
    const d = mod(-back, length);
    const p = pointAtDistance(partial, d);
    const side = k % 2 === 0 ? -1 : 1;
    grid.push({
      x: p.x - p.ty * def.grid.lateralOffset * side,
      y: p.y + p.tx * def.grid.lateralOffset * side,
      heading: Math.atan2(p.ty, p.tx),
      distance: d,
    });
  }

  return { ...partial, checkpoints, finish, grid };
}

function validateDefinition(def: TrackDefinition): void {
  if (def.controlPoints.length < 4) throw new Error(`Track ${def.id}: needs at least 4 control points`);
  if (!(def.roadWidth > 0) || !(def.runoffWidth >= 0) || !(def.sampleSpacing > 0)) {
    throw new Error(`Track ${def.id}: invalid widths or spacing`);
  }
  let prev = 0;
  for (const f of def.checkpointFractions) {
    if (!(f > prev && f < 1)) throw new Error(`Track ${def.id}: checkpoint fractions must increase within (0, 1)`);
    prev = f;
  }
}

export interface CenterlinePoint {
  x: number;
  y: number;
  tx: number;
  ty: number;
}

/** Interpolated centerline point and tangent at a (wrapped) lap distance. */
export function pointAtDistance(track: Pick<Track, 'samples' | 'length' | 'spacing'>, distance: number): CenterlinePoint {
  const { samples } = track;
  const n = samples.length;
  const d = mod(distance, track.length);
  let i = Math.min(n - 1, Math.floor(d / track.spacing));
  // Uniform spacing makes the guess exact up to float error; correct by one if needed.
  if (samples[i].distance > d && i > 0) i--;
  const a = samples[i];
  const b = samples[(i + 1) % n];
  const segStart = a.distance;
  const segEnd = i + 1 < n ? b.distance : track.length;
  const t = segEnd > segStart ? Math.min(1, Math.max(0, (d - segStart) / (segEnd - segStart))) : 0;
  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const tl = Math.hypot(tx, ty) || 1;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx: tx / tl, ty: ty / tl };
}

/** Index of the sample at or just before a lap distance. */
export function sampleIndexAt(track: Pick<Track, 'samples' | 'length' | 'spacing'>, distance: number): number {
  const n = track.samples.length;
  return Math.min(n - 1, Math.floor(mod(distance, track.length) / track.spacing));
}

/** Forward distance from `from` to `to` along the lap, in [0, length). */
export function forwardDistance(track: Pick<Track, 'length'>, from: number, to: number): number {
  return mod(to - from, track.length);
}
