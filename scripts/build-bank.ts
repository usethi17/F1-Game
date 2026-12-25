import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { normalize } from '../src/normalize.ts';
import { titleTier } from '../src/rarity.ts';
import type { Answer, Prompt, Tier } from '../src/types.ts';

const [, , kbPath, outPath] = process.argv;
if (!kbPath || !outPath) throw new Error('usage: build-bank.ts <kb_tables.json> <out.json>');
const kb = JSON.parse(readFileSync(kbPath, 'utf8'));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = (heading: string): any => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = kb.tables.find((x: any) => (x.heading ?? '').startsWith(heading));
  if (!t) throw new Error(`missing table: ${heading}`);
  return t;
};
const clean = (s: string): string => s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const stripNotes = (s: string): string => clean(s.replace(/\s*\([^)]*\)/g, ''));

function yearsOf(cell: string): number[] {
  const m = cell.match(/^(\d{4})(?:–(\d{2,4}))?$/);
  if (!m) throw new Error(`bad year cell: ${cell}`);
  const start = Number(m[1]);
  if (!m[2]) return [start];
  const end = m[2].length === 2 ? Math.floor(start / 100) * 100 + Number(m[2]) : Number(m[2]);
  const out: number[] = [];
  for (let y = start; y <= end; y++) out.push(y);
  return out;
}

