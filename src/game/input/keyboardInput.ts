import Phaser from 'phaser';
import type { DriveInput } from '../../core/physics/vehicle';
import { approach } from '../../shared/math';

/** Keyboard steering ramps (per second) so digital keys don't feel twitchy. */
const STEER_RAMP = 7;
const STEER_RETURN = 11;

type KeyName = 'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'SPACE' | 'R' | 'ESC';
const KEY_NAMES: readonly KeyName[] = ['W', 'A', 'S', 'D', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'SPACE', 'R', 'ESC'];

/**
 * Maps the keyboard to normalised `DriveInput`. Owns its Phaser Key objects and
 * removes them (and their browser key captures) in `destroy()`.
 */
export class KeyboardInput {
  private readonly keyboard: Phaser.Input.Keyboard.KeyboardPlugin;
  private readonly keys: Record<KeyName, Phaser.Input.Keyboard.Key>;
  private steer = 0;

  constructor(scene: Phaser.Scene) {
    const keyboard = scene.input.keyboard;
    if (!keyboard) throw new Error('Keyboard input is not available');
    this.keyboard = keyboard;
    const codes = Phaser.Input.Keyboard.KeyCodes;
    const map: Record<KeyName, number> = {
      W: codes.W,
      A: codes.A,
      S: codes.S,
      D: codes.D,
      UP: codes.UP,
      DOWN: codes.DOWN,
      LEFT: codes.LEFT,
      RIGHT: codes.RIGHT,
      SPACE: codes.SPACE,
      R: codes.R,
      ESC: codes.ESC,
    };
    this.keys = {} as Record<KeyName, Phaser.Input.Keyboard.Key>;
    for (const name of KEY_NAMES) this.keys[name] = keyboard.addKey(map[name], true, false);
  }

  private down(...names: KeyName[]): boolean {
    return names.some((n) => this.keys[n].isDown);
  }

  /** Samples the keys for one fixed simulation step of `dt` seconds. */
  sample(dt: number): DriveInput {
    const left = this.down('A', 'LEFT');
    const right = this.down('D', 'RIGHT');
    const target = (right ? 1 : 0) - (left ? 1 : 0);
    const rate = target === 0 || Math.sign(target) !== Math.sign(this.steer) ? STEER_RETURN : STEER_RAMP;
    this.steer = approach(this.steer, target, rate * dt);
    return {
      throttle: this.down('W', 'UP') ? 1 : 0,
      brake: this.down('S', 'DOWN') ? 1 : 0,
      steer: this.steer,
      handbrake: this.down('SPACE'),
    };
  }

  /** True once per Escape press. */
  pausePressed(): boolean {
    return Phaser.Input.Keyboard.JustDown(this.keys.ESC);
  }

  /** True once per R press. */
  recoverPressed(): boolean {
    return Phaser.Input.Keyboard.JustDown(this.keys.R);
  }

  /**
   * While menus are shown (pause/results) let Space/Enter/arrows reach the
   * focused HTML buttons instead of being swallowed by the game.
   */
  setCapture(enabled: boolean): void {
    if (enabled) this.keyboard.enableGlobalCapture();
    else this.keyboard.disableGlobalCapture();
  }

  resetSteering(): void {
    this.steer = 0;
  }

  destroy(): void {
    this.keyboard.enableGlobalCapture();
    this.keyboard.removeAllKeys(true, true);
  }
}
