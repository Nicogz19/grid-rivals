import { useEffect, useRef, useState } from 'react';
import { getCoastalSpeedway } from '../../core/quickRace';
import type { RacePhase } from '../../core/race/racePhase';
import type { HudSnapshot } from '../../core/raceSimulation';
import { GameBridge } from '../../game/bridge';
import { browserStore, recordRaceResult } from '../../storage/bestTimes';
import { GameCanvas } from '../components/GameCanvas';
import { Hud } from '../components/Hud';
import { CountdownOverlay, PauseOverlay, ResultsOverlay, type ResultSummary } from '../components/Overlays';
import { formatTime } from '../format';

interface Props {
  onPhaseChange: (phase: RacePhase) => void;
  onQuit: () => void;
}

const MESSAGE_MS = 2600;

/**
 * The race screen: Phaser canvas plus React HUD/overlays. React state is fed
 * only by bridge events (discrete) and throttled HUD snapshots.
 */
export function RaceScreen({ onPhaseChange, onQuit }: Props) {
  // One bridge per mounted race screen; restarts reuse it.
  const [bridge] = useState(() => new GameBridge());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [phase, setPhase] = useState<RacePhase>('countdown');
  const [countdown, setCountdown] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [summary, setSummary] = useState<ResultSummary | null>(null);
  const timers = useRef<number[]>([]);
  const phaseCallback = useRef(onPhaseChange);

  useEffect(() => {
    phaseCallback.current = onPhaseChange;
  }, [onPhaseChange]);

  useEffect(() => {
    const track = getCoastalSpeedway();
    const later = (fn: () => void, ms: number) => {
      timers.current.push(window.setTimeout(fn, ms));
    };
    const flash = (text: string) => {
      setMessage(text);
      later(() => setMessage((m) => (m === text ? null : m)), MESSAGE_MS);
    };

    const offs = [
      bridge.toUi.on('hud', setHud),
      bridge.toUi.on('phase', (p) => {
        setPhase(p);
        phaseCallback.current(p);
        if (p === 'countdown') {
          // A (re)started race: clear the previous race's UI state.
          setSummary(null);
          setMessage(null);
        }
      }),
      bridge.toUi.on('countdown', (v) => setCountdown(String(v))),
      bridge.toUi.on('go', () => {
        setCountdown('GO!');
        later(() => setCountdown((c) => (c === 'GO!' ? null : c)), 900);
      }),
      bridge.toUi.on('playerLap', ({ lapNumber, lapTime }) => {
        const finalLapNext = lapNumber === 2;
        flash(`Lap ${lapNumber} · ${formatTime(lapTime)}${finalLapNext ? ' — Final lap!' : ''}`);
      }),
      bridge.toUi.on('recovered', () => flash('Car recovered')),
      bridge.toUi.on('raceFinished', ({ raceTime, bestLap, place }) => {
        const outcome = recordRaceResult(browserStore(), track.id, raceTime, bestLap);
        setSummary({ place, raceTime, bestLap, newBestRace: outcome.newBestRace, newBestLap: outcome.newBestLap });
      }),
    ];
    const pending = timers.current;
    return () => {
      offs.forEach((off) => off());
      pending.forEach((t) => window.clearTimeout(t));
    };
  }, [bridge]);

  const track = getCoastalSpeedway();
  const restart = () => bridge.toGame.emit('restart', undefined);

  return (
    <div className="race-screen">
      <GameCanvas bridge={bridge} />
      {hud && <Hud hud={hud} track={track} message={message} />}
      {countdown && phase !== 'paused' && <CountdownOverlay value={countdown} />}
      {phase === 'paused' && (
        <PauseOverlay onResume={() => bridge.toGame.emit('resume', undefined)} onRestart={restart} onQuit={onQuit} />
      )}
      {phase === 'finished' && summary && hud && (
        <ResultsOverlay summary={summary} hud={hud} onRetry={restart} onMenu={onQuit} />
      )}
    </div>
  );
}
