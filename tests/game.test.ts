import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalize, levenshtein } from '../src/normalize.ts';
import { matchAnswer } from '../src/matcher.ts';
import { titleTier } from '../src/rarity.ts';
import type { Prompt } from '../src/types.ts';

const bank: Prompt[] = JSON.parse(readFileSync(new URL('../src/data/bank.json', import.meta.url), 'utf8')).prompts;
const byId = (id: string): Prompt => {
  const p = bank.find((x) => x.id === id);
  assert.ok(p, `missing prompt ${id}`);
  return p;
};

test('normalize and levenshtein', () => {
  assert.equal(normalize('Nico Hülkenberg!'), 'nico hulkenberg');
  assert.equal(levenshtein('verstappen', 'verstapen'), 1);
});

test('champion prompts cover 1950 to 2026', () => {
  assert.equal(bank.filter((p) => p.type === 'champion_year').length, 77);
});

test('ranged rows are expanded correctly', () => {
  assert.equal(byId('champion_year-1952').answers[0].label, 'Alberto Ascari');
  assert.equal(byId('champion_year-1953').answers[0].label, 'Alberto Ascari');
  assert.equal(byId('champion_year-2004').answers[0].label, 'Michael Schumacher');
});

test('multi-title thresholds use the file title counts', () => {
  const fivePlus = byId('multi_title_driver-5').answers.map((a) => a.label).sort();
  assert.deepEqual(fivePlus, ['Juan Manuel Fangio', 'Lewis Hamilton', 'Michael Schumacher']);
  assert.ok(!byId('multi_title_driver-3').answers.some((a) => a.label === 'Fernando Alonso'));
});

test('matching: full name, surname, typo, and no match', () => {
  const answers = byId('champion_year-2026').answers;
  assert.equal(matchAnswer('Kimi Antonelli', answers)?.label, 'Kimi Antonelli');
  assert.equal(matchAnswer('antonelli', answers)?.label, 'Kimi Antonelli');
  assert.equal(matchAnswer('Antonelly', answers)?.label, 'Kimi Antonelli');
  assert.equal(matchAnswer('Lewis', answers), null);
});

test('title tiers', () => {
  assert.equal(titleTier(1), 3);
  assert.equal(titleTier(2), 2);
  assert.equal(titleTier(7), 1);
});

test('2026 race winners and poles come from the verified table, with rarer answers scoring more', () => {
  const winners = byId('race_winner_2026').answers;
  assert.equal(winners.length, 6);
  assert.equal(winners.find((a) => a.label === 'Kimi Antonelli')?.tier, 1); // 10 wins, common
  assert.equal(winners.find((a) => a.label === 'Lewis Hamilton')?.tier, 3); // 1 win, rare
  const poles = byId('pole_2026').answers;
  assert.equal(poles.length, 7);
  assert.equal(poles.find((a) => a.label === 'Pierre Gasly')?.tier, 3); // first pole, rare
  assert.equal(poles.find((a) => a.label === 'Kimi Antonelli')?.tier, 1); // 7 poles, common
});
