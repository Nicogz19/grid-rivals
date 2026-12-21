/**
 * Converts variable render-frame deltas into a whole number of fixed simulation
 * steps. Frame deltas are clamped (`maxStepsPerFrame`) so a stalled tab or a
 * debugger pause never causes a burst of catch-up steps ("spiral of death").
 */
export class FixedStepClock {
  private accumulator = 0;

  constructor(
    readonly stepSeconds: number = 1 / 60,
    readonly maxStepsPerFrame: number = 5,
  ) {
    if (!(stepSeconds > 0)) throw new Error('stepSeconds must be positive');
  }

  /** Adds frame time and returns how many fixed steps to run now. */
  advance(frameSeconds: number): number {
    const safe = Number.isFinite(frameSeconds) && frameSeconds > 0 ? frameSeconds : 0;
    const maxAccumulated = this.stepSeconds * this.maxStepsPerFrame;
    this.accumulator = Math.min(this.accumulator + safe, maxAccumulated + this.stepSeconds);
    let steps = 0;
    // Small epsilon so 1/60 + 1/60 + 1/60 behaves like 3 steps despite float error.
    while (this.accumulator + 1e-9 >= this.stepSeconds && steps < this.maxStepsPerFrame) {
      this.accumulator -= this.stepSeconds;
      steps++;
    }
    if (steps === this.maxStepsPerFrame) {
      // Drop anything we could not catch up on instead of carrying it over.
      this.accumulator = Math.min(this.accumulator, this.stepSeconds);
    }
    return steps;
  }

  /** Fraction (0..1) of a step left over, for render interpolation. */
  get alpha(): number {
    return Math.min(1, Math.max(0, this.accumulator / this.stepSeconds));
  }

  /** Discards accumulated time, e.g. when resuming from pause. */
  reset(): void {
    this.accumulator = 0;
  }
}
