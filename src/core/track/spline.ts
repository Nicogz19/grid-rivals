import type { Vec2 } from '../../shared/math';

/**
 * Samples a closed centripetal Catmull-Rom spline through `points`.
 * Centripetal parameterisation avoids cusps and self-intersections on uneven spacing.
 */
export function sampleClosedCatmullRom(points: readonly Vec2[], stepsPerSegment: number): Vec2[] {
  const n = points.length;
  if (n < 3) throw new Error('A closed spline needs at least 3 control points');
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < stepsPerSegment; s++) {
      out.push(centripetal(p0, p1, p2, p3, s / stepsPerSegment));
    }
  }
  return out;
}

function knot(t: number, a: Vec2, b: Vec2): number {
  return t + Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)) + 1e-6;
}

function centripetal(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, u: number): Vec2 {
  const t0 = 0;
  const t1 = knot(t0, p0, p1);
  const t2 = knot(t1, p1, p2);
  const t3 = knot(t2, p2, p3);
  const t = t1 + (t2 - t1) * u;

  const a1 = mix(p0, p1, (t1 - t) / (t1 - t0), (t - t0) / (t1 - t0));
  const a2 = mix(p1, p2, (t2 - t) / (t2 - t1), (t - t1) / (t2 - t1));
  const a3 = mix(p2, p3, (t3 - t) / (t3 - t2), (t - t2) / (t3 - t2));
  const b1 = mix(a1, a2, (t2 - t) / (t2 - t0), (t - t0) / (t2 - t0));
  const b2 = mix(a2, a3, (t3 - t) / (t3 - t1), (t - t1) / (t3 - t1));
  return mix(b1, b2, (t2 - t) / (t2 - t1), (t - t1) / (t2 - t1));
}

function mix(a: Vec2, b: Vec2, wa: number, wb: number): Vec2 {
  return { x: a.x * wa + b.x * wb, y: a.y * wa + b.y * wb };
}

/** Resamples a closed polyline at (almost exactly) uniform arc-length spacing. */
export function resampleClosed(points: readonly Vec2[], spacing: number): Vec2[] {
  const n = points.length;
  const cumulative: number[] = [0];
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    cumulative.push(cumulative[i] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = cumulative[n];
  const count = Math.max(8, Math.round(total / spacing));
  const step = total / count;
  const out: Vec2[] = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const d = k * step;
    while (cumulative[seg + 1] < d) seg++;
    const a = points[seg];
    const b = points[(seg + 1) % n];
    const segLen = cumulative[seg + 1] - cumulative[seg];
    const t = segLen > 0 ? (d - cumulative[seg]) / segLen : 0;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}
