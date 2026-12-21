import { describe, expect, it } from 'vitest';
import { DEFAULT_COLLISION, resolveCarPair, resolveWallContact } from '../src/core/physics/collision';
import { createVehicleState, speedOf } from '../src/core/physics/vehicle';

const R = 19;
const kinetic = (...cars: { vx: number; vy: number }[]) => cars.reduce((e, c) => e + c.vx * c.vx + c.vy * c.vy, 0);

describe('car-to-car collisions', () => {
  it('separates overlapping cars and never adds kinetic energy', () => {
    const a = createVehicleState(0, 0, 0);
    const b = createVehicleState(20, 5, 0);
    a.vx = 400;
    b.vx = -100;
    const before = kinetic(a, b);
    const momentumX = a.vx + b.vx;
    const impact = resolveCarPair(a, b, R, DEFAULT_COLLISION);
    expect(impact).toBeGreaterThan(0);
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(2 * R - 1e-9);
    expect(kinetic(a, b)).toBeLessThanOrEqual(before + 1e-6);
    expect(a.vx + b.vx).toBeCloseTo(momentumX, 6);
  });

  it('handles perfectly stacked cars without NaN', () => {
    const a = createVehicleState(5, 5, 0);
    const b = createVehicleState(5, 5, 0);
    resolveCarPair(a, b, R, DEFAULT_COLLISION);
    for (const v of [a.x, a.y, b.x, b.y, a.vx, b.vx]) expect(Number.isFinite(v)).toBe(true);
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(2 * R, 6);
  });

  it('applies no impulse to cars that are already separating', () => {
    const a = createVehicleState(0, 0, 0);
    const b = createVehicleState(30, 0, 0);
    a.vx = -50;
    b.vx = 50;
    expect(resolveCarPair(a, b, R, DEFAULT_COLLISION)).toBe(0);
    expect(a.vx).toBe(-50);
  });

  it('does not leave cars permanently overlapped after repeated resolution', () => {
    const cars = [createVehicleState(0, 0, 0), createVehicleState(3, 1, 0), createVehicleState(-2, 4, 0)];
    for (let iter = 0; iter < 30; iter++) {
      for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) resolveCarPair(cars[i], cars[j], R, DEFAULT_COLLISION);
    }
    for (let i = 0; i < cars.length; i++)
      for (let j = i + 1; j < cars.length; j++)
        expect(Math.hypot(cars[i].x - cars[j].x, cars[i].y - cars[j].y)).toBeGreaterThan(2 * R - 0.5);
  });
});

describe('wall collisions', () => {
  it('pushes the car out, bounces softly and never speeds it up', () => {
    const s = createVehicleState(0, 0, 0);
    s.vx = 300;
    s.vy = 400; // hitting a wall whose inward normal is -y
    const before = speedOf(s);
    const impact = resolveWallContact(s, { x: 0, y: -1 }, 5, DEFAULT_COLLISION);
    expect(impact).toBeCloseTo(400, 6);
    expect(s.y).toBeCloseTo(-5, 9);
    expect(s.vy).toBeLessThanOrEqual(0);
    expect(speedOf(s)).toBeLessThan(before);
  });

  it('ignores a car already moving away from the wall', () => {
    const s = createVehicleState(0, 0, 0);
    s.vy = -100;
    expect(resolveWallContact(s, { x: 0, y: -1 }, 2, DEFAULT_COLLISION)).toBe(0);
    expect(s.vy).toBe(-100);
  });
});
