import { useEffect, useRef } from 'react';
import type { GameBridge } from '../../game/bridge';
import { createGame } from '../../game/createGame';

interface Props {
  bridge: GameBridge;
}

/**
 * Hosts the Phaser game. Exactly one game instance exists while this component
 * is mounted; it is destroyed (with its canvas, scenes and input listeners) on
 * unmount. Retrying a race restarts the scene instead of recreating the game.
 */
export function GameCanvas({ bridge }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const game = createGame(host, bridge);
    return () => {
      game.destroy(true);
    };
  }, [bridge]);

  return <div ref={hostRef} className="game-host" aria-label="Race view" role="application" />;
}
