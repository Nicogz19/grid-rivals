import { useId } from 'react';
import { carShapes } from '../../shared/carShape';
import { cssColor } from '../format';

interface Props {
  length: number;
  width: number;
  color: number;
  label: string;
}

/** SVG of the same top-down car drawn in the race, on a small asphalt pad. */
export function CarPreview({ length, width, color, label }: Props) {
  const blurId = 'car-shadow-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const shapes = carShapes(length, width, color, true);
  // Horizontal framing with room for the shadow and nose cone.
  const viewBox = `${-length * 0.95} ${-width * 0.95} ${length * 1.9} ${width * 1.9}`;

  return (
    <svg className="car-preview" viewBox={viewBox} role="img" aria-label={label}>
      <defs>
        <filter id={blurId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
      </defs>
      {/* Lane markings on the pad */}
      <line x1={-length * 0.95} y1={-width * 0.78} x2={length * 0.95} y2={-width * 0.78} className="car-preview-line" />
      <line x1={-length * 0.95} y1={width * 0.78} x2={length * 0.95} y2={width * 0.78} className="car-preview-line" />
      {/* Soft drop shadow, offset like the in-race one */}
      <rect
        x={-length / 2 + 2}
        y={-width / 2 + 3}
        width={length + 2}
        height={width + 2}
        rx={8}
        fill="#000"
        opacity={0.35}
        filter={`url(#${blurId})`}
      />
      {shapes.map((s, i) =>
        s.kind === 'triangle' ? (
          <polygon
            key={i}
            points={`${s.points[0]},${s.points[1]} ${s.points[2]},${s.points[3]} ${s.points[4]},${s.points[5]}`}
            fill={cssColor(s.color)}
            opacity={s.alpha}
          />
        ) : (
          <rect
            key={i}
            x={s.x}
            y={s.y}
            width={s.w}
            height={s.h}
            rx={s.radius}
            fill={cssColor(s.color)}
            opacity={s.alpha}
          />
        ),
      )}
    </svg>
  );
}
