import { describe, expect, it } from 'vitest';
import { detectGateCrossing } from '../src/core/track/gates';
import { projectOnTrack, surfaceAt } from '../src/core/track/projection';
import { buildTrack, pointAtDistance } from '../src/core/track/trackGeometry';
import { COASTAL_SPEEDWAY } from '../src/core/track/coastalSpeedway';
import { nearGate, track } from './helpers/fixtures';

describe('Coastal Speedway geometry', () => {
  it('builds a closed, uniformly sampled centerline', () => {
    expect(track.name).toBe('Coastal Speedway');
    expect(track.length).toBeGreaterThan(5000);
    const s = track.samples;
    for (let i = 0; i < s.length; i++) {
      const a = s[i];
      const b = s[(i + 1) % s.length];
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(track.spacing, 0);
      expect(Math.hypot(a.tx, a.ty)).toBeCloseTo(1, 6);
    }
  });

  it('has four ordered checkpoints, a finish line and four grid slots', () => {
    expect(track.checkpoints).toHaveLength(4);
    for (let i = 1; i < 4; i++) {
      expect(track.checkpoints[i].distance).toBeGreaterThan(track.checkpoints[i - 1].distance);
    }
    expect(track.finish.distance).toBe(0);
    expect(track.grid).toHaveLength(4);
  });

  it('keeps separate parts of the circuit far enough apart that the infield cannot be cut', () => {
    const s = track.samples;
    const n = s.length;
    const skip = Math.ceil((track.barrierOffset * 3.2) / track.spacing);
    let minSep = Infinity;
    for (let i = 0; i < n; i += 2) {
      for (let j = i + skip; j < n; j += 2) {
        if (n - (j - i) < skip) continue;
        minSep = Math.min(minSep, Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y));
      }
    }
    expect(minSep).toBeGreaterThan(2 * track.barrierOffset + 50);
  });

  it('has corners no tighter than the barrier offset and at least one real hairpin', () => {
    const radii = track.samples.map((p) => 1 / Math.max(1e-9, Math.abs(p.curvature)));
    const tightest = Math.min(...radii);
    expect(tightest).toBeGreaterThanOrEqual(track.barrierOffset);
    expect(tightest).toBeLessThan(300);
  });

  it('places grid slots behind the start line, on asphalt, without overlap', () => {
    for (const slot of track.grid) {
      const proj = projectOnTrack(track, slot.x, slot.y);
      expect(surfaceAt(track, proj.lateral)).toBe('asphalt');
      expect(proj.distance).toBeGreaterThan(track.length - 400);
    }
    for (let i = 0; i < track.grid.length; i++) {
      for (let j = i + 1; j < track.grid.length; j++) {
        const a = track.grid[i];
        const b = track.grid[j];
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(50);
      }
    }
  });

  it('projects points back onto the distance and lateral offset they came from', () => {
    for (const d of [0, 777, 2500, 5000, track.length - 3]) {
      const p = pointAtDistance(track, d);
      const lateral = 40;
      const x = p.x - p.ty * lateral;
      const y = p.y + p.tx * lateral;
      const proj = projectOnTrack(track, x, y);
      const err = Math.min(Math.abs(proj.distance - d), track.length - Math.abs(proj.distance - d));
      expect(err).toBeLessThan(2);
      expect(proj.lateral).toBeCloseTo(lateral, 0);
    }
  });

  it('classifies asphalt vs grass by the same lateral geometry', () => {
    expect(surfaceAt(track, 0)).toBe('asphalt');
    expect(surfaceAt(track, track.halfWidth - 1)).toBe('asphalt');
    expect(surfaceAt(track, -(track.halfWidth + 1))).toBe('grass');
  });

  it('rejects invalid definitions', () => {
    expect(() => buildTrack({ ...COASTAL_SPEEDWAY, checkpointFractions: [0.5, 0.3] })).toThrow();
    expect(() => buildTrack({ ...COASTAL_SPEEDWAY, roadWidth: 0 })).toThrow();
  });
});

describe('gate crossing', () => {
  const gate = track.checkpoints[0];

  it('detects forward and backward crossings', () => {
    const a = nearGate(gate, -5);
    const b = nearGate(gate, 5);
    expect(detectGateCrossing(gate, a.x, a.y, b.x, b.y)).toBe(1);
    expect(detectGateCrossing(gate, b.x, b.y, a.x, a.y)).toBe(-1);
  });

  it('ignores movement that does not cross, or passes beyond the gate ends', () => {
    const a = nearGate(gate, -10);
    const b = nearGate(gate, -2);
    expect(detectGateCrossing(gate, a.x, a.y, b.x, b.y)).toBe(0);
    const far = gate.halfLength + 20;
    const c = nearGate(gate, -5, far);
    const d = nearGate(gate, 5, far);
    expect(detectGateCrossing(gate, c.x, c.y, d.x, d.y)).toBe(0);
  });

  it('spans the full drivable width (barrier to barrier)', () => {
    expect(gate.halfLength).toBeGreaterThan(track.barrierOffset);
  });
});
