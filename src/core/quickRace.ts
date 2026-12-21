import { AI_PROFILES } from './ai/aiProfiles';
import { DEFAULT_COLLISION } from './physics/collision';
import { DEFAULT_VEHICLE } from './physics/vehicleConfig';
import { DEFAULT_TIMING, type ParticipantConfig, type RaceConfig } from './raceSimulation';
import { COASTAL_SPEEDWAY } from './track/coastalSpeedway';
import { buildTrack } from './track/trackGeometry';
import type { Track } from './track/trackTypes';

export const QUICK_RACE_LAPS = 3;
export const SIM_STEP_SECONDS = 1 / 60;

export const PLAYER_ID = 'player';

/** Grid order: fastest rival on pole, the player starts from the back. */
export const QUICK_RACE_PARTICIPANTS: readonly ParticipantConfig[] = [
  { id: 'nova', name: 'Nova Vance', color: 0x2fa8ff, isPlayer: false, ai: AI_PROFILES.fast },
  { id: 'iker', name: 'Iker Sol', color: 0xffd23f, isPlayer: false, ai: AI_PROFILES.balanced },
  { id: 'mara', name: 'Mara Quill', color: 0xb46cff, isPlayer: false, ai: AI_PROFILES.cautious },
  { id: PLAYER_ID, name: 'You', color: 0xff5a1f, isPlayer: true },
];

let cachedTrack: Track | null = null;

/** The built Coastal Speedway track (geometry is computed once and reused). */
export function getCoastalSpeedway(): Track {
  cachedTrack ??= buildTrack(COASTAL_SPEEDWAY);
  return cachedTrack;
}

export function createQuickRaceConfig(overrides: Partial<RaceConfig> = {}): RaceConfig {
  return {
    track: getCoastalSpeedway(),
    laps: QUICK_RACE_LAPS,
    vehicle: DEFAULT_VEHICLE,
    participants: QUICK_RACE_PARTICIPANTS,
    stepSeconds: SIM_STEP_SECONDS,
    timing: DEFAULT_TIMING,
    collision: DEFAULT_COLLISION,
    ...overrides,
  };
}
