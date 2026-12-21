import type { HudSnapshot } from '../../core/raceSimulation';
import type { Track } from '../../core/track/trackTypes';
import { cssColor, formatTime } from '../format';
import { TrackOutline } from './TrackOutline';

interface Props {
  hud: HudSnapshot;
  track: Track;
  message: string | null;
}

const MAX_GAUGE_KMH = 280;

/** In-race heads-up display. Re-renders only on coarse snapshots (~10 Hz). */
export function Hud({ hud, track, message }: Props) {
  const gauge = Math.min(1, hud.speedKmh / MAX_GAUGE_KMH);
  let alert: string | null = null;
  if (hud.recovering) alert = 'Recovering…';
  else if (hud.wrongWay) alert = 'Wrong way!';
  else if (hud.offTrack && hud.phase === 'racing') alert = 'Off track — press R if stuck';

  return (
    <div className="hud" aria-hidden={hud.phase === 'paused' || hud.phase === 'finished'}>
      <section className="hud-box hud-position" aria-label="Race position and lap">
        <div className="hud-pos">
          <span className="hud-pos-num">P{hud.position}</span>
          <span className="hud-pos-of">/{hud.carCount}</span>
        </div>
        <div className="hud-lap">
          LAP <strong>{hud.currentLap}</strong>/{hud.totalLaps}
        </div>
      </section>

      <section className="hud-box hud-timer" aria-label="Race time">
        <div className="hud-time">{formatTime(hud.raceTime)}</div>
        <div className="hud-sub">
          <span>Lap {formatTime(hud.currentLapTime)}</span>
          <span>Best {formatTime(hud.bestLap)}</span>
        </div>
      </section>

      <section className="hud-box hud-standings" aria-label="Standings">
        <ol>
          {hud.standings.map((row) => (
            <li key={row.id} className={row.isPlayer ? 'is-player' : undefined}>
              <span className="pos">{row.position}</span>
              <span className="dot" style={{ background: cssColor(row.color) }} />
              <span className="name">{row.name}</span>
              {row.finished && <span className="flag" title="Finished">🏁</span>}
            </li>
          ))}
        </ol>
      </section>

      <section className="hud-minimap" aria-label="Minimap">
        <TrackOutline track={track} cars={hud.cars} className="minimap" label="Minimap" />
      </section>

      <section className="hud-box hud-speed" aria-label="Speed">
        <div className="hud-speed-value">
          {hud.speedKmh}
          <span>km/h</span>
        </div>
        <div className="hud-gauge">
          <div className="hud-gauge-fill" style={{ transform: `scaleX(${gauge})` }} />
        </div>
      </section>

      {(alert || message) && (
        <div className={`hud-message${alert ? ' is-alert' : ''}`} role="status">
          {alert ?? message}
        </div>
      )}
    </div>
  );
}
