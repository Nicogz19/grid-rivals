import { AiDriver, type AiNeighbour } from './ai/aiController';
import { AI_PROFILES, type AiProfile } from './ai/aiProfiles';
import { resolveCarPair, resolveWallContact, type CollisionTuning } from './physics/collision';
import {
  NEUTRAL_INPUT,
  createVehicleState,
  haltVehicle,
  speedOf,
  stepVehicle,
  type DriveInput,
  type VehicleState,
} from './physics/vehicle';
import { SPEED_TO_KMH, SURFACES, type SurfaceKind, type VehicleConfig } from './physics/vehicleConfig';
import { bestLapTime, createLapState, orderedGates, updateLapState, type LapState } from './race/lapTracker';
import { raceProgress, recoveryLapDistance } from './race/progress';
import { assertTransition, isSimulating, type RacePhase } from './race/racePhase';
import { computeStandings } from './race/standings';
import { projectOnTrack, surfaceAt } from './track/projection';
import { pointAtDistance } from './track/trackGeometry';
import type { Gate, Track, TrackProjection } from './track/trackTypes';

export interface ParticipantConfig {
  readonly id: string;
  readonly name: string;
  /** 0xRRGGBB body colour. */
  readonly color: number;
  readonly isPlayer: boolean;
  /** Required for CPU cars. */
  readonly ai?: AiProfile;
}

export interface RaceTimingConfig {
  readonly countdownSeconds: number;
  /** Seconds a recovered car is held in place (the recovery penalty). */
  readonly recoveryFreezeSeconds: number;
  /** Seconds a recovered car ignores car-to-car contact. */
  readonly recoveryGhostSeconds: number;
  /** Seconds a CPU car may be (nearly) stationary before auto-recovery. */
  readonly aiStuckSeconds: number;
  /** Seconds a CPU car may fail to make progress before auto-recovery. */
  readonly aiNoProgressSeconds: number;
  /** Seconds the player may be pinned while pressing a pedal before auto-recovery. */
  readonly playerStuckSeconds: number;
}

export const DEFAULT_TIMING: RaceTimingConfig = {
  countdownSeconds: 3,
  recoveryFreezeSeconds: 1,
  recoveryGhostSeconds: 2,
  aiStuckSeconds: 2.5,
  aiNoProgressSeconds: 6,
  playerStuckSeconds: 4,
};

export interface RaceConfig {
  readonly track: Track;
  readonly laps: number;
  readonly vehicle: VehicleConfig;
  /** In grid order: index 0 starts on pole. */
  readonly participants: readonly ParticipantConfig[];
  readonly stepSeconds: number;
  readonly timing: RaceTimingConfig;
  readonly collision: CollisionTuning;
}

/** Runtime state of one car. Read-only outside the simulation. */
export interface CarRuntime {
  readonly id: string;
  readonly name: string;
  readonly color: number;
  readonly isPlayer: boolean;
  readonly gridIndex: number;
  readonly state: VehicleState;
  /** Pose at the start of the last step, for render interpolation. */
  prevX: number;
  prevY: number;
  prevHeading: number;
  lap: LapState;
  projection: TrackProjection;
  surface: SurfaceKind;
  progress: number;
  position: number;
  finishOrder: number | null;
  recoveryTimer: number;
  ghostTimer: number;
  stuckTimer: number;
  noProgressTimer: number;
  progressMark: number;
  wrongWayTimer: number;
  lastInput: DriveInput;
  readonly driver: AiDriver | null;
}

export type SimEvent =
  | { type: 'phase'; phase: RacePhase }
  | { type: 'countdown'; value: number }
  | { type: 'go' }
  | { type: 'lap'; carId: string; lapNumber: number; lapTime: number }
  | { type: 'finish'; carId: string; place: number; totalTime: number }
  | { type: 'impact'; carId: string; x: number; y: number; strength: number; withCar: boolean }
  | { type: 'recovered'; carId: string };

