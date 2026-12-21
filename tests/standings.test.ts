import { describe, expect, it } from 'vitest';
import { computeStandings } from '../src/core/race/standings';

describe('standings', () => {
  it('orders by legal progress (laps + distance), not raw position', () => {
    const order = computeStandings([
      { id: 'a', progress: 100, finishOrder: null, gridIndex: 0 },
      { id: 'b', progress: 12000, finishOrder: null, gridIndex: 1 },
      { id: 'c', progress: 5000, finishOrder: null, gridIndex: 2 },
    ]);
    expect(order).toEqual(['b', 'c', 'a']);
  });

  it('keeps finished cars frozen in crossing order ahead of running cars', () => {
    const order = computeStandings([
      { id: 'late', progress: 99999, finishOrder: 2, gridIndex: 0 },
      { id: 'runner', progress: 1e9, finishOrder: null, gridIndex: 1 },
      { id: 'winner', progress: 0, finishOrder: 1, gridIndex: 2 },
    ]);
    expect(order).toEqual(['winner', 'late', 'runner']);
  });

  it('breaks exact ties by grid order', () => {
    const order = computeStandings([
      { id: 'b', progress: 10, finishOrder: null, gridIndex: 1 },
      { id: 'a', progress: 10, finishOrder: null, gridIndex: 0 },
    ]);
    expect(order).toEqual(['a', 'b']);
  });
});
