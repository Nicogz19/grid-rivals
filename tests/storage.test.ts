import { describe, expect, it } from 'vitest';
import {
  BEST_TIMES_KEY,
  loadBestTimes,
  parseBestTimes,
  recordRaceResult,
  type KeyValueStore,
} from '../src/storage/bestTimes';

class MemoryStore implements KeyValueStore {
  data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

describe('best times storage', () => {
  it('survives a reload (round trip through storage)', () => {
    const store = new MemoryStore();
    const outcome = recordRaceResult(store, 'coastal-speedway', 61.5, 19.8);
    expect(outcome.newBestRace).toBe(true);
    expect(outcome.newBestLap).toBe(true);
    expect(loadBestTimes(store).tracks['coastal-speedway']).toEqual({ bestRace: 61.5, bestLap: 19.8 });
  });

  it('only replaces records with better times', () => {
    const store = new MemoryStore();
    recordRaceResult(store, 't', 60, 19);
    const worse = recordRaceResult(store, 't', 65, 18.5);
    expect(worse.newBestRace).toBe(false);
    expect(worse.newBestLap).toBe(true);
    expect(loadBestTimes(store).tracks.t).toEqual({ bestRace: 60, bestLap: 18.5 });
  });

  it('fails safe on corrupted JSON', () => {
    const store = new MemoryStore();
    store.setItem(BEST_TIMES_KEY, '{not json');
    expect(loadBestTimes(store).tracks).toEqual({});
    // And it can still save afterwards.
    recordRaceResult(store, 't', 70, 21);
    expect(loadBestTimes(store).tracks.t.bestRace).toBe(70);
  });

  it('drops invalid values, wrong versions and wrong shapes', () => {
    expect(parseBestTimes(null).tracks).toEqual({});
    expect(parseBestTimes([1, 2]).tracks).toEqual({});
    expect(parseBestTimes({ version: 99, tracks: { t: { bestRace: 10, bestLap: 5 } } }).tracks).toEqual({});
    const parsed = parseBestTimes({
      version: 1,
      tracks: {
        good: { bestRace: 60, bestLap: 'fast' },
        negative: { bestRace: -1, bestLap: -2 },
        huge: { bestRace: 1e12, bestLap: Infinity },
        nan: { bestRace: NaN, bestLap: null },
        notObject: 'x',
      },
    });
    expect(parsed.tracks).toEqual({ good: { bestRace: 60, bestLap: null } });
  });

  it('keeps working when storage throws or is unavailable', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadBestTimes(broken).tracks).toEqual({});
    expect(() => recordRaceResult(broken, 't', 60, 20)).not.toThrow();
    expect(recordRaceResult(null, 't', 60, 20).newBestRace).toBe(true);
  });

  it('ignores invalid race results', () => {
    const store = new MemoryStore();
    const outcome = recordRaceResult(store, 't', NaN, null);
    expect(outcome.newBestRace).toBe(false);
    expect(store.data.size).toBe(0);
  });
});