export interface StandingRow {
  readonly id: string;
  readonly name: string;
  readonly color: number;
  readonly isPlayer: boolean;
  readonly position: number;
  readonly lapsCompleted: number;
  readonly finished: boolean;
  readonly finishTime: number | null;
  readonly bestLap: number | null;
  readonly lapTimes: readonly number[];
}

/** Coarse snapshot for the React HUD (sent a few times per second, not per tick). */
export interface HudSnapshot {
  readonly phase: RacePhase;
  /** Whole seconds left in the countdown (3, 2, 1), or null. */
  readonly countdown: number | null;
  /** Player's race clock (frozen once the player finishes). */
  readonly raceTime: number;
  readonly currentLap: number;
  readonly totalLaps: number;
  readonly position: number;
  readonly carCount: number;
  readonly speedKmh: number;
  readonly lastLap: number | null;
  readonly bestLap: number | null;
  readonly currentLapTime: number;
  readonly wrongWay: boolean;
  readonly recovering: boolean;
  readonly offTrack: boolean;
  readonly playerFinished: boolean;
  readonly standings: readonly StandingRow[];
  /** Coarse car positions for the minimap. */
  readonly cars: readonly { readonly id: string; readonly x: number; readonly y: number; readonly color: number; readonly isPlayer: boolean }[];
}

const IMPACT_EVENT_THRESHOLD = 60;
const AUTOPILOT_PROFILE = AI_PROFILES.cautious;

/**
 * The single authoritative race simulation. Framework independent and fully
 * deterministic: it only advances through `step()`, one fixed timestep at a time,
 * and uses no wall-clock time or randomness.
 */
export class RaceSimulation {
  readonly config: RaceConfig;
  readonly cars: readonly CarRuntime[];
  private readonly gates: readonly Gate[];
  private _phase: RacePhase = 'preRace';
  private resumePhase: RacePhase = 'countdown';
  private countdownRemaining: number;
  private _raceTime = 0;
  private _stepCount = 0;
  private finishCounter = 0;
  private events: SimEvent[] = [];
  private lastCountdownValue = -1;
  /** Drivers used for the player's car once it has finished (cool-down lap). */
  private readonly autopilots = new Map<string, AiDriver>();

  constructor(config: RaceConfig) {
    if (config.participants.length > config.track.grid.length) {
      throw new Error('More participants than grid slots');
    }
    if (config.participants.filter((p) => p.isPlayer).length > 1) {
      throw new Error('At most one player car is supported');
    }
    this.config = config;
    this.gates = orderedGates(config.track);
    this.countdownRemaining = config.timing.countdownSeconds;
    this.cars = config.participants.map((p, i) => this.createCar(p, i));
    this.updateStandings();
  }

  private createCar(p: ParticipantConfig, gridIndex: number): CarRuntime {
    const slot = this.config.track.grid[gridIndex];
    const state = createVehicleState(slot.x, slot.y, slot.heading);
    const projection = projectOnTrack(this.config.track, slot.x, slot.y);
    const lap = createLapState();
    if (!p.isPlayer && !p.ai) throw new Error(`CPU car ${p.id} needs an AI profile`);
    return {
      id: p.id,
      name: p.name,
      color: p.color,
      isPlayer: p.isPlayer,
      gridIndex,
      state,
      prevX: slot.x,
      prevY: slot.y,
      prevHeading: slot.heading,
      lap,
      projection,
      surface: surfaceAt(this.config.track, projection.lateral),
      progress: raceProgress(this.config.track, lap, projection.distance),
      position: gridIndex + 1,
      finishOrder: null,
      recoveryTimer: 0,
      ghostTimer: 0,
      stuckTimer: 0,
      noProgressTimer: 0,
      progressMark: 0,
      wrongWayTimer: 0,
      lastInput: { ...NEUTRAL_INPUT },
      driver: p.ai ? new AiDriver(p.ai, this.config.vehicle) : null,
    };
  }

  get phase(): RacePhase {
    return this._phase;
  }

