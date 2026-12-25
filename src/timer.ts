// Countdown for one prompt. Time is passed in, so it can be tested without a clock.
export class Countdown {
  readonly durationMs: number;
  startedAt: number | null = null;

  constructor(durationMs: number) {
    this.durationMs = durationMs;
  }

  start(now: number): void {
    this.startedAt = now;
  }

  remainingMs(now: number): number {
    if (this.startedAt === null) return this.durationMs;
    return Math.max(0, this.durationMs - (now - this.startedAt));
  }

  expired(now: number): boolean {
    return this.startedAt !== null && this.remainingMs(now) === 0;
  }
}
