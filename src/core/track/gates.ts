import type { Gate } from './trackTypes';

/** +1 = crossed in the driving direction, -1 = crossed backwards, 0 = no crossing. */
export type GateCrossing = 1 | -1 | 0;

/**
 * Detects whether the movement from (x0, y0) to (x1, y1) crosses a gate line.
 * The gate is a segment through (gate.x, gate.y) along its normal, of length
 * 2 * halfLength. A crossing is counted when the signed distance along the
 * gate's tangent changes sign from negative to non-negative (forward) or the
 * reverse (backward), and the crossing point lies within the gate segment.
 * Alternating jitter on the line therefore produces alternating +1/-1 that
 * cancel out rather than double counting.
 */
export function detectGateCrossing(gate: Gate, x0: number, y0: number, x1: number, y1: number): GateCrossing {
  const s0 = (x0 - gate.x) * gate.tx + (y0 - gate.y) * gate.ty;
  const s1 = (x1 - gate.x) * gate.tx + (y1 - gate.y) * gate.ty;
  const forward = s0 < 0 && s1 >= 0;
  const backward = s0 >= 0 && s1 < 0;
  if (!forward && !backward) return 0;

  const t = s0 === s1 ? 0 : s0 / (s0 - s1);
  const cx = x0 + (x1 - x0) * t;
  const cy = y0 + (y1 - y0) * t;
  const along = (cx - gate.x) * gate.nx + (cy - gate.y) * gate.ny;
  if (Math.abs(along) > gate.halfLength) return 0;
  return forward ? 1 : -1;
}
