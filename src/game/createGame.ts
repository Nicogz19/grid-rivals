import Phaser from 'phaser';
import type { GameBridge } from './bridge';
import { RACE_SCENE_KEY, RaceScene, type RaceSceneData } from './scenes/RaceScene';

/** Internal render resolution; the Scale Manager fits it (16:9) into the page. */
export const GAME_WIDTH = 1920;
export const GAME_HEIGHT = 1080;

/**
 * Creates the Phaser game inside `parent` and starts the race scene.
 * The caller owns the returned game and must call `game.destroy(true)`.
 */
export function createGame(parent: HTMLElement, bridge: GameBridge): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#1d6f93',
    antialias: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    // Phaser's own audio is not used in v0.1.
    audio: { noAudio: true },
    banner: false,
  });
  const data: RaceSceneData = { bridge };
  game.scene.add(RACE_SCENE_KEY, RaceScene, true, data);
  return game;
}
