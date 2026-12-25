import { levenshtein, normalize } from './normalize.ts';
import type { Answer } from './types.ts';

// Exact alias match first. A single one-letter typo is allowed for names of 6+ letters.
export function matchAnswer(guess: string, answers: Answer[]): Answer | null {
  const g = normalize(guess);
  if (!g) return null;
  const exact = answers.filter((a) => a.aliases.some((al) => normalize(al) === g));
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;
  if (g.length < 5) return null;
  const fuzzy = answers.filter((a) =>
    a.aliases.some((al) => {
      const n = normalize(al);
      return n.length >= 6 && levenshtein(g, n) <= 1;
    }),
  );
  return fuzzy.length === 1 ? fuzzy[0] : null;
}
