import Phaser from 'phaser';
import type { VehicleConfig } from '../../core/physics/vehicleConfig';
import { carShapes, darken } from '../../shared/carShape';

/**
 * Procedurally drawn top-down race car. The body is drawn along +x so the
 * container's rotation equals the simulation heading. The drop shadow is a
 * separate object so it can stay offset in world space while the car rotates.
 */
export class CarSprite {
  readonly body: Phaser.GameObjects.Container;
  readonly shadow: Phaser.GameObjects.Graphics;
  private readonly marker: Phaser.GameObjects.Graphics | null;

  constructor(scene: Phaser.Scene, color: number, vehicle: VehicleConfig, isPlayer: boolean) {
    const L = vehicle.length;
    const W = vehicle.width;

    this.shadow = scene.add.graphics();
    this.shadow.fillStyle(0x000000, 0.28).fillRoundedRect(-L / 2 - 1, -W / 2 - 1, L + 2, W + 2, 8);

    const g = scene.make.graphics({}, false);
    for (const s of carShapes(L, W, color, isPlayer)) {
      g.fillStyle(s.color, s.alpha);
      if (s.kind === 'triangle') g.fillTriangle(...s.points);
      else if (s.radius > 0) g.fillRoundedRect(s.x, s.y, s.w, s.h, s.radius);
      else g.fillRect(s.x, s.y, s.w, s.h);
    }

    this.body = scene.add.container(0, 0, [g]);
    this.body.setSize(L, W);

    if (isPlayer) {
      // Non-rotating chevron above the player's car so it is easy to spot.
      this.marker = scene.add.graphics();
      this.marker.fillStyle(0xffffff, 0.95).fillTriangle(-9, -46, 9, -46, 0, -34);
      this.marker.lineStyle(2, darken(color, 0.7), 1).strokeTriangle(-9, -46, 9, -46, 0, -34);
    } else {
      this.marker = null;
    }
  }

  setPose(x: number, y: number, heading: number, ghost: boolean, time: number): void {
    this.body.setPosition(x, y).setRotation(heading);
    this.shadow.setPosition(x + 5, y + 7).setRotation(heading);
    const alpha = ghost ? 0.45 + 0.25 * Math.sin(time * 0.02) : 1;
    this.body.setAlpha(alpha);
    this.shadow.setAlpha(ghost ? 0.4 : 1);
    this.marker?.setPosition(x, y);
  }

  setDepth(depth: number): void {
    this.shadow.setDepth(depth - 1);
    this.body.setDepth(depth);
    this.marker?.setDepth(depth + 1);
  }

  destroy(): void {
    this.body.destroy();
    this.shadow.destroy();
    this.marker?.destroy();
  }
}
