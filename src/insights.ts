import type { AppData, Drill, Game, Player, Scout, Settings } from './types';
import { season, summarize, fourFactors, addLine, emptyLine, type Line, type GameSummary } from './stats';
import { zoneOf } from './components/Charts';

/**
 * Rule-based scouting/analytics insights.
 * Benchmarks are approximate norms for high school varsity basketball (32-minute games, no shot clock).
 * They are deliberately round numbers: the point is "well above / well below typical", not precision.
 */

export type Tone = 'good' | 'bad' | 'info';
export interface Gauge {
  value: number;
  bench: number;
  min: number;
  max: number;
  higherBetter: boolean;
  fmt: (v: number) => string;
}
export interface Insight {
  id: string;
  tone: Tone;
  area: string;
  title: string;
  detail: string;
  gauge?: Gauge;
  drills?: string[]; // drill names to suggest
  weight: number; // sort key: bigger = more important
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const one = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

interface Metric {
  key: string;
  area: string;
  value: number;
  sample: number; // attempts / possessions backing it
  minSample: number;
  avg: number;
  good: number;
  poor: number;
  higherBetter: boolean;
  fmt: (v: number) => string;
  range: [number, number];
  good_t: (v: string, b: string) => [string, string];
  bad_t: (v: string, b: string) => [string, string];
  drills: string[];
}

function rate(m: Metric): { tone: Tone; strength: number } | null {
  if (m.sample < m.minSample || !isFinite(m.value)) return null;
  const better = (a: number, b: number) => (m.higherBetter ? a >= b : a <= b);
  const span = Math.abs(m.good - m.avg) || 0.01;
  const dist = (m.higherBetter ? m.value - m.avg : m.avg - m.value) / span; // +1 = at "good"
  if (better(m.value, m.good)) return { tone: 'good', strength: 2 + dist };
  if (!better(m.value, m.poor)) return { tone: 'bad', strength: 2 - dist };
  if (dist >= 0.35) return { tone: 'good', strength: dist };
  if (dist <= -0.35) return { tone: 'bad', strength: -dist };
  return null;
}

// ---------------- Team profile ----------------
export interface TeamProfile {
  games: number;
  team: Line;
  opp: GameSummary['opp'];
  poss: number;
  efg: number;
  tp: number;
  ft: number;
  tov: number;
  oreb: number;
  dreb: number;
  ast: number;
  ftr: number;
  oppEfg: number;
  opp3: number;
  forced: number; // opponent turnovers per possession
  pfPg: number;
  rim: { m: number; a: number };
  mid: { m: number; a: number };
  three: { m: number; a: number };
  qMargin: number[];
  close: { w: number; l: number };
  ppg: number;
  oppg: number;
}

export function teamProfile(games: Game[], s: Settings, onlyLast?: number): TeamProfile {
  const sea = season(games, s);
  let results = sea.results.filter((r) => r.sum.hasEvents);
  if (onlyLast) results = results.slice(-onlyLast);
  const team = results.reduce((a, r) => addLine(a, r.sum.team), emptyLine());
  const opp = results.reduce(
    (a, r) => {
      (Object.keys(a) as (keyof typeof a)[]).forEach((k) => (a[k] += r.sum.opp[k]));
      return a;
    },
    { pts: 0, fgMiss: 0, to: 0, pf: 0, fta: 0, ftm: 0, m2: 0, a2: 0, m3: 0, a3: 0 },
  );
  const ff = fourFactors(team);
  const rim = { m: 0, a: 0 }, mid = { m: 0, a: 0 }, three = { m: 0, a: 0 };
  results.forEach((r) =>
    r.sum.shots.forEach((sh) => {
      if (sh.x == null || sh.y == null) return;
      const z = zoneOf(sh.x, sh.y, sh.value);
      const b = z === 'At the rim' ? rim : z.includes('3') ? three : mid;
      b.a++;
      if (sh.made) b.m++;
    }),
  );
  const n = results.length || 1;
  const qMargin = Array.from({ length: s.periods }, (_, i) => results.reduce((a, r) => a + ((r.sum.byPeriod.us[i] || 0) - (r.sum.byPeriod.them[i] || 0)), 0) / n);
  const close = { w: 0, l: 0 };
  sea.results.forEach((r) => {
    if (Math.abs(r.sum.us - r.sum.them) <= 5) r.win ? close.w++ : close.l++;
  });
  const oppFga = opp.a2 + opp.a3;
  return {
    games: results.length,
    team,
    opp,
    poss: ff.poss,
    efg: ff.efg,
    tp: team.tpa ? team.tpm / team.tpa : NaN,
    ft: team.fta ? team.ftm / team.fta : NaN,
    tov: ff.tov,
    oreb: ff.orebPct,
    dreb: opp.fgMiss ? Math.min(1, team.dreb / opp.fgMiss) : NaN,
    ast: team.fgm ? team.ast / team.fgm : NaN,
    ftr: team.fga ? team.fta / team.fga : NaN,
    oppEfg: oppFga ? (opp.m2 + 1.5 * opp.m3) / oppFga : NaN,
    opp3: opp.a3 ? opp.m3 / opp.a3 : NaN,
    forced: ff.poss ? opp.to / ff.poss : NaN,
    pfPg: team.pf / n,
    rim, mid, three,
    qMargin,
    close,
    ppg: results.reduce((a, r) => a + r.sum.us, 0) / n,
    oppg: results.reduce((a, r) => a + r.sum.them, 0) / n,
  };
}

function teamMetrics(p: TeamProfile): Metric[] {
  const g = p.games;
  return [
    {
      key: 'efg', area: 'Shooting', value: p.efg, sample: p.team.fga, minSample: 40, avg: 0.46, good: 0.5, poor: 0.43, higherBetter: true, fmt: pct, range: [0.3, 0.65],
      good_t: (v, b) => ['Efficient shooting', `Effective FG% of ${v} (typical varsity is about ${b}). Shot selection and finishing are paying off.`],
      bad_t: (v, b) => ['Shot quality', `Effective FG% of ${v} vs about ${b} typical. Look at shot selection (see the zones below) and finishing reps.`],
      drills: ['Form Shooting', 'Mikan Series', 'Shootaround Rotation'],
    },
    {
      key: 'tp', area: 'Shooting', value: p.tp, sample: p.team.tpa, minSample: 25, avg: 0.31, good: 0.35, poor: 0.28, higherBetter: true, fmt: pct, range: [0.15, 0.5],
      good_t: (v, b) => ['Three-point shooting', `Hitting ${v} from three (typical ~${b}). Keep spacing for the shooters and hunt catch-and-shoot looks.`],
      bad_t: (v, b) => ['Three-point shooting', `Only ${v} from three (typical ~${b}). Either get better looks (drive and kick) or take fewer and attack the paint.`],
      drills: ['Beat the Pro', 'Shootaround Rotation', 'Shell Closeouts'],
    },
    {
      key: 'ft', area: 'Free throws', value: p.ft, sample: p.team.fta, minSample: 20, avg: 0.64, good: 0.7, poor: 0.6, higherBetter: true, fmt: pct, range: [0.4, 0.9],
      good_t: (v, b) => ['Free-throw shooting', `${v} at the line (typical ~${b}). That's points you can count on late in close games.`],
      bad_t: (v, b) => ['Free-throw shooting', `${v} at the line (typical ~${b}). At ${one(p.team.fta / Math.max(g, 1))} attempts a game, every 10% is about ${one((p.team.fta / Math.max(g, 1)) * 0.1)} points.`],
      drills: ['Free Throws Under Fatigue'],
    },
    {
      key: 'tov', area: 'Ball security', value: p.tov, sample: p.poss, minSample: 80, avg: 0.2, good: 0.16, poor: 0.23, higherBetter: false, fmt: pct, range: [0.08, 0.32],
      good_t: (v, b) => ['Taking care of the ball', `Turning it over on only ${v} of possessions (typical ~${b}). More shots than the other team every night.`],
      bad_t: (v, b) => ['Turnovers', `Turning it over on ${v} of possessions (typical ~${b}), about ${one(p.team.to / Math.max(g, 1))} a game. Each one is a trip with no shot.`],
      drills: ['Two-Ball Dribbling', 'Partner Passing', 'Press Break Install'],
    },
    {
      key: 'oreb', area: 'Rebounding', value: p.oreb, sample: p.team.fga - p.team.fgm, minSample: 40, avg: 0.28, good: 0.33, poor: 0.24, higherBetter: true, fmt: pct, range: [0.1, 0.45],
      good_t: (v, b) => ['Offensive rebounding', `Getting back ${v} of our misses (typical ~${b}). Second chances are a real weapon.`],
      bad_t: (v, b) => ['Offensive rebounding', `Only ${v} of our misses come back to us (typical ~${b}). Send more bodies to the glass.`],
      drills: ['Shark Rebounding', 'Box-Out Battle'],
    },
    {
      key: 'dreb', area: 'Rebounding', value: p.dreb, sample: p.opp.fgMiss, minSample: 40, avg: 0.67, good: 0.72, poor: 0.62, higherBetter: true, fmt: pct, range: [0.45, 0.9],
      good_t: (v, b) => ['Finishing defensive possessions', `Grabbing ${v} of their misses (typical ~${b}). One shot and done.`],
      bad_t: (v, b) => ['Defensive rebounding', `Only ${v} of their misses end with our rebound (typical ~${b}). Too many second chances given up.`],
      drills: ['Box-Out Battle', 'Shark Rebounding'],
    },
    {
      key: 'ast', area: 'Ball movement', value: p.ast, sample: p.team.fgm, minSample: 30, avg: 0.48, good: 0.55, poor: 0.4, higherBetter: true, fmt: pct, range: [0.2, 0.75],
      good_t: (v, b) => ['Unselfish offense', `${v} of baskets are assisted (typical ~${b}). The ball is moving.`],
      bad_t: (v, b) => ['Ball movement', `Only ${v} of baskets are assisted (typical ~${b}). A lot of one-on-one; more ball and player movement will open better shots.`],
      drills: ['5-Out Motion Install', 'Ball-Screen Reads'],
    },
    {
      key: 'ftr', area: 'Attacking', value: p.ftr, sample: p.team.fga, minSample: 40, avg: 0.25, good: 0.32, poor: 0.2, higherBetter: true, fmt: pct, range: [0.05, 0.5],
      good_t: (v, b) => ['Getting to the line', `${v} free-throw attempts per shot (typical ~${b}). We're attacking the rim and drawing fouls.`],
      bad_t: (v, b) => ['Getting to the line', `Only ${v} free-throw attempts per shot (typical ~${b}). Attack closeouts and go downhill.`],
      drills: ['Ball-Screen Reads', 'Mikan Series'],
    },
    {
      key: 'oppEfg', area: 'Defense', value: p.oppEfg, sample: p.opp.a2 + p.opp.a3, minSample: 40, avg: 0.46, good: 0.42, poor: 0.5, higherBetter: false, fmt: pct, range: [0.3, 0.65],
      good_t: (v, b) => ['Shot defense', `Opponents' effective FG% is only ${v} (typical ~${b}). Contests and help are working.`],
      bad_t: (v, b) => ['Shot defense', `Opponents shoot an effective ${v} (typical ~${b}). Work closeouts and help-side position.`],
      drills: ['Shell Drill', 'Shell Closeouts'],
    },
    {
      key: 'opp3', area: 'Defense', value: p.opp3, sample: p.opp.a3, minSample: 25, avg: 0.31, good: 0.27, poor: 0.35, higherBetter: false, fmt: pct, range: [0.15, 0.5],
      good_t: (v, b) => ['Running teams off the line', `Opponents hit only ${v} of their threes against us (typical ~${b}).`],
      bad_t: (v, b) => ['Three-point defense', `Opponents hit ${v} of their threes against us (typical ~${b}). Late closeouts or helping off shooters.`],
      drills: ['Shell Closeouts', 'Shell Drill'],
    },
    {
      key: 'forced', area: 'Defense', value: p.forced, sample: p.poss, minSample: 80, avg: 0.19, good: 0.23, poor: 0.15, higherBetter: true, fmt: pct, range: [0.08, 0.32],
      good_t: (v, b) => ['Forcing turnovers', `Opponents turn it over on ${v} of possessions (typical ~${b}). Our pressure creates easy points.`],
      bad_t: (v, b) => ['Forcing turnovers', `Opponents turn it over on only ${v} of possessions (typical ~${b}). Add ball pressure and jump passing lanes.`],
      drills: ['Zig-Zag', '11-Man Break'],
    },
    {
      key: 'pf', area: 'Discipline', value: p.pfPg, sample: g * 20, minSample: 60, avg: 15, good: 12.5, poor: 18, higherBetter: false, fmt: one, range: [6, 26],
      good_t: (v, b) => ['Defending without fouling', `${v} fouls a game (typical ~${b}). Keeps opponents off the line and our players on the floor.`],
      bad_t: (v, b) => ['Fouling', `${v} fouls a game (typical ~${b}). That puts opponents in the bonus early in quarters.`],
      drills: ['Zig-Zag', 'Shell Drill'],
    },
    {
      key: 'rim', area: 'Finishing', value: p.rim.a ? p.rim.m / p.rim.a : NaN, sample: p.rim.a, minSample: 25, avg: 0.55, good: 0.62, poor: 0.5, higherBetter: true, fmt: pct, range: [0.3, 0.8],
      good_t: (v, b) => ['Finishing at the rim', `${v} at the rim (typical ~${b}).`],
      bad_t: (v, b) => ['Finishing at the rim', `Only ${v} at the rim (typical ~${b}). Those are the best shots in basketball; finish through contact.`],
      drills: ['Mikan Series', 'Form Shooting'],
    },
  ];
}

export function teamInsights(data: AppData): { insights: Insight[]; profile: TeamProfile } {
  const p = teamProfile(data.games, data.settings);
  const out: Insight[] = [];
  if (p.games === 0) return { insights: [], profile: p };
  for (const m of teamMetrics(p)) {
    const r = rate(m);
    if (!r) continue;
    const [title, detail] = r.tone === 'good' ? m.good_t(m.fmt(m.value), m.fmt(m.avg)) : m.bad_t(m.fmt(m.value), m.fmt(m.avg));
    out.push({
      id: m.key, tone: r.tone, area: m.area, title, detail, weight: r.strength,
      gauge: { value: m.value, bench: m.avg, min: m.range[0], max: m.range[1], higherBetter: m.higherBetter, fmt: m.fmt },
      drills: r.tone === 'bad' ? m.drills : undefined,
    });
  }

  // Shot diet: mid-range heavy offense
  const fgaTot = p.rim.a + p.mid.a + p.three.a;
  if (fgaTot >= 60) {
    const midShare = p.mid.a / fgaTot;
    const midPts = p.mid.a ? (2 * p.mid.m) / p.mid.a : 0;
    const threePts = p.three.a ? (3 * p.three.m) / p.three.a : 0;
    if (midShare > 0.33 && midPts < threePts) {
      out.push({ id: 'diet', tone: 'bad', area: 'Shot selection', title: 'Too many mid-range shots', detail: `${pct(midShare)} of charted shots are mid-range at ${midPts.toFixed(2)} points per shot, while our threes return ${threePts.toFixed(2)}. Turn long twos into threes or drives.`, weight: 1.6, drills: ['5-Out Motion Install', 'Ball-Screen Reads'] });
    }
  }

  // Quarters
  const names = (i: number) => (data.settings.periods === 2 ? `the ${i ? 'second' : 'first'} half` : `the ${['1st', '2nd', '3rd', '4th'][i]} quarter`);
  const worst = p.qMargin.reduce((a, v, i) => (v < p.qMargin[a] ? i : a), 0);
  const best = p.qMargin.reduce((a, v, i) => (v > p.qMargin[a] ? i : a), 0);
  if (p.games >= 3 && p.qMargin[worst] <= -1.5) {
    const third = worst === Math.floor(data.settings.periods / 2);
    out.push({
      id: 'qworst', tone: 'bad', area: 'Game flow', title: `Losing ${names(worst)}`,
      detail: `We're outscored by ${one(-p.qMargin[worst])} points a game in ${names(worst)}. ${third ? 'Coming out of halftime flat: script the first 3 possessions and start with energy.' : worst === data.settings.periods - 1 ? 'Late-game execution and legs: work late-game situations and free throws under fatigue.' : 'Look at rotations and who is on the floor in that stretch.'}`,
      weight: 1.2 + Math.abs(p.qMargin[worst]) / 3,
      drills: worst === data.settings.periods - 1 ? ['Late-Game Situations', 'Free Throws Under Fatigue'] : ['Controlled Scrimmage'],
    });
  }
  if (p.games >= 3 && p.qMargin[best] >= 2) {
    out.push({ id: 'qbest', tone: 'good', area: 'Game flow', title: `Owning ${names(best)}`, detail: `We win ${names(best)} by ${one(p.qMargin[best])} points a game on average.`, weight: 1 + p.qMargin[best] / 4 });
  }
  if (p.close.w + p.close.l >= 2) {
    const good = p.close.w > p.close.l;
    out.push({
      id: 'close', tone: good ? 'good' : p.close.w < p.close.l ? 'bad' : 'info', area: 'Close games',
      title: good ? 'Winning the close ones' : 'Close games',
      detail: `${p.close.w}–${p.close.l} in games decided by 5 or fewer.${good ? '' : ' Rep late-game situations: timeouts, fouling when up 3, last-shot sets.'}`,
      weight: 1, drills: good ? undefined : ['Late-Game Situations', 'BLOB / SLOB Reps'],
    });
  }

  // Trend: last 3 vs season
  if (p.games >= 5) {
    const l3 = teamProfile(data.games, data.settings, 3);
    const d = l3.efg - p.efg;
    if (Math.abs(d) >= 0.035) out.push({ id: 'trend-efg', tone: d > 0 ? 'good' : 'bad', area: 'Trend', title: d > 0 ? 'Shooting is heating up' : 'Shooting has cooled off', detail: `Effective FG% is ${pct(l3.efg)} over the last 3 games vs ${pct(p.efg)} for the season.`, weight: 0.9 + Math.abs(d) * 10 });
    const t = l3.tov - p.tov;
    if (Math.abs(t) >= 0.03) out.push({ id: 'trend-tov', tone: t < 0 ? 'good' : 'bad', area: 'Trend', title: t < 0 ? 'Fewer turnovers lately' : 'Turnovers creeping up', detail: `Turnover rate is ${pct(l3.tov)} over the last 3 games vs ${pct(p.tov)} for the season.`, weight: 0.9 + Math.abs(t) * 10, drills: t > 0 ? ['Two-Ball Dribbling', 'Partner Passing'] : undefined });
  }

  out.sort((a, b) => b.weight - a.weight);
  return { insights: out, profile: p };
}

// ---------------- Players ----------------
export function playerInsights(data: AppData): (Insight & { playerId: string })[] {
  const sea = season(data.games, data.settings);
  const res = sea.results.filter((r) => r.sum.hasEvents);
  const out: (Insight & { playerId: string })[] = [];
  const name = (p: Player) => `#${p.number} ${p.first} ${p.last}`;
  for (const p of data.players.filter((x) => x.active)) {
    const l = sea.lines[p.id];
    if (!l || !l.gp) continue;
    const mpg = l.secs / 60 / l.gp;
    if (l.fta >= 10 && l.ftm / l.fta < 0.58) out.push({ id: `ft-${p.id}`, playerId: p.id, tone: 'bad', area: 'Free throws', title: `${name(p)} at the line`, detail: `${pct(l.ftm / l.fta)} on ${l.fta} attempts. Extra reps with a consistent routine.`, weight: 1 + (0.6 - l.ftm / l.fta) * 5, drills: ['Free Throws Under Fatigue'] });
    if (l.to / l.gp >= 2.3 && l.ast < l.to * 1.3) out.push({ id: `to-${p.id}`, playerId: p.id, tone: 'bad', area: 'Ball security', title: `${name(p)} turnovers`, detail: `${one(l.to / l.gp)} turnovers a game with ${one(l.ast / l.gp)} assists. Simplify decisions; jump stop and pivot.`, weight: 1 + l.to / l.gp / 3, drills: ['Two-Ball Dribbling'] });
    if (mpg >= 8 && l.secs > 0 && (l.pf / (l.secs / 60)) * 32 >= 4.5) out.push({ id: `pf-${p.id}`, playerId: p.id, tone: 'bad', area: 'Fouls', title: `${name(p)} foul trouble`, detail: `${one((l.pf / (l.secs / 60)) * 32)} fouls per 32 minutes. Keeps them off the floor; work on verticality and moving the feet.`, weight: 1.1 });
    if (l.tpa >= 15 && l.tpm / l.tpa >= 0.38) out.push({ id: `3-${p.id}`, playerId: p.id, tone: 'good', area: 'Shooting', title: `${name(p)} has a green light`, detail: `${pct(l.tpm / l.tpa)} from three on ${l.tpa} attempts. Run actions to get them catch-and-shoot looks.`, weight: 1.3 });
    const last3 = res.slice(-3).map((r) => r.sum.lines[p.id]).filter((x) => x && x.gp);
    if (last3.length === 3 && l.gp >= 5) {
      const ppg3 = last3.reduce((a, x) => a + x.pts, 0) / 3;
      const ppg = l.pts / l.gp;
      if (ppg3 - ppg >= 3.5) out.push({ id: `hot-${p.id}`, playerId: p.id, tone: 'good', area: 'Trend', title: `${name(p)} is heating up`, detail: `${one(ppg3)} points a game over the last 3 vs ${one(ppg)} for the season.`, weight: 1 + (ppg3 - ppg) / 5 });
      if (ppg - ppg3 >= 3.5) out.push({ id: `cold-${p.id}`, playerId: p.id, tone: 'info', area: 'Trend', title: `${name(p)} in a slump`, detail: `${one(ppg3)} points a game over the last 3 vs ${one(ppg)} for the season. Worth a conversation and some easy early looks.`, weight: 0.9 });
    }
  }
  // best on/off
  const pm = data.players
    .map((p) => ({ p, l: sea.lines[p.id] }))
    .filter((x) => x.l && x.l.secs >= 60 * 8 * Math.max(1, x.l.gp))
    .map((x) => ({ ...x, per: (x.l.pm / (x.l.secs / 60)) * 32 }))
    .sort((a, b) => b.per - a.per);
  if (pm[0] && pm[0].per >= 6) out.push({ id: `pm-${pm[0].p.id}`, playerId: pm[0].p.id, tone: 'good', area: 'Impact', title: `${name(pm[0].p)} swings games`, detail: `+${one(pm[0].per)} per 32 minutes on the floor: the team's best plus/minus.`, weight: 1.2 });
  return out.sort((a, b) => b.weight - a.weight);
}

// ---------------- Opponents ----------------
export interface OppAnalysis {
  strengths: Insight[];
  weaknesses: Insight[];
  exploit: Insight[];
  watch: Insight[];
  h2h: { games: number; ppg: number; oppPpg: number; their3: string; theirFt: string; theirTo: number; bestQ?: string } | null;
  hasData: boolean;
}

export function opponentAnalysis(scout: Scout, data: AppData): OppAnalysis {
  const s = scout.stats || {};
  const me = teamProfile(data.games, data.settings);
  const strengths: Insight[] = [];
  const weaknesses: Insight[] = [];
  const exploit: Insight[] = [];
  const watch: Insight[] = [];
  const n = (v?: number) => typeof v === 'number' && isFinite(v) && v > 0;
  const pctIn = (v: number) => (v > 1 ? v / 100 : v); // accept 45 or 0.45
  const add = (arr: Insight[], i: Omit<Insight, 'id'>) => arr.push({ id: `${arr.length}-${i.title}`, ...i });

  // head to head from tracked games
  const h2hGames = data.games.filter((g) => g.status === 'final' && g.opponent.trim().toLowerCase() === scout.opponent.trim().toLowerCase() && g.events.length);
  let h2h: OppAnalysis['h2h'] = null;
  if (h2hGames.length) {
    const sums = h2hGames.map((g) => summarize(g, data.settings));
    const o = sums.reduce((a, x) => { (Object.keys(a) as (keyof typeof a)[]).forEach((k) => (a[k] += x.opp[k])); return a; }, { pts: 0, fgMiss: 0, to: 0, pf: 0, fta: 0, ftm: 0, m2: 0, a2: 0, m3: 0, a3: 0 });
    const q = Array.from({ length: data.settings.periods }, (_, i) => sums.reduce((a, x) => a + (x.byPeriod.them[i] || 0), 0));
    const bq = q.reduce((a, v, i) => (v > q[a] ? i : a), 0);
    h2h = {
      games: sums.length,
      ppg: sums.reduce((a, x) => a + x.us, 0) / sums.length,
      oppPpg: sums.reduce((a, x) => a + x.them, 0) / sums.length,
      their3: o.a3 ? `${o.m3}/${o.a3} (${pct(o.m3 / o.a3)})` : '—',
      theirFt: o.fta ? `${o.ftm}/${o.fta} (${pct(o.ftm / o.fta)})` : '—',
      theirTo: o.to / sums.length,
      bestQ: q[bq] ? `Q${bq + 1} (${one(q[bq] / sums.length)} a game)` : undefined,
    };
    if (o.a3 >= 8 && o.m3 / o.a3 >= 0.36) add(strengths, { tone: 'bad', area: 'Head to head', title: 'They shot it well against us', detail: `${h2h.their3} from three in our meeting${sums.length > 1 ? 's' : ''}.`, weight: 1.4 });
    if (h2h.theirTo >= 15) add(weaknesses, { tone: 'good', area: 'Head to head', title: 'Our pressure bothered them', detail: `${one(h2h.theirTo)} turnovers a game against us.`, weight: 1.4 });
  }

  // Their offense
  if (n(s.ppg)) {
    if (s.ppg! >= 60) add(strengths, { tone: 'bad', area: 'Offense', title: 'High-scoring offense', detail: `${one(s.ppg!)} points a game. Get back in transition and make them score in the half court.`, weight: 1.3 });
    else if (s.ppg! <= 45) add(weaknesses, { tone: 'good', area: 'Offense', title: 'They struggle to score', detail: `Only ${one(s.ppg!)} points a game. Make every possession long and contested.`, weight: 1.1 });
  }
  if (n(s.oppg)) {
    if (s.oppg! <= 45) add(strengths, { tone: 'bad', area: 'Defense', title: 'Stingy defense', detail: `Allowing just ${one(s.oppg!)} a game. Expect a grind; value every possession.`, weight: 1.3 });
    else if (s.oppg! >= 58) add(weaknesses, { tone: 'good', area: 'Defense', title: 'Leaky defense', detail: `Allowing ${one(s.oppg!)} a game. Push the pace and attack early in possessions.`, weight: 1.2 });
  }
  const tp = n(s.tpPct) ? pctIn(s.tpPct!) : NaN;
  if (isFinite(tp)) {
    if (tp >= 0.35) add(strengths, { tone: 'bad', area: 'Shooting', title: 'Dangerous from three', detail: `${pct(tp)} from three${n(s.tpaPg) ? ` on ${one(s.tpaPg!)} attempts a game` : ''}. Close out high and stay attached to shooters.`, weight: 1.5 + (tp - 0.35) * 10 });
    else if (tp <= 0.28) add(weaknesses, { tone: 'good', area: 'Shooting', title: 'Poor three-point shooting', detail: `Only ${pct(tp)} from three. Pack the paint and make them shoot over you.`, weight: 1.4 + (0.28 - tp) * 10 });
  }
  const ft = n(s.ftPct) ? pctIn(s.ftPct!) : NaN;
  if (isFinite(ft)) {
    if (ft <= 0.6) add(weaknesses, { tone: 'good', area: 'Free throws', title: 'Bad free-throw team', detail: `${pct(ft)} at the line. Late in a close game, fouling to extend it is a real option.`, weight: 1.2 });
    else if (ft >= 0.72) add(strengths, { tone: 'bad', area: 'Free throws', title: 'Good free-throw team', detail: `${pct(ft)} at the line. Avoid cheap fouls, especially late.`, weight: 1.1 });
  }
  if (n(s.topg)) {
    if (s.topg! >= 16) add(weaknesses, { tone: 'good', area: 'Ball security', title: 'Turnover-prone', detail: `${one(s.topg!)} turnovers a game. Pressure the ball and deny the first pass.`, weight: 1.5 + (s.topg! - 16) / 4 });
    else if (s.topg! <= 10) add(strengths, { tone: 'bad', area: 'Ball security', title: 'Takes care of the ball', detail: `Just ${one(s.topg!)} turnovers a game. Gambling for steals won't pay; play solid position defense.`, weight: 1.1 });
  }
  if (n(s.orpg)) {
    if (s.orpg! >= 12) add(strengths, { tone: 'bad', area: 'Rebounding', title: 'Crashes the offensive glass', detail: `${one(s.orpg!)} offensive rebounds a game. All five box out.`, weight: 1.4 });
    else if (s.orpg! <= 6) add(weaknesses, { tone: 'good', area: 'Rebounding', title: "Doesn't crash the glass", detail: `Only ${one(s.orpg!)} offensive rebounds a game. Rebound and run: leak a guard out early.`, weight: 1 });
  }
  if (n(s.spg) && s.spg! >= 9) add(strengths, { tone: 'bad', area: 'Pressure', title: 'Ball-hawking defense', detail: `${one(s.spg!)} steals a game. Strong with the ball, meet passes, use the press break.`, weight: 1.3 });
  if (n(s.fpg)) {
    if (s.fpg! >= 18) add(weaknesses, { tone: 'good', area: 'Discipline', title: 'Foul a lot', detail: `${one(s.fpg!)} fouls a game. Attack the rim early to get them in foul trouble and in the bonus.`, weight: 1.3 });
    else if (s.fpg! <= 11) add(strengths, { tone: 'bad', area: 'Discipline', title: 'Disciplined defenders', detail: `Only ${one(s.fpg!)} fouls a game. Don't count on free throws; earn baskets.`, weight: 0.9 });
  }
  if (n(s.tpaPg)) {
    if (s.tpaPg! >= 22) add(strengths, { tone: 'info', area: 'Style', title: 'Three-point-heavy', detail: `${one(s.tpaPg!)} threes a game. Expect long rebounds; guards must rebound too.`, weight: 0.9 });
    else if (s.tpaPg! <= 10) add(strengths, { tone: 'info', area: 'Style', title: 'Lives in the paint', detail: `Only ${one(s.tpaPg!)} threes a game. Wall up the lane and pack it in.`, weight: 0.9 });
  }

  // Key players
  const star = [...scout.keyPlayers].filter((k) => n(k.ppg)).sort((a, b) => (b.ppg || 0) - (a.ppg || 0))[0];
  if (star && n(s.ppg)) {
    const share = star.ppg! / s.ppg!;
    if (share >= 0.3) add(exploit, { tone: 'good', area: 'Personnel', title: `Take away #${star.number} ${star.name}`, detail: `${one(star.ppg!)} of their ${one(s.ppg!)} points (${pct(share)}). Shade help toward them, deny the catch, and make someone else beat you.`, weight: 2 + share });
  } else {
    const t3 = scout.keyPlayers.find((k) => k.threat === 3);
    if (t3) add(exploit, { tone: 'good', area: 'Personnel', title: `Make #${t3.number} ${t3.name} work`, detail: 'Your top threat. Deny the catch and show help early so they see bodies.', weight: 1.4 });
  }

  // Cross with our profile
  const ok = me.games > 0;
  if (n(s.topg) && s.topg! >= 15) {
    const ours = ok && isFinite(me.forced) && me.forced >= 0.2;
    add(exploit, { tone: 'good', area: 'Pressure', title: 'Turn up the pressure', detail: `They average ${one(s.topg!)} turnovers${ours ? ` and we force turnovers on ${pct(me.forced)} of possessions` : ''}. Full-court pressure or trapping the first pass can swing the game.`, weight: 1.6 + (ours ? 0.6 : 0), drills: ['Zig-Zag', '11-Man Break'] });
  }
  if (isFinite(tp) && tp <= 0.29) add(exploit, { tone: 'good', area: 'Defense', title: 'Sag and pack the paint', detail: `They shoot ${pct(tp)} from three. A zone or sagging man takes away drives and post-ups; live with contested threes.`, weight: 1.5, drills: ['Shell Drill'] });
  if (isFinite(ft) && ft <= 0.6) add(exploit, { tone: 'good', area: 'Late game', title: 'Put them on the line late', detail: `At ${pct(ft)} FT, intentional fouls when trailing late are a good bet${ok && isFinite(me.ft) && me.ft >= 0.68 ? `, and we shoot ${pct(me.ft)} when they foul back` : ''}.`, weight: 1.2 });
  if (n(s.fpg) && s.fpg! >= 17) add(exploit, { tone: 'good', area: 'Attack', title: 'Attack the rim early', detail: `They foul ${one(s.fpg!)} times a game. Get them in the bonus early in quarters${ok && isFinite(me.ft) ? `; we shoot ${pct(me.ft)} at the line` : ''}.`, weight: 1.3 + (ok && me.ft >= 0.68 ? 0.4 : 0), drills: ok && me.ft < 0.62 ? ['Free Throws Under Fatigue'] : undefined });
  if (n(s.oppg) && s.oppg! >= 56) add(exploit, { tone: 'good', area: 'Tempo', title: 'Push the pace', detail: `They give up ${one(s.oppg!)} a game. Run off misses and makes; quick shots are fine against them.`, weight: 1.1, drills: ['3-Man Weave', '11-Man Break'] });
  if (n(s.orpg) && s.orpg! <= 7 && ok && isFinite(me.oreb) && me.oreb >= 0.3) add(exploit, { tone: 'good', area: 'Rebounding', title: 'Win the second-chance battle', detail: `We rebound ${pct(me.oreb)} of our misses; they get only ${one(s.orpg!)} offensive boards. Send 3 to the glass.`, weight: 1.2 });

  if (isFinite(tp) && tp >= 0.34 && ok && isFinite(me.opp3) && me.opp3 >= 0.32) add(watch, { tone: 'bad', area: 'Perimeter D', title: 'Their shooting vs our closeouts', detail: `They hit ${pct(tp)} from three and opponents hit ${pct(me.opp3)} against us. Rep closeouts this week.`, weight: 1.8, drills: ['Shell Closeouts'] });
  else if (isFinite(tp) && tp >= 0.35) add(watch, { tone: 'bad', area: 'Perimeter D', title: 'Respect the shooters', detail: `${pct(tp)} from three. No help off shooters one pass away.`, weight: 1.3, drills: ['Shell Closeouts'] });
  if (n(s.orpg) && s.orpg! >= 11 && ok && isFinite(me.dreb) && me.dreb < 0.68) add(watch, { tone: 'bad', area: 'Rebounding', title: 'Second chances', detail: `They get ${one(s.orpg!)} offensive boards a game and we grab only ${pct(me.dreb)} of opponents' misses. Box-out drills this week.`, weight: 1.8, drills: ['Box-Out Battle', 'Shark Rebounding'] });
  if (n(s.spg) && s.spg! >= 8 && ok && me.tov >= 0.19) add(watch, { tone: 'bad', area: 'Ball security', title: 'Their pressure vs our turnovers', detail: `They average ${one(s.spg!)} steals and we turn it over on ${pct(me.tov)} of possessions. Simple passes, meet the ball, two hands.`, weight: 1.8, drills: ['Press Break Install', 'Partner Passing'] });
  if (n(s.ppg) && s.ppg! >= 58 && ok && me.oppEfg >= 0.48) add(watch, { tone: 'bad', area: 'Defense', title: 'A good offense vs our shot defense', detail: `They score ${one(s.ppg!)} and opponents shoot an effective ${pct(me.oppEfg)} against us.`, weight: 1.5, drills: ['Shell Drill'] });
  if (isFinite(ft) && ft >= 0.72 && ok && me.pfPg >= 16) add(watch, { tone: 'bad', area: 'Discipline', title: "Don't send them to the line", detail: `They make ${pct(ft)} of free throws and we foul ${one(me.pfPg)} times a game.`, weight: 1.4 });

  const by = (a: Insight, b: Insight) => b.weight - a.weight;
  return {
    strengths: strengths.sort(by), weaknesses: weaknesses.sort(by), exploit: exploit.sort(by), watch: watch.sort(by), h2h,
    hasData: Object.values(s).some((v) => n(v as number)) || !!h2h || scout.keyPlayers.some((k) => n(k.ppg)),
  };
}

/** Find drills in the library by name, falling back to nothing if the coach deleted them. */
export function findDrills(names: string[] | undefined, drills: Drill[]) {
  if (!names) return [];
  return names.map((nm) => drills.find((d) => d.name.toLowerCase() === nm.toLowerCase())).filter(Boolean) as Drill[];
}
