import Phaser from 'phaser';
import { FixedStepClock } from '../../core/fixedStep';
import { createQuickRaceConfig, PLAYER_ID } from '../../core/quickRace';
import { RaceSimulation, type CarRuntime, type SimEvent } from '../../core/raceSimulation';
import { bestLapTime } from '../../core/race/lapTracker';
import { isSimulating } from '../../core/race/racePhase';
import { clamp, lerp, lerpAngle } from '../../shared/math';
import { HUD_INTERVAL_MS, type GameBridge } from '../bridge';
import { KeyboardInput } from '../input/keyboardInput';
import { CarSprite } from '../rendering/carSprite';
import { Particles, SkidMarks } from '../rendering/effects';
import { drawTrack } from '../rendering/trackRenderer';

export const RACE_SCENE_KEY = 'race';

export interface RaceSceneData {
  bridge: GameBridge;
}

const DEPTH = { track: 0, skids: 5, cars: 20, particles: 40 } as const;
const CAMERA_FOLLOW_RATE = 5.5; // 1/s
const CAMERA_LOOK_AHEAD = 0.42; // seconds of velocity
const ZOOM_SLOW = 1.0;
const ZOOM_FAST = 0.82;

interface WheelTrail {
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  active: boolean;
}

/**
 * Renders the authoritative `RaceSimulation` and feeds it input at a fixed
 * 60 Hz. The scene never changes physical state itself: it only reads the
 * simulation, interpolating between the last two steps for smooth visuals.
 */
export class RaceScene extends Phaser.Scene {
  private bridge!: GameBridge;
  private sim!: RaceSimulation;
  private clock!: FixedStepClock;
  private input$!: KeyboardInput;
  private cars = new Map<string, CarSprite>();
  private trails = new Map<string, WheelTrail>();
  private skids!: SkidMarks;
  private particles!: Particles;
  private hudTimer = 0;
  private camX = 0;
  private camY = 0;
  private zoom = ZOOM_SLOW;
  private cleanups: (() => void)[] = [];

  constructor() {
    super({ key: RACE_SCENE_KEY });
  }

  init(data: RaceSceneData): void {
    this.bridge = data.bridge;
  }

  create(): void {
    this.sim = new RaceSimulation(createQuickRaceConfig());
    this.clock = new FixedStepClock(this.sim.config.stepSeconds, 5);
    this.input$ = new KeyboardInput(this);
    this.cars.clear();
    this.trails.clear();
    this.hudTimer = 0;
    this.cleanups = [];

    const { track, vehicle } = this.sim.config;
    drawTrack(this, track, DEPTH.track);
    this.skids = new SkidMarks(this).setDepth(DEPTH.skids);
    this.particles = new Particles(this).setDepth(DEPTH.particles);

    for (const car of this.sim.cars) {
      const sprite = new CarSprite(this, car.color, vehicle, car.isPlayer);
      sprite.setDepth(DEPTH.cars + (car.isPlayer ? 2 : 0));
      this.cars.set(car.id, sprite);
      this.trails.set(car.id, { lx: 0, ly: 0, rx: 0, ry: 0, active: false });
    }

    const cam = this.cameras.main;
    cam.setBackgroundColor(0x1d6f93);
    const player = this.sim.player ?? this.sim.cars[0];
    this.camX = player.state.x;
    this.camY = player.state.y;
    cam.setZoom(this.zoom);
    cam.centerOn(this.camX, this.camY);
    this.renderCars(0);

    // UI commands. Every subscription is removed on shutdown so a restart
    // never leaves duplicate listeners behind.
    this.cleanups.push(
      this.bridge.toGame.on('pause', () => this.pauseRace()),
      this.bridge.toGame.on('resume', () => this.resumeRace()),
      this.bridge.toGame.on('restart', () => this.scene.restart({ bridge: this.bridge })),
    );
    const onBlur = () => this.pauseRace();
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    this.cleanups.push(() => this.game.events.off(Phaser.Core.Events.BLUR, onBlur));
    // SHUTDOWN fires on restart/stop; game.destroy() only fires DESTROY.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.releaseExternalListeners());

    this.sim.startCountdown();
    this.forwardEvents(this.sim.drainEvents());
    this.bridge.toUi.emit('hud', this.sim.getHudSnapshot());
  }

  private pauseRace(): void {
    if (this.sim.pause()) {
      this.input$.setCapture(false);
      this.forwardEvents(this.sim.drainEvents());
      this.bridge.toUi.emit('hud', this.sim.getHudSnapshot());
    }
  }

  private resumeRace(): void {
    if (this.sim.resume()) {
      // Drop wall-clock time spent paused: no catch-up steps, no delta jump.
      this.clock.reset();
      this.input$.resetSteering();
      this.input$.setCapture(true);
      this.forwardEvents(this.sim.drainEvents());
    }
  }