  /** Simulation time since GO, in seconds. */
  get raceTime(): number {
    return this._raceTime;
  }

  get stepCount(): number {
    return this._stepCount;
  }

  get player(): CarRuntime | undefined {
    return this.cars.find((c) => c.isPlayer);
  }

  /** Returns and clears the events produced since the last call. */
  drainEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  private setPhase(next: RacePhase): void {
    this._phase = assertTransition(this._phase, next);
    this.events.push({ type: 'phase', phase: next });
  }

  startCountdown(): void {
    this.setPhase('countdown');
  }

  pause(): boolean {
    if (this._phase !== 'countdown' && this._phase !== 'racing') return false;
    this.resumePhase = this._phase;
    this.setPhase('paused');
    return true;
  }

  resume(): boolean {
    if (this._phase !== 'paused') return false;
    this.setPhase(this.resumePhase);
    return true;
  }

  /** Player-requested recovery (R key). Returns false when not allowed right now. */
  requestRecovery(carId: string): boolean {
    const car = this.cars.find((c) => c.id === carId);
    if (!car || this._phase !== 'racing' || car.lap.finished || car.recoveryTimer > 0) return false;
    this.recoverCar(car);
    return true;
  }

  /** Advances exactly one fixed step. Does nothing in preRace/paused/menu. */
  step(playerInput: DriveInput = NEUTRAL_INPUT): void {
    if (!isSimulating(this._phase)) return;
    const dt = this.config.stepSeconds;
    this._stepCount++;

    for (const car of this.cars) {
      car.prevX = car.state.x;
      car.prevY = car.state.y;
      car.prevHeading = car.state.heading;
    }

    if (this._phase === 'countdown') {
      this.stepCountdown(dt);
      return;
    }

    this._raceTime += dt;
    this.stepCars(playerInput, dt);
    this.resolveCollisions();
    this.updateTrackState(dt);
    this.updateStandings();

    const player = this.player;
    const allFinished = this.cars.every((c) => c.lap.finished);
    if (this._phase === 'racing' && ((player && player.lap.finished) || (!player && allFinished))) {
      this.setPhase('finished');
    }
  }

  private stepCountdown(dt: number): void {
    this.countdownRemaining -= dt;
    const value = Math.ceil(this.countdownRemaining - 1e-9);
    if (value !== this.lastCountdownValue && value > 0) {
      this.lastCountdownValue = value;
      this.events.push({ type: 'countdown', value });
    }
    if (this.countdownRemaining <= 1e-9) {
      this.countdownRemaining = 0;
      this.setPhase('racing');
      this.events.push({ type: 'go' });
    }
  }

  private stepCars(playerInput: DriveInput, dt: number): void {
    const { track, vehicle } = this.config;
    for (const car of this.cars) {
      let input: DriveInput;
      if (car.recoveryTimer > 0) {
        car.recoveryTimer = Math.max(0, car.recoveryTimer - dt);
        input = NEUTRAL_INPUT;
      } else if (car.isPlayer && !car.lap.finished) {
        input = playerInput;
      } else {
        // CPU cars, and the player's car on its cool-down lap after finishing.
        const driver = car.driver ?? this.autopilotFor(car);
        input = driver.computeInput(car.state, car.projection, track, this.neighboursOf(car), dt);
      }
      car.ghostTimer = Math.max(0, car.ghostTimer - dt);
      car.lastInput = input;
      stepVehicle(car.state, input, vehicle, SURFACES[car.surface], dt);
    }
  }

  private autopilotFor(car: CarRuntime): AiDriver {
    let driver = this.autopilots.get(car.id);
    if (!driver) {
      driver = new AiDriver(AUTOPILOT_PROFILE, this.config.vehicle);
      this.autopilots.set(car.id, driver);
    }
    return driver;
  }

  private neighboursOf(car: CarRuntime): AiNeighbour[] {
    const out: AiNeighbour[] = [];
    for (const other of this.cars) {
      if (other === car || other.ghostTimer > 0) continue;
      out.push({
        distance: other.projection.distance,
        lateral: other.projection.lateral,
        speed: Math.max(0, other.state.forwardSpeed),
      });
    }
    return out;
  }

