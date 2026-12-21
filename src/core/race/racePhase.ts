/**
 * Explicit race-flow state machine shared by the UI and the simulation.
 *
 *   menu ─► preRace ─► countdown ─► racing ─► finished
 *                          ▲  │        │ ▲        │
 *                          │  ▼        ▼ │        │
 *                          └─ paused ◄─┘─┘        │
 *   (any in-race phase can go back to menu; finished/paused can restart)
 */
export type RacePhase = 'menu' | 'preRace' | 'countdown' | 'racing' | 'paused' | 'finished';

const TRANSITIONS: Readonly<Record<RacePhase, readonly RacePhase[]>> = {
  menu: ['preRace'],
  preRace: ['menu', 'countdown'],
  countdown: ['racing', 'paused', 'menu'],
  racing: ['paused', 'finished', 'menu'],
  paused: ['countdown', 'racing', 'menu'],
  finished: ['countdown', 'preRace', 'menu'],
};

export function canTransition(from: RacePhase, to: RacePhase): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: RacePhase, to: RacePhase): RacePhase {
  if (!canTransition(from, to)) {
    throw new Error(`Illegal race phase transition: ${from} -> ${to}`);
  }
  return to;
}

/** Phases in which the simulation advances. */
export function isSimulating(phase: RacePhase): boolean {
  return phase === 'countdown' || phase === 'racing' || phase === 'finished';
}
