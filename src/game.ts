import { matchAnswer } from './matcher.ts';
import { POINTS } from './rarity.ts';
import { Countdown } from './timer.ts';
import type { Prompt, Tier } from './types.ts';

export const QUESTIONS = 7;
export const SECONDS_PER_QUESTION = 25;

// One locked record per question. Correctness and points stay hidden until the round ends.
export interface Entry {
  promptId: string;
  submitted: string | null; // null when the timer ran out
  accepted: string | null; // label of the matched answer, or null if nothing matched
  tier: Tier | null;
  points: number;
  timedOut: boolean;
}

export type SubmitResult =
  | { status: 'locked'; entry: Entry }
  | { status: 'timeout'; entry: Entry }
  | { status: 'empty' }
  | { status: 'closed' };

export class DailyGame {
  readonly prompts: Prompt[];
  readonly entries: Entry[];
  private timer: Countdown;

  // entries and questionStartedAt come from storage when a round is resumed,
  // so refreshing the page cannot reset the timer or replay a question.
  // questionStartedAt is null until the player presses Start. The clock does not run before that.
  constructor(prompts: Prompt[], questionStartedAt: number | null, entries: Entry[] = []) {
    if (prompts.length !== QUESTIONS) throw new Error(`expected ${QUESTIONS} prompts`);
    this.prompts = prompts;
    this.entries = [...entries];
    this.timer = new Countdown(SECONDS_PER_QUESTION * 1000);
    if (questionStartedAt !== null) this.timer.start(questionStartedAt);
  }

  get started(): boolean {
    return this.timer.startedAt !== null;
  }

  start(now: number): void {
    if (this.started) return;
    this.timer.start(now);
  }

  get index(): number {
    return this.entries.length;
  }

  get finished(): boolean {
    return this.entries.length >= QUESTIONS;
  }

  get current(): Prompt | null {
    return this.finished ? null : this.prompts[this.index];
  }

  get startedAt(): number {
    return this.timer.startedAt ?? 0;
  }

  remainingMs(now: number): number {
    return this.timer.remainingMs(now);
  }

  submit(text: string, now: number): SubmitResult {
    const prompt = this.current;
    if (!prompt) return { status: 'closed' };
    if (this.timer.expired(now)) {
      const entry = this.push(prompt, null, now, true);
      return { status: 'timeout', entry };
    }
    const trimmed = text.trim().replace(/\s+/g, ' ');
    if (!trimmed) return { status: 'empty' };
    const entry = this.push(prompt, trimmed, now, false);
    return { status: 'locked', entry };
  }

  // Call this when the timer runs out with no submission.
  expire(now: number): Entry | null {
    const prompt = this.current;
    if (!prompt || !this.timer.expired(now)) return null;
    return this.push(prompt, null, now, true);
  }

  // Score is only exposed once the round is complete.
  get finalScore(): number | null {
    return this.finished ? this.entries.reduce((sum, e) => sum + e.points, 0) : null;
  }

  private push(prompt: Prompt, submitted: string | null, now: number, timedOut: boolean): Entry {
    const hit = submitted === null ? null : matchAnswer(submitted, prompt.answers);
    const entry: Entry = {
      promptId: prompt.id,
      submitted,
      accepted: hit?.label ?? null,
      tier: hit?.tier ?? null,
      points: hit ? POINTS[hit.tier] : 0,
      timedOut,
    };
    this.entries.push(entry);
    if (!this.finished) this.timer = new Countdown(SECONDS_PER_QUESTION * 1000);
    this.timer.start(now);
    return entry;
  }
}
