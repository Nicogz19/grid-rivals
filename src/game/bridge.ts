import type { RacePhase } from '../core/race/racePhase';
import type { HudSnapshot, StandingRow } from '../core/raceSimulation';
import { TypedEmitter } from '../shared/events';

/** Events the game sends to React. HUD snapshots are throttled; the rest are discrete. */
export interface GameToUiEvents {
  hud: HudSnapshot;
  phase: RacePhase;
  countdown: number;
  go: undefined;
  playerLap: { lapNumber: number; lapTime: number };
  raceFinished: { raceTime: number; bestLap: number | null; place: number; standings: readonly StandingRow[] };
  recovered: undefined;
}

/** Commands React sends to the game. */
export interface UiToGameEvents {
  pause: undefined;
  resume: undefined;
  restart: undefined;
}

/**
 * The only channel between Phaser and React. React never touches the
 * simulation directly; it sends commands and renders the snapshots it gets.
 */
export class GameBridge {
  readonly toUi = new TypedEmitter<GameToUiEvents>();
  readonly toGame = new TypedEmitter<UiToGameEvents>();

  dispose(): void {
    this.toUi.clear();
    this.toGame.clear();
  }
}

/** How often (ms) the HUD snapshot is pushed to React. */
export const HUD_INTERVAL_MS = 100;
