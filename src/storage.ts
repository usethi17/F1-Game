import type { Entry } from './game.ts';

// Minimal key-value interface, so localStorage and an in-memory store both fit.
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface DailyRecord {
  date: string;
  entries: Entry[];
  questionStartedAt: number;
  finished: boolean;
  score: number;
}

const keyFor = (date: string) => `f1quiz:daily:${date}`;

export function saveDaily(kv: KeyValue, record: DailyRecord): void {
  kv.setItem(keyFor(record.date), JSON.stringify(record));
}

export function loadDaily(kv: KeyValue, date: string): DailyRecord | null {
  const raw = kv.getItem(keyFor(date));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DailyRecord;
  } catch {
    return null;
  }
}

export class MemoryKV implements KeyValue {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}
