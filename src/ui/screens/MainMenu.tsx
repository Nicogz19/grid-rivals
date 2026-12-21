import { useMemo, useRef } from 'react';
import { getCoastalSpeedway } from '../../core/quickRace';
import { browserStore, loadBestTimes } from '../../storage/bestTimes';
import { ControlsList } from '../components/ControlsList';
import { useMenuKeys } from '../components/useMenuKeys';
import { formatTime } from '../format';

interface Props {
  onQuickRace: () => void;
}

export function MainMenu({ onQuickRace }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  useMenuKeys(menuRef);
  const track = getCoastalSpeedway();
  const record = useMemo(() => loadBestTimes(browserStore()).tracks[track.id], [track.id]);

  return (
    <main className="screen menu-screen">
      <div className="menu-hero">
        <p className="eyebrow">Arcade racing · v0.1</p>
        <h1 className="title">
          GRID <span>RIVALS</span>
        </h1>
        <p className="tagline">Three laps. Three rivals. One line through the hairpin.</p>
        <div className="menu-buttons" ref={menuRef}>
          <button type="button" className="btn btn-primary" onClick={onQuickRace}>
            Quick Race
          </button>
        </div>
        <section className="panel records" aria-label="Personal records">
          <h2>Records · {track.name}</h2>
          <dl>
            <div>
              <dt>Best race</dt>
              <dd>{formatTime(record?.bestRace)}</dd>
            </div>
            <div>
              <dt>Best lap</dt>
              <dd>{formatTime(record?.bestLap)}</dd>
            </div>
          </dl>
        </section>
      </div>
      <aside className="panel controls-panel" aria-label="Controls">
        <h2>Controls</h2>
        <ControlsList />
      </aside>
    </main>
  );
}