// ---- Champions (1950-2026) ----
type Champ = { year: number; driver: string; ctor: string | null };
const champs: Champ[] = [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
for (const r of table('World Champions').rows as Record<string, string>[]) {
  const dCell = clean(r["Drivers' champion (team)"]);
  const years = yearsOf(clean(r['Year']));
  const times = dCell.match(/×(\d+)/);
  if (times && Number(times[1]) !== years.length) throw new Error(`count mismatch: ${dCell}`);
  const driver = stripNotes(dCell.replace(/×\d+/, ''));
  const cCell = clean(r["Constructors'"]);
  const ctor = cCell === '—' ? null : cCell.replace(/×\d+/, '').trim();
  for (const year of years) champs.push({ year, driver, ctor });
}
const fullDriverNames = [...new Set(champs.map((c) => c.driver).filter((n) => n.includes(' ')))];
const fixName = (n: string) =>
  n.includes(' ') ? n : (fullDriverNames.find((f) => f.split(' ').pop() === n) ?? n);
for (const c of champs) c.driver = fixName(c.driver);

const driverTitles = new Map<string, number>();
const ctorTitles = new Map<string, number>();
for (const c of champs) {
  driverTitles.set(c.driver, (driverTitles.get(c.driver) ?? 0) + 1);
  if (c.ctor) ctorTitles.set(c.ctor, (ctorTitles.get(c.ctor) ?? 0) + 1);
}

// ---- 2026 grid and standings ----
const grid = table('Driver reference').rows.map((r: Record<string, string>) => ({
  name: clean(r['Driver']),
  team: stripNotes(clean(r['2026 team'])),
}));
const standings = table("Final Drivers' Championship")
  .rows.map((r: Record<string, string>) => ({ pos: Number(r['Pos']), name: stripNotes(clean(r['Driver'])) }))
  .filter((s: { pos: number }) => s.pos <= 10);

// ---- Circuits (2026 calendar) ----
const circuits: string[] = [
  ...new Set<string>(table('Every Grand Prix of 2026').rows.map((r: Record<string, string>) => clean(r['Circuit']))),
];

// ---- 2027 rules ----
const ruleRows = table('Approved 2027 changes').rows as Record<string, string>[];
const ruleNum = (area: string): number => {
  const r = ruleRows.find((x) => x['Area'] === area);
  if (!r) throw new Error(`missing rule: ${area}`);
  return Number(clean(r['2027']).match(/\d+/)![0]);
};

// ---- Aliases ----
const allNames = new Set<string>([
  ...champs.map((c) => c.driver),
  ...standings.map((s: { name: string }) => s.name),
  ...grid.map((g: { name: string }) => g.name),
]);
const surnameCount = new Map<string, number>();
for (const n of allNames) {
  const s = normalize(n).split(' ').pop()!;
  surnameCount.set(s, (surnameCount.get(s) ?? 0) + 1);
}
function driverAliases(name: string): string[] {
  const full = normalize(name);
  const sur = full.split(' ').pop()!;
  return surnameCount.get(sur) === 1 && sur !== full ? [full, sur] : [full];
}
const tierForPos = (pos: number): Tier => (pos <= 3 ? 1 : pos <= 7 ? 2 : 3);

const EXTRA: Record<string, string[]> = {
  'Albert Park': ['australia'],
  Shanghai: ['china'],
  Suzuka: ['japan'],
  'Gilles Villeneuve': ['montreal', 'canada'],
  Barcelona: ['barcelona', 'catalunya', 'montmelo'],
  'Red Bull Ring': ['austria', 'spielberg'],
  Silverstone: ['britain'],
  Spa: ['spa', 'belgium'],
  Hungaroring: ['hungary', 'budapest'],
  Zandvoort: ['netherlands'],
  Monza: ['italy'],
  Baku: ['azerbaijan'],
  Sepang: ['malaysia'],
  'Marina Bay': ['singapore'],
  COTA: ['united states', 'usa'],
  Hermanos: ['mexico city', 'mexico'],
  Interlagos: ['sao paulo', 'brazil'],
  'Las Vegas': ['vegas'],
  Lusail: ['qatar'],
  'Yas Marina': ['abu dhabi'],
};
const stripPrefix = (s: string) => s.replace(/^(Circuit de |Circuit |Autodrome )/, '');

// ---- Build prompts ----
const prompts: Prompt[] = [];
const src = 'World Champions table';

for (const c of champs) {
  prompts.push({
    id: `champion_year-${c.year}`,
    type: 'champion_year',
    text: `Who won the drivers' championship in ${c.year}?`,
    single: true,
    source: src,
    answers: [
      {
        key: normalize(c.driver),
        label: c.driver,
        aliases: driverAliases(c.driver),
        tier: titleTier(driverTitles.get(c.driver)!),
      },
    ],
  });
}

for (const c of champs) {
  if (!c.ctor) continue;
  prompts.push({
    id: `constructor_year-${c.year}`,
    type: 'constructor_year',
    text: `Which team won the constructors' championship in ${c.year}?`,
    single: true,
    source: src,
    answers: [
      {
        key: normalize(c.ctor),
        label: c.ctor,
        aliases: [normalize(c.ctor)],
        tier: titleTier(ctorTitles.get(c.ctor)!),
      },
    ],
  });
}

for (const t of [1, 2, 3, 5]) {
  const answers: Answer[] = [...driverTitles.entries()]
    .filter(([, n]) => n >= t)
    .map(([name, n]) => ({
      key: normalize(name),
      label: name,
      aliases: driverAliases(name),
      tier: titleTier(n),
    }));
  prompts.push({
    id: `multi_title_driver-${t}`,
    type: 'multi_title_driver',
    text: `Name a driver who won the drivers' championship at least ${t} times.`,
    single: false,
    source: src,
    answers,
  });
}

for (const team of [...new Set(grid.map((g: { team: string }) => g.team))]) {
  const drivers = grid.filter((g: { team: string }) => g.team === team);
  prompts.push({
    id: `team_2026_driver-${team}`,
    type: 'team_2026_driver',
    text: `Name a driver who raced for ${team} in 2026.`,
    single: false,
    source: 'Driver reference table',
    answers: drivers.map((d: { name: string }) => ({
      key: normalize(d.name),
      label: d.name,
      aliases: driverAliases(d.name),
      tier: 2 as Tier,
    })),
  });
}

prompts.push({
  id: 'standings_2026_top10',
  type: 'standings_2026_top10',
  text: "Name a driver who finished in the top 10 of the 2026 drivers' standings.",
  single: false,
  source: "Final Drivers' Championship table",
  answers: standings.map((s: { name: string; pos: number }) => ({
    key: normalize(s.name),
    label: s.name,
    aliases: driverAliases(s.name),
    tier: tierForPos(s.pos),
  })),
});

prompts.push({
  id: 'circuit_host_2026',
  type: 'circuit_host_2026',
  text: 'Name a circuit that hosted a round of the 2026 season.',
  single: false,
  source: 'Every Grand Prix of 2026 table',
  answers: circuits.map((label) => {
    const pieces = label.split(/,\s*/);
    const extras = Object.entries(EXTRA)
      .filter(([k]) => label.includes(k))
      .flatMap(([, v]) => v);
    const aliases = [...new Set([label, ...pieces, ...pieces.map(stripPrefix), ...extras].map(normalize))];
    return { key: normalize(label), label, aliases, tier: 2 as Tier };
  }),
});

const rule = (id: string, text: string, area: string, unit: string, extra: string[] = []) => {
  const n = ruleNum(area);
  prompts.push({
    id,
    type: 'rule_2027_number',
    text,
    single: true,
    source: 'Approved 2027 changes table',
    answers: [
      {
        key: String(n),
        label: `${n} ${unit}`,
        aliases: [...new Set([String(n), `${n} ${unit}`, ...extra].map(normalize))],
        tier: 3,
      },
    ],
  });
};
rule('rule_2027-race-distance', 'What is the 2027 race distance in km?', 'Race distance', 'km');
rule('rule_2027-ice-power', 'What is the maximum ICE power allowed in 2027, in kW?', 'ICE max power', 'kW');
rule('rule_2027-testing-days', 'How many days of pre-season testing does 2027 allow?', 'Pre-season testing', 'days', ['four']);


// ---- Multi-answer questions from the 2026 results (verified tables) ----
// Many names are valid. Each name's tier depends on how often it happened, so rarer answers score more.
const fullByLast = new Map<string, string>();
for (const g of grid) fullByLast.set(normalize(g.name).split(' ').pop()!, g.name);
const toFull = (cell: string): string => {
  const n = stripNotes(clean(cell));
  if (n.includes(' ')) return n;
  const f = fullByLast.get(normalize(n));
  if (!f) throw new Error(`cannot expand name: ${n}`);
  return f;
};
const countTier = (n: number): Tier => (n <= 1 ? 3 : n <= 3 ? 2 : 1);

function multiAnswer(id: string, type: Prompt['type'], text: string, source: string, names: string[]): void {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  prompts.push({
    id,
    type,
    text,
    single: false,
    source,
    answers: [...counts.entries()].map(([name, n]) => ({
      key: normalize(name),
      label: name,
      aliases: driverAliases(name),
      tier: countTier(n),
    })),
  });
}

const gp = table('Every Grand Prix of 2026').rows as Record<string, string>[];
const gpSource = 'Every Grand Prix of 2026 table';
multiAnswer('race_winner_2026', 'race_winner_2026', 'Name a driver who won a race in the 2026 season.', gpSource, gp.map((r) => toFull(r['Winner'])));
multiAnswer('pole_2026', 'pole_2026', 'Name a driver who took pole position at a 2026 race.', gpSource, gp.map((r) => toFull(r['Pole'])));
multiAnswer(
  'podium_2026',
  'podium_2026',
  'Name a driver who finished on the podium at a 2026 race.',
  gpSource,
  gp.flatMap((r) => [toFull(r['Winner']), ...clean(r['Podium P2 / P3']).split(' / ').map(toFull)]),
);
const sprints = table('2026 Sprints').rows as Record<string, string>[];
multiAnswer('sprint_winner_2026', 'sprint_winner_2026', 'Name a driver who won a sprint race in 2026.', '2026 Sprints table', sprints.map((r) => toFull(r['Sprint winner'])));
multiAnswer('sprint_pole_2026', 'sprint_pole_2026', 'Name a driver who took sprint pole in 2026.', '2026 Sprints table', sprints.map((r) => toFull(r['Sprint pole'])));

const ctorCounts = new Map<string, number>();
for (const c of champs) if (c.ctor) ctorCounts.set(c.ctor, (ctorTitles.get(c.ctor) ?? 0));
prompts.push({
  id: 'constructor_champions',
  type: 'constructor_champions',
  text: "Name a team that has won the constructors' championship.",
  single: false,
  source: src,
  answers: [...ctorTitles.entries()].map(([name, n]) => ({
    key: normalize(name),
    label: name,
    aliases: [normalize(name)],
    tier: titleTier(n),
  })),
});

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify({ version: 1, source: kb.source, prompts }, null, 2), 'utf8');

const counts: Record<string, number> = {};
for (const p of prompts) counts[p.type] = (counts[p.type] ?? 0) + 1;
console.log(JSON.stringify({ total: prompts.length, counts }, null, 2));
