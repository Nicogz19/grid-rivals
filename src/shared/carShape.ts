/**
 * Renderer-independent description of the top-down car, drawn along +x and
 * centred on the origin. Phaser (in-race sprite) and React (SVG preview) both
 * draw from this list, so the car looks identical everywhere.
 */

export type CarShape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; radius: number; color: number; alpha: number }
  | { kind: 'triangle'; points: readonly [number, number, number, number, number, number]; color: number; alpha: number };

export function darken(color: number, factor: number): number {
  const r = Math.round(((color >> 16) & 0xff) * factor);
  const g = Math.round(((color >> 8) & 0xff) * factor);
  const b = Math.round((color & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

/** Shapes in painting order (back to front). */
export function carShapes(length: number, width: number, color: number, isPlayer: boolean): CarShape[] {
  const L = length;
  const W = width;
  const rect = (x: number, y: number, w: number, h: number, radius: number, c: number, alpha = 1): CarShape => ({
    kind: 'rect',
    x,
    y,
    w,
    h,
    radius,
    color: c,
    alpha,
  });

  const tyres = (
    [
      [L * 0.28, -W / 2 - 2],
      [L * 0.28, W / 2 - 4],
      [-L * 0.3, -W / 2 - 2],
      [-L * 0.3, W / 2 - 4],
    ] as const
  ).map(([x, y]) => rect(x - 6, y, 12, 6, 2, 0x15171a));

  return [
    ...tyres,
    // Body: dark rim, then the paint.
    rect(-L / 2, -W / 2, L, W, 8, darken(color, 0.62)),
    rect(-L / 2 + 2, -W / 2 + 2, L - 4, W - 4, 7, color),
    // Nose cone and rear wing.
    { kind: 'triangle', points: [L / 2 - 2, -W / 2 + 5, L / 2 - 2, W / 2 - 5, L / 2 + 4, 0], color: darken(color, 0.8), alpha: 1 },
    rect(-L / 2 - 2, -W / 2 + 1, 5, W - 2, 0, 0x1b1d21),
    // Racing stripe (brighter on the player's car).
    rect(-L / 2 + 4, -2, L - 10, 4, 0, 0xffffff, isPlayer ? 0.9 : 0.35),
    // Cockpit and windscreen.
    rect(-L * 0.18, -W * 0.28, L * 0.34, W * 0.56, 5, 0x101317),
    rect(L * 0.06, -W * 0.24, L * 0.08, W * 0.48, 2, 0x8fd3ff, 0.85),
  ];
}
