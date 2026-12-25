import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Countdown } from '../src/timer.ts';
import { MemoryKV, saveDaily, loadDaily } from '../src/storage.ts';
import { DailyGame, QUESTIONS, SECONDS_PER_QUESTION } from '../src/game.ts';
import { challengeDate, msUntilNextChallenge, addDays, streak } from '../src/challenge.ts';
import { dailyPrompts } from '../src/daily.ts';
import type { Prompt } from '../src/types.ts';

const bank: Prompt[] = JSON.parse(readFileSync(new URL('../src/data/bank.json', import.meta.url), 'utf8')).prompts;
const pick = (id: string) => bank.find((p) => p.id === id)!;
const sevenPrompts = () => dailyPrompts(bank, '2026-12-25', QUESTIONS);
const ALL_WRONG = 'Not a real driver';

test('countdown expires after its duration', () => {
  const c = new Countdown(25_000);
  c.start(1000);
  assert.equal(c.remainingMs(6000), 20_000);
  assert.equal(c.expired(26_000), true);
});

test('one submission per question locks and hides correctness', () => {
  const g = new DailyGame([pick('champion_year-2026'), ...sevenPrompts().slice(0, 6)], 0);
  const r = g.submit('Antonelli', 1000);
  assert.equal(r.status, 'locked');
  assert.equal(g.index, 1, 'advances immediately after submit');
  assert.equal(g.finalScore, null, 'no score mid-round');
});

test('wrong answers lock too and score zero', () => {
  const g = new DailyGame(sevenPrompts(), 0);
  const r = g.submit(ALL_WRONG, 1000);
  assert.equal(r.status, 'locked');
  assert.equal(r.status === 'locked' && r.entry.accepted, null);
  assert.equal(r.status === 'locked' && r.entry.points, 0);
});

test('empty and whitespace-only submissions are rejected without advancing', () => {
  const g = new DailyGame(sevenPrompts(), 0);
  assert.equal(g.submit('   ', 1000).status, 'empty');
  assert.equal(g.index, 0);
});

test('whitespace is trimmed and collapsed before matching', () => {
  const g = new DailyGame([pick('champion_year-2026'), ...sevenPrompts().slice(0, 6)], 0);
  const r = g.submit('   Kimi    Antonelli  ', 1000);
  assert.equal(r.status === 'locked' && r.entry.submitted, 'Kimi Antonelli');
  assert.equal(r.status === 'locked' && r.entry.accepted, 'Kimi Antonelli');
});

test('a submission after the timer runs out is recorded as a timeout', () => {
  const g = new DailyGame(sevenPrompts(), 0);
  const r = g.submit('Antonelli', SECONDS_PER_QUESTION * 1000 + 1);
  assert.equal(r.status, 'timeout');
  assert.equal(g.index, 1);
});

test('full round reveals a score only after question seven', () => {
  const prompts = [pick('champion_year-2026'), ...sevenPrompts().slice(0, 6)];
  const g = new DailyGame(prompts, 0);
  g.submit('Antonelli', 0);
  for (let i = 1; i < QUESTIONS; i++) g.submit(ALL_WRONG, i);
  assert.equal(g.finished, true);
  assert.equal(g.submit('again', 99).status, 'closed');
  assert.equal(g.finalScore, 3); // one-title champion is rare, so 3 points
});

test('resuming a stored round keeps its entries and timer start', () => {
  const prompts = sevenPrompts();
  const first = new DailyGame(prompts, 0);
  first.submit(ALL_WRONG, 5000);
  const resumed = new DailyGame(prompts, first.startedAt, first.entries);
  assert.equal(resumed.index, 1);
  assert.equal(resumed.remainingMs(5000), SECONDS_PER_QUESTION * 1000);
});

test('storage round-trips a daily record', () => {
  const kv = new MemoryKV();
  assert.equal(loadDaily(kv, '2026-12-25'), null);
  saveDaily(kv, { date: '2026-12-25', entries: [], questionStartedAt: 5, finished: false, score: 0 });
  assert.equal(loadDaily(kv, '2026-12-25')?.questionStartedAt, 5);
});

test('challenge date is UTC and rolls over at UTC midnight', () => {
  const justBefore = Date.UTC(2026, 11, 25, 23, 59, 59);
  assert.equal(challengeDate(justBefore), '2026-12-25');
  assert.equal(challengeDate(justBefore + 1000), '2026-12-26');
  assert.equal(msUntilNextChallenge(justBefore), 1000);
});

test('addDays crosses month and year boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('streak counts finished days and tolerates an unfinished today', () => {
  const done = new Set(['2026-12-23', '2026-12-24', '2026-12-25']);
  assert.equal(streak('2026-12-25', (d) => done.has(d)), 3);
  assert.equal(streak('2026-12-26', (d) => done.has(d)), 3);
  assert.equal(streak('2026-12-27', (d) => done.has(d)), 0);
});

test('loadDaily ignores records saved in an older shape', () => {
  const kv = new MemoryKV();
  kv.setItem('f1quiz:daily:2026-12-24', JSON.stringify({ date: '2026-12-24', points: 9, found: {}, finished: true }));
  assert.equal(loadDaily(kv, '2026-12-24'), null);
  kv.setItem('f1quiz:daily:2026-12-23', 'not json');
  assert.equal(loadDaily(kv, '2026-12-23'), null);
});
