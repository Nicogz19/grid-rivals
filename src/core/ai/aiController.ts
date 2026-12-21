import { approach, clamp, mod, wrapAngle } from '../../shared/math';
import type { DriveInput, VehicleState } from '../physics/vehicle';
import type { VehicleConfig } from '../physics/vehicleConfig';
import { pointAtDistance, sampleIndexAt } from '../track/trackGeometry';
import type { Track, TrackProjection } from '../track/trackTypes';
import type { AiProfile } from './aiProfiles';

/** Curvature below this is treated as straight (avoids division blow-ups). */
const MIN_CURVATURE = 1e-4;
/** Extra distance scanned beyond the stopping distance. */
const SCAN_MARGIN = 160;

/**
 * Speed the AI wants to be doing *now* so that it can still brake down to the
 * corner speed of every point within its braking horizon:
 *   v_target = min_d sqrt(v_corner(d)² + 2·decel·d)
 * where v_corner = sqrt(corneringAccel / |curvature|).
 */
export function targetSpeedAt(
  track: Track,
  distance: number,
  currentSpeed: number,
  profile: AiProfile,
  vehicle: VehicleConfig,
): number {
  const cap = vehicle.topSpeed * profile.topSpeedFactor;
  const horizon = (currentSpeed * currentSpeed) / (2 * profile.brakingDecel) + SCAN_MARGIN;
  const n = track.samples.length;
  const startIndex = sampleIndexAt(track, distance);
  const steps = Math.min(n, Math.ceil(horizon / track.spacing) + 1);
  let target = cap;
  for (let k = 0; k < steps; k++) {
    const sample = track.samples[(startIndex + k) % n];
    const ahead = Math.max(0, mod(sample.distance - distance, track.length));
    const curvature = Math.max(MIN_CURVATURE, Math.abs(sample.curvature));
    const cornerSpeed = Math.min(cap, Math.sqrt(profile.corneringAccel / curvature));
    const allowed = Math.sqrt(cornerSpeed * cornerSpeed + 2 * profile.brakingDecel * ahead);
    if (allowed < target) target = allowed;
  }
  return target;
}

/** What the AI knows about another car, in track coordinates. */
export interface AiNeighbour {
  readonly distance: number;
  readonly lateral: number;
  readonly speed: number;
}

/** Stateful per-car driver: keeps a smoothed racing-line offset to avoid twitching. */
export class AiDriver {
  private laneOffset: number;

  constructor(
    readonly profile: AiProfile,
    private readonly vehicle: VehicleConfig,
  ) {
    this.laneOffset = profile.lineOffset;
  }

  computeInput(
    car: VehicleState,
    projection: TrackProjection,
    track: Track,
    neighbours: readonly AiNeighbour[],
    dt: number,
  ): DriveInput {
    const speed = Math.max(0, car.forwardSpeed);
    const { profile } = this;

    // --- Simple traffic handling: ease off and pick a side behind slower cars.
    let desiredOffset = profile.lineOffset;
    let trafficCap = Infinity;
    const laneLimit = track.halfWidth - this.vehicle.width;
    for (const other of neighbours) {
      const ahead = mod(other.distance - projection.distance, track.length);
      if (ahead <= 0 || ahead > 140) continue;
      const lateralGap = other.lateral - projection.lateral;
      if (Math.abs(lateralGap) > this.vehicle.width * 2.2) continue;
      if (other.speed < speed + 15) {
        // Pass on whichever side has more room.
        const side = other.lateral > 0 ? -1 : 1;
        desiredOffset = clamp(other.lateral + side * this.vehicle.width * 2.6, -laneLimit, laneLimit);
        if (ahead < 70) trafficCap = Math.min(trafficCap, other.speed + 10);
      }
    }
    this.laneOffset = approach(this.laneOffset, desiredOffset, 60 * dt);

    // --- Steering: pure pursuit toward a look-ahead point on the offset line.
    const lookAhead = profile.lookAheadBase + speed * profile.lookAheadPerSpeed;
    const target = pointAtDistance(track, projection.distance + lookAhead);
    const tx = target.x - target.ty * this.laneOffset;
    const ty = target.y + target.tx * this.laneOffset;
    const desiredHeading = Math.atan2(ty - car.y, tx - car.x);
    const headingError = wrapAngle(desiredHeading - car.heading);
    const steer = clamp(headingError * profile.steerGain, -1, 1);

    // --- Speed: brake early for upcoming curvature.
    const cornerTarget = targetSpeedAt(track, projection.distance, speed, profile, this.vehicle);
    // Big heading error (spun, or recovering) → slow down so it can turn back.
    const alignment = Math.cos(clamp(headingError, -Math.PI / 2, Math.PI / 2));
    const desired = Math.min(cornerTarget, trafficCap, Math.max(140, cornerTarget * alignment));

    const diff = desired - speed;
    let throttle = 0;
    let brake = 0;
    if (diff > 0) {
      throttle = clamp(0.35 + diff / 60, 0, 1);
    } else if (diff < -18) {
      brake = clamp(-diff / 120, 0.15, 1);
    } else {
      throttle = 0.25; // hold speed
    }
    return { throttle, brake, steer, handbrake: false };
  }
}