  override update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 0.1);

    if (this.input$.pausePressed()) {
      if (this.sim.phase === 'paused') this.resumeRace();
      else this.pauseRace();
    }
    if (this.input$.recoverPressed()) this.sim.requestRecovery(PLAYER_ID);

    if (isSimulating(this.sim.phase)) {
      const steps = this.clock.advance(deltaMs / 1000);
      for (let i = 0; i < steps && isSimulating(this.sim.phase); i++) {
        this.sim.step(this.input$.sample(this.sim.config.stepSeconds));
        this.spawnStepEffects();
      }
      this.forwardEvents(this.sim.drainEvents());
    } else {
      this.clock.reset();
    }

    const alpha = this.sim.phase === 'paused' ? 1 : this.clock.alpha;
    this.renderCars(alpha);
    this.updateCamera(dt, alpha);
    if (this.sim.phase !== 'paused') this.particles.update(dt);

    this.hudTimer += deltaMs;
    if (this.hudTimer >= HUD_INTERVAL_MS) {
      this.hudTimer = 0;
      this.bridge.toUi.emit('hud', this.sim.getHudSnapshot());
    }
  }

  private forwardEvents(events: SimEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'phase':
          this.input$.setCapture(e.phase === 'countdown' || e.phase === 'racing');
          this.bridge.toUi.emit('phase', e.phase);
          break;
        case 'countdown':
          this.bridge.toUi.emit('countdown', e.value);
          break;
        case 'go':
          this.bridge.toUi.emit('go', undefined);
          break;
        case 'lap':
          if (e.carId === PLAYER_ID) {
            this.bridge.toUi.emit('playerLap', { lapNumber: e.lapNumber, lapTime: e.lapTime });
          }
          break;
        case 'finish':
          if (e.carId === PLAYER_ID) {
            const player = this.sim.player;
            this.bridge.toUi.emit('raceFinished', {
              raceTime: e.totalTime,
              bestLap: player ? bestLapTime(player.lap) : null,
              place: e.place,
              standings: this.sim.getStandings(),
            });
          }
          break;
        case 'impact':
          this.particles.sparks(e.x, e.y, e.strength);
          if (e.carId === PLAYER_ID && e.strength > 140) {
            this.cameras.main.shake(120, clamp(e.strength / 90000, 0.001, 0.006));
          }
          break;
        case 'recovered':
          this.trails.get(e.carId)!.active = false;
          if (e.carId === PLAYER_ID) this.bridge.toUi.emit('recovered', undefined);
          break;
      }
    }
  }

  /** Skid marks, tyre smoke and grass dust derived from the latest step. */
  private spawnStepEffects(): void {
    const { vehicle } = this.sim.config;
    for (const car of this.sim.cars) {
      const s = car.state;
      const speed = Math.hypot(s.vx, s.vy);
      const cos = Math.cos(s.heading);
      const sin = Math.sin(s.heading);
      const back = -vehicle.length * 0.3;
      const half = vehicle.width * 0.42;
      const lx = s.x + cos * back + sin * half;
      const ly = s.y + sin * back - cos * half;
      const rx = s.x + cos * back - sin * half;
      const ry = s.y + sin * back + cos * half;

      const hardBraking = car.lastInput.brake > 0.5 && s.forwardSpeed > 260;
      const handbraking = car.lastInput.handbrake && speed > 90;
      const sliding = car.surface === 'asphalt' && speed > 60 && (s.drifting || handbraking || hardBraking);

      const trail = this.trails.get(car.id)!;
      if (sliding && trail.active) {
        this.skids.add(trail.lx, trail.ly, lx, ly);
        this.skids.add(trail.rx, trail.ry, rx, ry);
        if (Math.random() < 0.35) this.particles.smoke(Math.random() < 0.5 ? lx : rx, Math.random() < 0.5 ? ly : ry, s.vx, s.vy);
      }
      trail.active = sliding;
      trail.lx = lx;
      trail.ly = ly;
      trail.rx = rx;
      trail.ry = ry;

      if (car.surface === 'grass' && speed > 80 && Math.random() < 0.4) {
        this.particles.dust(Math.random() < 0.5 ? lx : rx, Math.random() < 0.5 ? ly : ry, s.vx, s.vy);
      }
    }
  }

  private interpolated(car: CarRuntime, alpha: number): { x: number; y: number; heading: number } {
    return {
      x: lerp(car.prevX, car.state.x, alpha),
      y: lerp(car.prevY, car.state.y, alpha),
      heading: lerpAngle(car.prevHeading, car.state.heading, alpha),
    };
  }

  private renderCars(alpha: number): void {
    const time = this.time.now;
    for (const car of this.sim.cars) {
      const pose = this.interpolated(car, alpha);
      this.cars.get(car.id)?.setPose(pose.x, pose.y, pose.heading, car.ghostTimer > 0, time);
    }
  }

  private updateCamera(dt: number, alpha: number): void {
    const player = this.sim.player ?? this.sim.cars[0];
    const pose = this.interpolated(player, alpha);
    const s = player.state;
    const targetX = pose.x + s.vx * CAMERA_LOOK_AHEAD;
    const targetY = pose.y + s.vy * CAMERA_LOOK_AHEAD;
    const k = 1 - Math.exp(-CAMERA_FOLLOW_RATE * dt);
    this.camX += (targetX - this.camX) * k;
    this.camY += (targetY - this.camY) * k;

    const speedRatio = clamp(Math.hypot(s.vx, s.vy) / this.sim.config.vehicle.topSpeed, 0, 1);
    const targetZoom = lerp(ZOOM_SLOW, ZOOM_FAST, speedRatio);
    this.zoom += (targetZoom - this.zoom) * (1 - Math.exp(-1.5 * dt));

    const cam = this.cameras.main;
    cam.setZoom(this.zoom);
    cam.centerOn(this.camX, this.camY);
  }

  /** Removes listeners on objects that outlive the scene (bridge, game events). Idempotent. */
  private releaseExternalListeners(): void {
    for (const off of this.cleanups) off();
    this.cleanups = [];
  }

  private shutdown(): void {
    this.releaseExternalListeners();
    this.input$.destroy();
    for (const sprite of this.cars.values()) sprite.destroy();
    this.cars.clear();
    this.skids.destroy();
    this.particles.destroy();
  }
}
