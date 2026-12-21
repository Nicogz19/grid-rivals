import { useCallback, useState } from 'react';
import { canTransition, type RacePhase } from '../core/race/racePhase';
import { MainMenu } from './screens/MainMenu';
import { RaceScreen } from './screens/RaceScreen';
import { RaceSetup } from './screens/RaceSetup';

/**
 * Top-level flow, driven by the shared RacePhase state machine:
 * menu → preRace (setup) → countdown/racing/paused/finished (race screen).
 */
export function App() {
  const [phase, setPhase] = useState<RacePhase>('menu');

  const goTo = useCallback((next: RacePhase) => {
    setPhase((current) => {
      if (current === next) return current;
      if (!canTransition(current, next)) {
        console.warn(`Ignored illegal phase transition ${current} -> ${next}`);
        return current;
      }
      return next;
    });
  }, []);

  const toMenu = useCallback(() => goTo('menu'), [goTo]);

  return (
    <div className="stage">
      {phase === 'menu' && <MainMenu onQuickRace={() => goTo('preRace')} />}
      {phase === 'preRace' && <RaceSetup onStart={() => goTo('countdown')} onBack={toMenu} />}
      {phase !== 'menu' && phase !== 'preRace' && <RaceScreen onPhaseChange={goTo} onQuit={toMenu} />}
    </div>
  );
}
