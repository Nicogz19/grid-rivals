import { useRef } from 'react';
import type { HudSnapshot } from '../../core/raceSimulation';
import { ControlsList } from './ControlsList';
import { useMenuKeys } from './useMenuKeys';
import { cssColor, formatTime, ordinal } from '../format';

export function CountdownOverlay({ value }: { value: string }) {
  return (
    <div className="countdown" role="status" aria-live="assertive">
      <span key={value} className={value === 'GO!' ? 'countdown-go' : 'countdown-num'}>
        {value}
      </span>
    </div>
  );
}

interface PauseProps {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

export function PauseOverlay({ onResume, onRestart, onQuit }: PauseProps) {
  const ref = useRef<HTMLDivElement>(null);
  // Escape is handled by the game itself (it toggles pause), so no onEscape here.
  useMenuKeys(ref);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="panel overlay-panel">
        <h2 id="pause-title" className="overlay-title">
          Paused
        </h2>
        <div className="overlay-buttons" ref={ref}>
          <button type="button" className="btn btn-primary" onClick={onResume}>
            Resume
          </button>
          <button type="button" className="btn" onClick={onRestart}>
            Restart race
          </button>
          <button type="button" className="btn" onClick={onQuit}>
            Quit to menu
          </button>
        </div>
        <ControlsList />
      </div>
    </div>
  );
}

export interface ResultSummary {
  readonly place: number;
  readonly raceTime: number;
  readonly bestLap: number | null;
  readonly newBestRace: boolean;
  readonly newBestLap: boolean;
}

interface ResultsProps {
  summary: ResultSummary;
  hud: HudSnapshot;
  onRetry: () => void;
  onMenu: () => void;
}

export function ResultsOverlay({ summary, hud, onRetry, onMenu }: ResultsProps) {
  const ref = useRef<HTMLDivElement>(null);
  useMenuKeys(ref);
  const leaderTime = hud.standings[0]?.finishTime ?? null;
  const playerRow = hud.standings.find((r) => r.isPlayer);
  const headline = summary.place === 1 ? 'Victory!' : `${ordinal(summary.place)} place`;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="results-title">
      <div className="panel overlay-panel results-panel">
        <p className="eyebrow">Race complete</p>
        <h2 id="results-title" className="overlay-title">
          {headline}
        </h2>
        <div className="results-summary">
          <div>
            <span className="label">Total time</span>
            <span className="value">{formatTime(summary.raceTime)}</span>
            {summary.newBestRace && <span className="badge">New record</span>}
          </div>
          <div>
            <span className="label">Best lap</span>
            <span className="value">{formatTime(summary.bestLap)}</span>
            {summary.newBestLap && <span className="badge">New record</span>}
          </div>
        </div>

        <table className="results-table">
          <caption className="sr-only">Final classification</caption>
          <thead>
            <tr>
              <th scope="col">Pos</th>
              <th scope="col">Driver</th>
              <th scope="col">Time</th>
              <th scope="col">Best lap</th>
            </tr>
          </thead>
          <tbody>
            {hud.standings.map((row) => (
              <tr key={row.id} className={row.isPlayer ? 'is-player' : undefined}>
                <td>{row.position}</td>
                <td>
                  <span className="dot" style={{ background: cssColor(row.color) }} aria-hidden="true" />
                  {row.name}
                </td>
                <td>
                  {row.finished
                    ? row.position === 1 || leaderTime === null
                      ? formatTime(row.finishTime)
                      : `+${((row.finishTime ?? 0) - leaderTime).toFixed(3)}s`
                    : `Running · lap ${Math.min(hud.totalLaps, row.lapsCompleted + 1)}`}
                </td>
                <td>{formatTime(row.bestLap)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {playerRow && (
          <p className="lap-list">
            Your laps:{' '}
            {playerRow.lapTimes.map((t, i) => (
              <span key={i}>
                L{i + 1} {formatTime(t)}
              </span>
            ))}
          </p>
        )}

        <div className="overlay-buttons horizontal" ref={ref}>
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Retry
          </button>
          <button type="button" className="btn" onClick={onMenu}>
            Main menu
          </button>
        </div>
      </div>
    </div>
  );
}