  private resolveCollisions(): void {
    const { vehicle, collision, track } = this.config;
    const radius = vehicle.collisionRadius;

    for (let i = 0; i < this.cars.length; i++) {
      const a = this.cars[i];
      if (a.ghostTimer > 0) continue;
      for (let j = i + 1; j < this.cars.length; j++) {
        const b = this.cars[j];
        if (b.ghostTimer > 0) continue;
        const impact = resolveCarPair(a.state, b.state, radius, collision);
        if (impact > IMPACT_EVENT_THRESHOLD) {
          const x = (a.state.x + b.state.x) / 2;
          const y = (a.state.y + b.state.y) / 2;
          this.events.push({ type: 'impact', carId: a.id, x, y, strength: impact, withCar: true });
          this.events.push({ type: 'impact', carId: b.id, x, y, strength: impact, withCar: true });
        }
      }
    }

    const limit = track.barrierOffset - radius;
    for (const car of this.cars) {
      const s = car.state;
      const proj = projectOnTrack(track, s.x, s.y, car.projection.segmentIndex);
      const off = Math.abs(proj.lateral);
      if (off > limit) {
        const dx = proj.closestX - s.x;
        const dy = proj.closestY - s.y;
        const len = Math.hypot(dx, dy) || 1;
        const impact = resolveWallContact(s, { x: dx / len, y: dy / len }, off - limit, collision);
        if (impact > IMPACT_EVENT_THRESHOLD) {
          this.events.push({
            type: 'impact',
            carId: car.id,
            x: s.x - (dx / len) * radius,
            y: s.y - (dy / len) * radius,
            strength: impact,
            withCar: false,
          });
        }
      }
    }
  }

  private updateTrackState(dt: number): void {
    const { track, laps, timing } = this.config;
    for (const car of this.cars) {
      const s = car.state;
      car.projection = projectOnTrack(track, s.x, s.y, car.projection.segmentIndex);
      car.surface = surfaceAt(track, car.projection.lateral);

      const lapEvents = updateLapState(car.lap, this.gates, car.prevX, car.prevY, s.x, s.y, this._raceTime, laps);
      for (const e of lapEvents) {
        if (e.type === 'lap') {
          this.events.push({ type: 'lap', carId: car.id, lapNumber: e.lapNumber, lapTime: e.lapTime });
        } else if (e.type === 'finished') {
          car.finishOrder = ++this.finishCounter;
          this.events.push({ type: 'finish', carId: car.id, place: car.finishOrder, totalTime: e.totalTime });
        }
      }
      car.progress = raceProgress(track, car.lap, car.projection.distance);

      // Wrong-way detection (HUD hint and AI recovery trigger).
      const headingDot = Math.cos(s.heading) * car.projection.tx + Math.sin(s.heading) * car.projection.ty;
      const movingBackwardsAlongTrack = s.vx * car.projection.tx + s.vy * car.projection.ty < -40;
      car.wrongWayTimer = headingDot < -0.3 && movingBackwardsAlongTrack ? car.wrongWayTimer + dt : 0;

      if (car.lap.finished || car.recoveryTimer > 0) {
        car.stuckTimer = 0;
        car.noProgressTimer = 0;
        car.progressMark = car.progress;
        continue;
      }

      const speed = speedOf(s);
      const isAiControlled = !car.isPlayer;
      if (isAiControlled) {
        car.stuckTimer = speed < 25 ? car.stuckTimer + dt : 0;
        if (car.progress > car.progressMark + 120) {
          car.progressMark = car.progress;
          car.noProgressTimer = 0;
        } else {
          car.noProgressTimer += dt;
        }
        if (
          car.stuckTimer > timing.aiStuckSeconds ||
          car.noProgressTimer > timing.aiNoProgressSeconds ||
          car.wrongWayTimer > 2
        ) {
          this.recoverCar(car);
        }
      } else {
        const pressing = car.lastInput.throttle > 0 || car.lastInput.brake > 0;
        car.stuckTimer = pressing && speed < 15 ? car.stuckTimer + dt : 0;
        if (car.stuckTimer > timing.playerStuckSeconds) this.recoverCar(car);
      }
    }
  }

