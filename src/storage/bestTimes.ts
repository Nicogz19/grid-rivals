/**
 * Local best-time persistence. Only lap/race times are stored — no personal data.
 * Loading is defensive: anything malformed, out of range or from an unknown
 * version is discarded and the defaults are used instead.
 */

export const BEST_TIMES_KEY = 'grid-rivals:best-times:v1';
const VERSION = 1;
/** Times outside (0, 1 hour] are rejected as corrupt. */
const MAX_PLAUSIBLE_SECONDS = 3600;

export interface TrackRecord {
  /** Best total race time in seconds, or null. */
  bestRace: number | null;
  /** Best single lap in seconds, or null. */
  bestLap: number | null;
}

export interface BestTimes {
  version: typeof VERSION;
  tracks: Record<string, TrackRecord>;
}

/** Subset of the Web Storage API, so tests can inject an in-memory store. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function emptyBestTimes(): BestTimes {
  return { version: VERSION, tracks: {} };
}

function validTime(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= MAX_PLAUSIBLE_SECONDS
    ? value
    : null;
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates arbitrary parsed JSON into BestTimes, dropping invalid entries. */
export function parseBestTimes(raw: unknown): BestTimes {
  const result = emptyBestTimes();
  if (!isRecordObject(raw) || raw.version !== VERSION || !isRecordObject(raw.tracks)) return result;
  for (const [trackId, entry] of Object.entries(raw.tracks)) {
    if (!isRecordObject(entry) || trackId.length === 0 || trackId.length > 64) continue;
    const record: TrackRecord = { bestRace: validTime(entry.bestRace), bestLap: validTime(entry.bestLap) };
    if (record.bestRace !== null || record.bestLap !== null) result.tracks[trackId] = record;
  }
  return result;
}

export function loadBestTimes(store: KeyValueStore | null): BestTimes {
  if (!store) return emptyBestTimes();
  try {
    const text = store.getItem(BEST_TIMES_KEY);
    if (text === null || text.length > 100_000) return emptyBestTimes();
    return parseBestTimes(JSON.parse(text));
  } catch {
    return emptyBestTimes();
  }
}

export interface SaveOutcome {
  record: TrackRecord;
  newBestRace: boolean;
  newBestLap: boolean;
}

/**
 * Merges a finished race into the stored records and persists them.
 * Storage failures (quota, privacy mode) are swallowed: the game keeps working.
 */
export function recordRaceResult(
  store: KeyValueStore | null,
  trackId: string,
  raceTime: number,
  bestLap: number | null,
): SaveOutcome {
  const data = loadBestTimes(store);
  const previous = data.tracks[trackId] ?? { bestRace: null, bestLap: null };
  const race = validTime(raceTime);
  const lap = validTime(bestLap);
  const newBestRace = race !== null && (previous.bestRace === null || race < previous.bestRace);
  const newBestLap = lap !== null && (previous.bestLap === null || lap < previous.bestLap);
  const record: TrackRecord = {
    bestRace: newBestRace ? race : previous.bestRace,
    bestLap: newBestLap ? lap : previous.bestLap,
  };
  data.tracks[trackId] = record;
  if (store && (newBestRace || newBestLap)) {
    try {
      store.setItem(BEST_TIMES_KEY, JSON.stringify(data));
    } catch {
      // Ignore: persistence is best-effort.
    }
  }
  return { record, newBestRace, newBestLap };
}

/** Browser localStorage if usable, otherwise null. */
export function browserStore(): KeyValueStore | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}
