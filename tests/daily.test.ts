import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dailyPrompts } from '../src/daily.ts';
import type { Prompt } from '../src/types.ts';

const bank: Prompt[] = JSON.parse(readFileSync(new URL('../src/data/bank.json', import.meta.url), 'utf8')).prompts;

test('daily prompts are deterministic per date and vary by date', () => {
  const a = dailyPrompts(bank, '2026-12-25', 7).map((p) => p.id);
  assert.equal(a.length, 7);
  assert.deepEqual(a, dailyPrompts(bank, '2026-12-25', 7).map((p) => p.id));
  assert.notDeepEqual(a, dailyPrompts(bank, '2026-12-26', 7).map((p) => p.id));
});
