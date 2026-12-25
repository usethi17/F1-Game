import type { Tier } from './types.ts';

export const POINTS: Record<Tier, number> = { 1: 1, 2: 2, 3: 3 };

// Fewer titles means a rarer answer, which scores more.
export function titleTier(titles: number): Tier {
  if (titles <= 1) return 3;
  if (titles <= 3) return 2;
  return 1;
}
