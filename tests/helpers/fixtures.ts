import { NEUTRAL_INPUT, type DriveInput } from '../../src/core/physics/vehicle';
import { createQuickRaceConfig, getCoastalSpeedway, QUICK_RACE_PARTICIPANTS } from '../../src/core/quickRace';
import { AI_PROFILES } from '../../src/core/ai/aiProfiles';
import { RaceSimulation, type RaceConfig } from '../../src/core/raceSimulation';
import type { Gate, Track } from '../../src/core/track/trackTypes';

export const track: Track = getCoastalSpeedway();

/** A point `along` units ahead of the gate (negative = behind) and `across` to its right. */
export function nearGate(gate: Gate, along: number, across = 0): { x: number; y: number } {
  return { x: gate.x + gate.tx * along + gate.nx * across, y: gate.y + gate.ty * along + gate.ny * across };
}

/** Quick-race config in which every car, including the "player", is AI driven. */
export function allAiConfig(overrides: Partial<RaceConfig> = {}): RaceConfig {
  const participants = QUICK_RACE_PARTICIPANTS.map((p) =>
    p.isPlayer ? { ...p, isPlayer: false, ai: AI_PROFILES.balanced } : p,
  );
  return createQuickRaceConfig({ participants, ...overrides });
}

/** Runs the countdown so the simulation is in the racing phase. */
export function startRace(sim: RaceSimulation, input: DriveInput = NEUTRAL_INPUT): void {
  sim.startCountdown();
  let guard = 0;
  while (sim.phase === 'countdown' && guard++ < 10_000) sim.step(input);
}

export const FULL_THROTTLE: DriveInput = { throttle: 1, brake: 0, steer: 0, handbrake: false };
