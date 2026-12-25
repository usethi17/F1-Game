// The challenge date is UTC, so every player moves to the next set at the same moment.
export function challengeDate(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function msUntilNextChallenge(now: number): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - now;
}

export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// Consecutive finished days, counting back from today. An unfinished today does not break the streak.
export function streak(today: string, isFinished: (date: string) => boolean): number {
  let count = 0;
  let date = today;
  if (!isFinished(today)) date = addDays(today, -1);
  while (isFinished(date)) {
    count++;
    date = addDays(date, -1);
  }
  return count;
}
