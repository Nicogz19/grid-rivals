/** Tunable driving personality for a CPU opponent. */
export interface AiProfile {
  readonly id: 'cautious' | 'balanced' | 'fast';
  readonly label: string;
  /** Fraction of the car's top speed used on straights. */
  readonly topSpeedFactor: number;
  /** Lateral acceleration the AI is willing to use in corners (units/s²). */
  readonly corneringAccel: number;
  /** Deceleration assumed when planning braking points (units/s²). */
  readonly brakingDecel: number;
  /** Look-ahead distance = base + speed * perSpeed. */
  readonly lookAheadBase: number;
  readonly lookAheadPerSpeed: number;
  /** Steering per radian of heading error toward the look-ahead point. */
  readonly steerGain: number;
  /** Preferred lateral offset from the centerline (positive = right). */
  readonly lineOffset: number;
}

export const AI_PROFILES: Readonly<Record<AiProfile['id'], AiProfile>> = {
  cautious: {
    id: 'cautious',
    label: 'Cautious',
    topSpeedFactor: 0.9,
    corneringAccel: 700,
    brakingDecel: 560,
    lookAheadBase: 95,
    lookAheadPerSpeed: 0.24,
    steerGain: 2.4,
    lineOffset: 22,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    topSpeedFactor: 0.94,
    corneringAccel: 780,
    brakingDecel: 620,
    lookAheadBase: 90,
    lookAheadPerSpeed: 0.23,
    steerGain: 2.5,
    lineOffset: -18,
  },
  fast: {
    id: 'fast',
    label: 'Fast',
    topSpeedFactor: 0.97,
    corneringAccel: 850,
    brakingDecel: 680,
    lookAheadBase: 88,
    lookAheadPerSpeed: 0.22,
    steerGain: 2.6,
    lineOffset: 0,
  },
};
