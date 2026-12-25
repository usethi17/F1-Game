import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/jetbrains-mono/500.css';
import './style.css';
import bankJson from './data/bank.json';
import { addDays, challengeDate, msUntilNextChallenge, streak } from './challenge.ts';
import { dailyPrompts } from './daily.ts';
import { DailyGame, QUESTIONS, type Entry } from './game.ts';
import { loadDaily, saveDaily, type DailyRecord, type KeyValue } from './storage.ts';
import { CHECKPOINTS, TrackView } from './track-view.ts';
import type { Prompt, Tier } from './types.ts';

// Daily questions have many valid answers. Single-answer questions stay in the bank but are not served.
const DAILY_TYPES: Prompt['type'][] = [
  'race_winner_2026', 'pole_2026', 'podium_2026', 'sprint_winner_2026', 'sprint_pole_2026',
  'constructor_champions', 'multi_title_driver', 'standings_2026_top10',
];
const bank = ((bankJson as { prompts: Prompt[] }).prompts).filter((p) => DAILY_TYPES.includes(p.type));
const kv: KeyValue = window.localStorage;
const app = document.getElementById('app')!;
const $ = (id: string) => document.getElementById(id)!;
const pad = (n: number) => String(n).padStart(2, '0');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Racing tier names: rarer answers earn more points, and the timing-screen colours mark them.
const RARITY: Record<Tier, { label: string; cls: string }> = {
  1: { label: 'Points finish', cls: 'r-common' },
  2: { label: 'Overtake', cls: 'r-uncommon' },
  3: { label: 'Fastest lap', cls: 'r-rare' },
};
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, reduced() ? 0 : ms));

const today = challengeDate(Date.now());
const prompts = dailyPrompts(bank, today, QUESTIONS);
// Dev-only preview: ?seed=results fills a finished round so the results screen can be checked.
if (import.meta.env.DEV && new URLSearchParams(location.search).get('seed') === 'results') {
  const samples = ['Kimi Antonelli', 'nobody', 'Lewis Hamilton', 'Max Verstappen', 'Monaco', 'Juan Manuel Fangio', 'Mercedes'];
  const entries: Entry[] = prompts.map((p, i) => {
    const hit = p.answers[0];
    const good = i % 3 !== 1;
    return {
      promptId: p.id,
      submitted: good ? hit.label : samples[i],
      accepted: good ? hit.label : null,
      tier: good ? hit.tier : null,
      points: good ? { 1: 1, 2: 2, 3: 3 }[hit.tier] : 0,
      timedOut: false,
    };
  });
  saveDaily(kv, { date: today, entries, questionStartedAt: Date.now(), finished: true, score: entries.reduce((n, e) => n + e.points, 0) });
}

const saved = loadDaily(kv, today);
const game = new DailyGame(prompts, saved?.questionStartedAt ?? null, saved?.entries ?? []);
let busy = false;

app.innerHTML = `
  <header class="bar">
    <div class="brand">Apex Seven</div>
    <div class="meta"><div id="date">${today}</div><div>Next set in <span id="countdown">--:--:--</span></div></div>
  </header>

  <section id="start">
    <p class="kicker">Daily set · ${QUESTIONS} questions · one answer each</p>
    <h1 class="start-title">Seven laps.<br/>One chance each.</h1>
    <p class="start-copy">Each question has 25 seconds. Answers lock the moment you submit. Results come after question seven.</p>
    <button type="button" id="start-btn" class="start-btn">Start</button>
  </section>

  <section id="play" hidden>
    <div class="qnum"><span id="qnum">01</span><span class="of"> / 07</span></div>
    <div class="segments" id="segments">${'<span></span>'.repeat(QUESTIONS)}</div>
    <div class="track"><svg id="track" viewBox="0 0 380 220" role="img" aria-label="Lap progress: seven checkpoints"></svg></div>
    <div id="question"><p class="prompt" id="prompt"></p></div>
    <form id="guess-form" autocomplete="off">
      <input id="guess" type="text" aria-label="Your answer" placeholder="Your answer" autocapitalize="off" spellcheck="false" />
      <button type="submit" id="submit">Submit</button>
    </form>
    <div id="timer" aria-live="off"></div>
    <div id="status" role="status" aria-live="polite"></div>
  </section>

  <section id="results" hidden>
    <h2><span>Race</span> complete</h2>
    <div class="total"><span class="num" id="total">0</span><span class="lbl">POINTS</span></div>
    <div class="summary">
      <div>Accepted<b id="s-accepted">0/7</b></div>
      <div>Streak<b id="s-streak">0</b></div>
      <div>Best<b id="s-best">0</b></div>
    </div>
    <table class="tower">
      <thead><tr><th>#</th><th>Your answer</th><th>Tier</th><th class="pts">Pts</th></tr></thead>
      <tbody id="tower"></tbody>
    </table>
    <div class="stats"><span>Rarity: <span id="rb"></span></span><span>Played <span id="played">0</span> days</span></div>
    <div class="actions">
      <button class="primary" id="share" type="button">Share result</button>
    </div>
    <p class="note" id="note"></p>
  </section>`;

