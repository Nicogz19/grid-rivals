import type { Vec2 } from '../../shared/math';

/** Authoring data for a circuit. Everything else is derived by `buildTrack`. */
export interface TrackDefinition {
  readonly id: string;
  readonly name: string;
  /** Closed loop of control points, in driving order. Point 0 is the start/finish line. */
  readonly controlPoints: readonly Vec2[];
  /** Asphalt width (units). */
  readonly roadWidth: number;
  /** Grass run-off between the asphalt edge and the barrier, on each side. */
  readonly runoffWidth: number;
  /** Distance between resampled centerline points. */
  readonly sampleSpacing: number;
  /** Checkpoint positions as fractions (0..1, strictly increasing) of the lap length. */
  readonly checkpointFractions: readonly number[];
  /** Starting grid: distance behind the start line of the first slot, row gap and lateral offset. */
  readonly grid: {
    readonly firstSlotBack: number;
    readonly slotGap: number;
    readonly lateralOffset: number;
    readonly slots: number;
  };
}

/** One uniformly spaced point on the centerline. */
export interface TrackSample {
  readonly x: number;
  readonly y: number;
  /** Unit tangent (driving direction). */
  readonly tx: number;
  readonly ty: number;
  /** Unit normal pointing to the driver's right. */
  readonly nx: number;
  readonly ny: number;
  /** Distance along the centerline from the start line. */
  readonly distance: number;
  /** Signed curvature (1/units), smoothed. Positive = turning right. */
  readonly curvature: number;
}

export type GateKind = 'checkpoint' | 'finish';

/** A line across the full drivable width that must be crossed in the driving direction. */
export interface Gate {
  /** 0..3 for checkpoints; the finish line uses index = checkpoint count. */
  readonly index: number;
  readonly kind: GateKind;
  readonly distance: number;
  readonly x: number;
  readonly y: number;
  readonly tx: number;
  readonly ty: number;
  readonly nx: number;
  readonly ny: number;
  /** Half of the gate length, measured along the normal. Spans barrier to barrier. */
  readonly halfLength: number;
}

export interface GridSlot {
  readonly x: number;
  readonly y: number;
  readonly heading: number;
  /** Track distance (wrapped) of the slot. */
  readonly distance: number;
}

export interface Track {
  readonly id: string;
  readonly name: string;
  readonly roadWidth: number;
  readonly halfWidth: number;
  readonly runoffWidth: number;
  /** Lateral distance from the centerline to the barrier. */
  readonly barrierOffset: number;
  readonly length: number;
  readonly spacing: number;
  readonly samples: readonly TrackSample[];
  readonly checkpoints: readonly Gate[];
  readonly finish: Gate;
  readonly grid: readonly GridSlot[];
  readonly bounds: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number };
}

/** Result of projecting a world point onto the centerline. */
export interface TrackProjection {
  /** Index of the sample that starts the closest segment. */
  readonly segmentIndex: number;
  /** Distance along the lap, in [0, length). */
  readonly distance: number;
  /** Signed lateral offset; positive = right of the driving direction. */
  readonly lateral: number;
  /** Closest point on the centerline. */
  readonly closestX: number;
  readonly closestY: number;
  /** Unit tangent of the closest segment. */
  readonly tx: number;
  readonly ty: number;
}
