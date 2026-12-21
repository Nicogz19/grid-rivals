export interface StandingEntry {
  readonly id: string;
  /** Race progress from `raceProgress` (ignored once finished). */
  readonly progress: number;
  /** 1-based order in which the car crossed the final line, or null. */
  readonly finishOrder: number | null;
  /** Grid index, used as the final tie-breaker. */
  readonly gridIndex: number;
}

/**
 * Orders cars for the live ranking:
 *  1. finished cars, frozen in crossing order;
 *  2. running cars by legal progress (laps + distance along the route);
 *  3. exact ties by grid order.
 */
export function computeStandings(entries: readonly StandingEntry[]): string[] {
  return [...entries]
    .sort((a, b) => {
      if (a.finishOrder !== null || b.finishOrder !== null) {
        if (a.finishOrder === null) return 1;
        if (b.finishOrder === null) return -1;
        return a.finishOrder - b.finishOrder;
      }
      if (b.progress !== a.progress) return b.progress - a.progress;
      return a.gridIndex - b.gridIndex;
    })
    .map((e) => e.id);
}