$('date').textContent = today;
const track = new TrackView($('track') as unknown as SVGSVGElement);

function persist(): void {
  const record: DailyRecord = {
    date: today,
    entries: game.entries,
    questionStartedAt: game.startedAt,
    finished: game.finished,
    score: game.finalScore ?? 0,
  };
  saveDaily(kv, record);
}

function status(msg: string): void {
  $('status').textContent = msg;
}

function renderQuestion(animate: boolean): void {
  const cur = game.current;
  if (!cur) return;
  const i = game.index;
  $('qnum').textContent = pad(i + 1);
  document.querySelectorAll('#segments span').forEach((s, k) => {
    s.className = k < i ? 'done' : k === i ? 'current' : '';
  });
  const p = $('prompt');
  p.textContent = cur.text;
  p.parentElement!.classList.remove('enter');
  if (animate) {
    void p.parentElement!.offsetWidth;
    p.parentElement!.classList.add('enter');
  }
  track.updateCheckpoints(i);
  track.place(i / QUESTIONS);
  const input = $('guess') as HTMLInputElement;
  input.disabled = false;
  $('submit').toggleAttribute('disabled', false);
  input.focus();
}

// Runs after a question is locked or times out. Car moves, then the next question or the results.
// Points for one answer, in racing tier words. The total is shown too, but the matching answer is not.
function describe(entry: Entry): string {
  const total = game.entries.reduce((sum, e) => sum + e.points, 0);
  if (entry.timedOut) return `Time up · total ${total}`;
  if (entry.points === 0) return `+0 · total ${total}`;
  const tier = entry.tier ? RARITY[entry.tier].label : '';
  return `+${entry.points} ${tier} · total ${total}`;
}

async function finishQuestion(label: string): Promise<void> {
  // The label shows points for this answer and the running total. Correct answers stay hidden until the end.
  busy = true;
  const input = $('guess') as HTMLInputElement;
  input.disabled = true;
  $('submit').toggleAttribute('disabled', true);
  status(label);
  persist();
  await track.animateTo(game.index / QUESTIONS, 800);
  await wait(200);
  status('');
  busy = false;
  if (game.finished) {
    showResults();
  } else {
    renderQuestion(true);
  }
}

$('guess-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (busy || game.finished) return;
  const input = $('guess') as HTMLInputElement;
  const res = game.submit(input.value, Date.now());
  if (res.status === 'empty') {
    status('Enter an answer to lock it');
    return;
  }
  if (res.status === 'locked' || res.status === 'timeout') {
    input.value = '';
    void finishQuestion(describe(res.entry));
  }
});

function tick(): void {
  const now = Date.now();
  if (!game.started) {
    $('countdown').textContent = '--:--:--';
    return;
  }
  if (challengeDate(now) !== today) {
    location.reload();
    return;
  }
  $('countdown').textContent = new Date(msUntilNextChallenge(now)).toISOString().slice(11, 19);
  if (game.finished || busy || !game.current) return;
  const secs = Math.ceil(game.remainingMs(now) / 1000);
  const timer = $('timer');
  timer.textContent = `${String(secs).padStart(2, '0')}s`;
  timer.classList.toggle('low', secs <= 5);
  if (game.remainingMs(now) === 0) {
    const entry = game.expire(now);
    void finishQuestion(entry ? describe(entry) : 'Time up');
  }
}

