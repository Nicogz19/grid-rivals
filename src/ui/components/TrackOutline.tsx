import { useMemo } from 'react';
import type { Track } from '../../core/track/trackTypes';
import { cssColor } from '../format';

export interface OutlineCar {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly color: number;
  readonly isPlayer: boolean;
}

interface Props {
  track: Track;
  cars?: readonly OutlineCar[];
  className?: string;
  label: string;
}

/** SVG outline of the circuit, used for the setup preview and the HUD minimap. */
export function TrackOutline({ track, cars = [], className, label }: Props) {
  const { path, viewBox, finish } = useMemo(() => {
    const pts = track.samples.filter((_, i) => i % 4 === 0);
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(0)} ${p.y.toFixed(0)}`).join(' ') + ' Z';
    const pad = 60;
    const b = track.bounds;
    const f = track.finish;
    const hw = track.halfWidth + 30;
    return {
      path: d,
      viewBox: `${b.minX - pad} ${b.minY - pad} ${b.maxX - b.minX + pad * 2} ${b.maxY - b.minY + pad * 2}`,
      finish: { x1: f.x - f.nx * hw, y1: f.y - f.ny * hw, x2: f.x + f.nx * hw, y2: f.y + f.ny * hw },
    };
  }, [track]);

  return (
    <svg className={className} viewBox={viewBox} role="img" aria-label={label}>
      <path d={path} className="outline-road-bg" />
      <path d={path} className="outline-road" />
      <line {...finish} className="outline-finish" />
      {cars
        .filter((c) => !c.isPlayer)
        .map((c) => (
          <circle key={c.id} cx={c.x} cy={c.y} r={70} fill={cssColor(c.color)} className="outline-car" />
        ))}
      {cars
        .filter((c) => c.isPlayer)
        .map((c) => (
          <circle key={c.id} cx={c.x} cy={c.y} r={95} fill={cssColor(c.color)} className="outline-car outline-player" />
        ))}
    </svg>
  );
}