  /**
   * Places a car back on the centerline at (or slightly behind) its legal
   * position, facing the driving direction, stopped and briefly frozen. The
   * placement never moves the car ahead of its legal progress, and lap gates
   * are not evaluated for the teleport itself.
   */
  private recoverCar(car: CarRuntime): void {
    const { track, timing } = this.config;
    const distance = recoveryLapDistance(track, car.lap, car.projection.distance);
    const p = pointAtDistance(track, distance);
    const s = car.state;
    s.x = p.x;
    s.y = p.y;
    s.heading = Math.atan2(p.ty, p.tx);
    haltVehicle(s);
    car.prevX = s.x;
    car.prevY = s.y;
    car.prevHeading = s.heading;
    car.projection = projectOnTrack(track, s.x, s.y);
    car.surface = surfaceAt(track, car.projection.lateral);
    car.progress = raceProgress(track, car.lap, car.projection.distance);
    car.progressMark = car.progress;
    car.recoveryTimer = timing.recoveryFreezeSeconds;
    car.ghostTimer = timing.recoveryGhostSeconds;
    car.stuckTimer = 0;
    car.noProgressTimer = 0;
    car.wrongWayTimer = 0;
    this.events.push({ type: 'recovered', carId: car.id });
  }

  private updateStandings(): void {
    const order = computeStandings(
      this.cars.map((c) => ({ id: c.id, progress: c.progress, finishOrder: c.finishOrder, gridIndex: c.gridIndex })),
    );
    for (const car of this.cars) car.position = order.indexOf(car.id) + 1;
  }

  /** Standings in race order. */
  getStandings(): StandingRow[] {
    return [...this.cars]
      .sort((a, b) => a.position - b.position)
      .map((c) => ({
        id: c.id,
        name: c.name,
        color: c.color,
        isPlayer: c.isPlayer,
        position: c.position,
        lapsCompleted: c.lap.lapsCompleted,
        finished: c.lap.finished,
        finishTime: c.lap.finishTime,
        bestLap: bestLapTime(c.lap),
        lapTimes: [...c.lap.lapTimes],
      }));
  }

  getHudSnapshot(): HudSnapshot {
    const player = this.player ?? this.cars[0];
    const lap = player.lap;
    const raceTime = lap.finishTime ?? this._raceTime;
    const completedTime = lap.lapTimes.reduce((a, b) => a + b, 0);
    const countdown =
      this._phase === 'countdown' || (this._phase === 'paused' && this.resumePhase === 'countdown')
        ? Math.max(1, Math.ceil(this.countdownRemaining - 1e-9))
        : null;
    return {
      phase: this._phase,
      countdown,
      raceTime,
      currentLap: Math.min(this.config.laps, lap.lapsCompleted + 1),
      totalLaps: this.config.laps,
      position: player.position,
      carCount: this.cars.length,
      speedKmh: Math.round(speedOf(player.state) * SPEED_TO_KMH),
      lastLap: lap.lapTimes.length > 0 ? lap.lapTimes[lap.lapTimes.length - 1] : null,
      bestLap: bestLapTime(lap),
      currentLapTime: lap.finished ? 0 : Math.max(0, raceTime - completedTime),
      wrongWay: player.wrongWayTimer > 0.75,
      recovering: player.recoveryTimer > 0,
      offTrack: player.surface === 'grass',
      playerFinished: lap.finished,
      standings: this.getStandings(),
      cars: this.cars.map((c) => ({ id: c.id, x: c.state.x, y: c.state.y, color: c.color, isPlayer: c.isPlayer })),
    };
  }
}