function personalStats(): { streak: number; played: number; best: number } {
  const isFinished = (d: string) => loadDaily(kv, d)?.finished === true;
  let played = 0;
  let best = 0;
  for (let i = 0; i < 365; i++) {
    const r = loadDaily(kv, addDays(today, -i));
    if (r?.finished) {
      played++;
      best = Math.max(best, r.score);
    }
  }
  return { streak: streak(today, isFinished), played, best };
}

function renderResults(animate: boolean): Promise<void> {
  const entries: Entry[] = game.entries;
  const total = entries.reduce((s, e) => s + e.points, 0);
  const accepted = entries.filter((e) => e.points > 0).length;
  const breakdown = { 1: 0, 2: 0, 3: 0 } as Record<Tier, number>;
  for (const e of entries) if (e.tier) breakdown[e.tier]++;
  const stats = personalStats();

  $('play').hidden = true;
  $('results').hidden = false;
  $('s-accepted').textContent = `${accepted}/${QUESTIONS}`;
  $('s-streak').textContent = String(stats.streak);
  $('s-best').textContent = String(stats.best);
  $('played').textContent = String(stats.played);
  $('rb').textContent = `${breakdown[3]} rare · ${breakdown[2]} uncommon · ${breakdown[1]} common`;

  const tower = $('tower');
  tower.innerHTML = entries
    .map((e, i) => {
      const prompt = prompts[i];
      const answer = e.timedOut ? '<span class="miss">No answer, time up</span>' : esc(e.submitted ?? '');
      const accepted = e.accepted ? `<span class="q">Accepted: ${esc(e.accepted)}</span>` : e.timedOut ? '' : '<span class="q">No match</span>';
      const rarity = e.tier ? RARITY[e.tier] : null;
      return `<tr class="row ${rarity && e.tier === 3 ? 'rare' : ''}" data-pts="${e.points}" data-tier="${e.tier ?? ''}">
        <td>${pad(i + 1)}</td>
        <td><span class="ans">${answer}</span>${accepted}<span class="q">${esc(prompt.text)}</span></td>
        <td class="${rarity ? rarity.cls : 'miss'}">${rarity ? rarity.label : '—'}</td>
        <td class="pts">0</td></tr>`;
    })
    .join('');

  $('total').textContent = '0';
  $('note').textContent = '';

  if (!animate) {
    tower.querySelectorAll('tr.row').forEach((r) => {
      r.classList.add('show');
      (r.querySelector('td.pts') as HTMLElement).textContent = r.getAttribute('data-pts') ?? '0';
    });
    $('total').textContent = String(total);
    return Promise.resolve();
  }

  return (async () => {
    await wait(300);
    let running = 0;
    for (const row of Array.from(tower.querySelectorAll<HTMLElement>('tr.row'))) {
      row.classList.add('show');
      await wait(220);
      const pts = Number(row.getAttribute('data-pts'));
      const cell = row.querySelector('td.pts') as HTMLElement;
      for (let v = 0; v <= pts; v++) {
        cell.textContent = String(v);
        if (pts > 0) await wait(120 / Math.max(pts, 1));
      }
      running += pts;
      $('total').textContent = String(running);
    }
    $('total').textContent = String(total);
  })();
}

function showResults(): void {
  void renderResults(true);
  persist();
}

$('share').addEventListener('click', async () => {
  const total = game.entries.reduce((s, e) => s + e.points, 0);
  const accepted = game.entries.filter((e) => e.points > 0).length;
  const text = `Apex Seven ${today}: ${total} pts, ${accepted}/${QUESTIONS} accepted`;
  try {
    await navigator.clipboard.writeText(text);
    $('note').textContent = 'Copied to clipboard.';
  } catch {
    $('note').textContent = text;
  }
});

setInterval(tick, 250);
tick();

// Resume: a finished round shows its results at once. A round in progress continues where it stopped.
// A new visitor sees the start screen first, and the clock starts only on Start.
if (game.finished) {
  $('start').hidden = true;
  $('play').hidden = true;
  void renderResults(false);
  $('results').hidden = false;
  track.updateCheckpoints(CHECKPOINTS);
  track.place(1);
} else if (game.started) {
  $('start').hidden = true;
  renderQuestion(false);
} else {
  $('start').hidden = false;
}

$('start-btn').addEventListener('click', () => {
  game.start(Date.now());
  persist();
  $('start').hidden = true;
  $('play').hidden = false;
  renderQuestion(false);
  tick();
});
