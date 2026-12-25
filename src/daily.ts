import type { Prompt } from './types.ts';

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Same date gives the same prompts for everyone. At most two prompts of one type per day.
export function dailyPrompts(bank: Prompt[], dateKey: string, count = 7): Prompt[] {
  const rnd = mulberry32(fnv1a(dateKey));
  const shuffled = [...bank];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const perType = new Map<string, number>();
  const out: Prompt[] = [];
  for (const p of shuffled) {
    const n = perType.get(p.type) ?? 0;
    if (n >= 2) continue;
    perType.set(p.type, n + 1);
    out.push(p);
    if (out.length === count) break;
  }
  return out;
}
