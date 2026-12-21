import { useRef } from 'react';
import { DEFAULT_VEHICLE, SPEED_TO_KMH } from '../../core/physics/vehicleConfig';
import { getCoastalSpeedway, QUICK_RACE_LAPS, QUICK_RACE_PARTICIPANTS } from '../../core/quickRace';
import { CarPreview } from '../components/CarPreview';
import { TrackOutline } from '../components/TrackOutline';
import { useMenuKeys } from '../components/useMenuKeys';
import { cssColor } from '../format';

interface Props {
  onStart: () => void;
  onBack: () => void;
}

const player = QUICK_RACE_PARTICIPANTS.find((p) => p.isPlayer)!;
const rivals = QUICK_RACE_PARTICIPANTS.filter((p) => !p.isPlayer);

export function RaceSetup({ onStart, onBack }: Props) {
  const buttonsRef = useRef<HTMLDivElement>(null);
  useMenuKeys(buttonsRef, onBack);
  const track = getCoastalSpeedway();

  return (
    <main className="screen setup-screen">
      <header className="setup-header">
        <p className="eyebrow">Quick Race</p>
        <h1>Race setup</h1>
      </header>

      <div className="setup-grid">
        <section className="panel card" aria-labelledby="car-heading">
          <h2 id="car-heading">Your car</h2>
          <CarPreview
            length={DEFAULT_VEHICLE.length}
            width={DEFAULT_VEHICLE.width}
            color={player.color}
            label={`${DEFAULT_VEHICLE.name}, top-down view`}
          />
          <p className="card-title">{DEFAULT_VEHICLE.name}</p>
          <dl className="stats">
            <div>
              <dt>Top speed</dt>
              <dd>{Math.round(DEFAULT_VEHICLE.topSpeed * SPEED_TO_KMH)} km/h</dd>
            </div>
            <div>
              <dt>Handling</dt>
              <dd>Arcade grip, handbrake drift</dd>
            </div>
          </dl>
        </section>

        <section className="panel card track-card" aria-labelledby="track-heading">
          <h2 id="track-heading">Circuit</h2>
          <TrackOutline track={track} className="track-preview" label={`${track.name} layout`} />
          <p className="card-title">{track.name}</p>
          <dl className="stats">
            <div>
              <dt>Laps</dt>
              <dd>{QUICK_RACE_LAPS}</dd>
            </div>
            <div>
              <dt>Checkpoints</dt>
              <dd>{track.checkpoints.length}</dd>
            </div>
          </dl>
        </section>

        <section className="panel card" aria-labelledby="grid-heading">
          <h2 id="grid-heading">Starting grid</h2>
          <ol className="grid-list">
            {QUICK_RACE_PARTICIPANTS.map((p, i) => (
              <li key={p.id} className={p.isPlayer ? 'is-player' : undefined}>
                <span className="grid-pos">P{i + 1}</span>
                <span className="dot" style={{ background: cssColor(p.color) }} aria-hidden="true" />
                <span className="grid-name">{p.name}</span>
                <span className="grid-style">{p.ai ? p.ai.label : 'Player'}</span>
              </li>
            ))}
          </ol>
          <p className="hint">{rivals.length} CPU rivals. You start from the back.</p>
        </section>
      </div>

      <div className="setup-actions" ref={buttonsRef}>
        <button type="button" className="btn btn-primary" onClick={onStart}>
          Start race
        </button>
        <button type="button" className="btn" onClick={onBack}>
          Back
        </button>
      </div>
    </main>
  );
}
