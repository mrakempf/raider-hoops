import type { Game, GameEvent, ID, Player, Settings } from './types';

export interface Line {
  pts: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm: number;
  fta: number;
  oreb: number;
  dreb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
  pf: number;
  secs: number;
  pm: number;
  gp: number;
}

export const emptyLine = (): Line => ({
  pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0,
  ast: 0, stl: 0, blk: 0, to: 0, pf: 0, secs: 0, pm: 0, gp: 0,
});

export function addLine(a: Line, b: Line): Line {
  const o = emptyLine();
  (Object.keys(o) as (keyof Line)[]).forEach((k) => (o[k] = a[k] + b[k]));
  return o;
}

export const periodLen = (s: Settings, p: number) => (p <= s.periods ? s.periodMinutes * 60 : s.otMinutes * 60);
export function periodStart(s: Settings, p: number) {
  let t = 0;
  for (let i = 1; i < p; i++) t += periodLen(s, i);
  return t;
}
export const elapsedOf = (s: Settings, period: number, clock: number) => periodStart(s, period) + (periodLen(s, period) - clock);

/** Current clock for a live game (accounts for running clock). */
export function liveClock(g: Game) {
  if (!g.clockRunning || !g.clockStartedAt) return g.clock;
  const run = (Date.now() - g.clockStartedAt) / 1000;
  return Math.max(0, g.clock - run);
}

export const periodName = (s: Settings, p: number) => {
  if (p <= s.periods) return s.periods === 2 ? `H${p}` : `Q${p}`;
  const ot = p - s.periods;
  return ot === 1 ? 'OT' : `${ot}OT`;
};

export interface ScorePoint {
  t: number;
  us: number;
  them: number;
}

export interface GameSummary {
  us: number;
  them: number;
  byPeriod: { us: number[]; them: number[] };
  lines: Record<ID, Line>;
  team: Line;
  opp: { pts: number; fgMiss: number; to: number; pf: number; fta: number; ftm: number; m2: number; a2: number; m3: number; a3: number };
  teamFouls: Record<number, number>;
  oppFouls: Record<number, number>;
  timeouts: { us: number; them: number };
  onCourt: ID[];
  timeline: ScorePoint[];
  shots: GameEvent[];
  maxPeriod: number;
  hasEvents: boolean;
  largestLead: number;
  leadChanges: number;
}

export function sortedEvents(g: Game, s: Settings) {
  return g.events
    .map((e, i) => ({ e, i, t: elapsedOf(s, e.period, e.clock) }))
    .sort((a, b) => a.t - b.t || a.i - b.i);
}

export function summarize(g: Game, s: Settings): GameSummary {
  const lines: Record<ID, Line> = {};
  const L = (id?: ID) => {
    if (!id) return null;
    if (!lines[id]) lines[id] = emptyLine();
    return lines[id];
  };
  const byPeriod = { us: [] as number[], them: [] as number[] };
  const maxPeriod = Math.max(g.period, ...g.events.map((e) => e.period), 1);
  for (let p = 0; p < Math.max(maxPeriod, s.periods); p++) {
    byPeriod.us[p] = 0;
    byPeriod.them[p] = 0;
  }
  let us = 0;
  let them = 0;
  const opp = { pts: 0, fgMiss: 0, to: 0, pf: 0, fta: 0, ftm: 0, m2: 0, a2: 0, m3: 0, a3: 0 };
  const teamFouls: Record<number, number> = {};
  const oppFouls: Record<number, number> = {};
  const timeouts = { us: 0, them: 0 };
  let onCourt = [...g.starters];
  const enteredAt: Record<ID, number> = {};
  onCourt.forEach((id) => {
    enteredAt[id] = 0;
    L(id)!.gp = 1;
  });
  const timeline: ScorePoint[] = [{ t: 0, us: 0, them: 0 }];
  const shots: GameEvent[] = [];
  let largestLead = 0;
  let leadChanges = 0;
  let lastLeader = 0;

  const score = (team: 'us' | 'them', pts: number, p: number, t: number) => {
    if (team === 'us') {
      us += pts;
      byPeriod.us[p - 1] = (byPeriod.us[p - 1] || 0) + pts;
      onCourt.forEach((id) => (L(id)!.pm += pts));
    } else {
      them += pts;
      byPeriod.them[p - 1] = (byPeriod.them[p - 1] || 0) + pts;
      onCourt.forEach((id) => (L(id)!.pm -= pts));
    }
    timeline.push({ t, us, them });
    largestLead = Math.max(largestLead, us - them);
    const leader = Math.sign(us - them);
    if (leader !== 0 && lastLeader !== 0 && leader !== lastLeader) leadChanges++;
    if (leader !== 0) lastLeader = leader;
  };

  for (const { e, t } of sortedEvents(g, s)) {
    const l = L(e.playerId);
    switch (e.type) {
      case 'shot':
        if (!l) break;
        l.fga++;
        if (e.value === 3) l.tpa++;
        if (e.made) {
          l.fgm++;
          if (e.value === 3) l.tpm++;
          l.pts += e.value || 2;
          score('us', e.value || 2, e.period, t);
        }
        shots.push(e);
        break;
      case 'ft':
        if (!l) break;
        l.fta++;
        if (e.made) {
          l.ftm++;
          l.pts += 1;
          score('us', 1, e.period, t);
        }
        break;
      case 'oreb': if (l) l.oreb++; break;
      case 'dreb': if (l) l.dreb++; break;
      case 'ast': if (l) l.ast++; break;
      case 'stl': if (l) l.stl++; opp.to++; break;
      case 'blk': if (l) l.blk++; opp.fgMiss++; opp.a2++; break;
      case 'to': if (l) l.to++; break;
      case 'foul': {
        if (l) l.pf++;
        const key = foulKey(s, e.period);
        teamFouls[key] = (teamFouls[key] || 0) + 1;
        break;
      }
      case 'timeout':
        if (e.team === 'them') timeouts.them++;
        else timeouts.us++;
        break;
      case 'sub': {
        (e.out || []).forEach((id) => {
          if (enteredAt[id] !== undefined) {
            L(id)!.secs += t - enteredAt[id];
            delete enteredAt[id];
          }
        });
        onCourt = onCourt.filter((id) => !(e.out || []).includes(id));
        (e.in || []).forEach((id) => {
          if (!onCourt.includes(id)) onCourt.push(id);
          enteredAt[id] = t;
          L(id)!.gp = 1;
        });
        break;
      }
      case 'opp':
        if (e.oppKind === 'score') {
          opp.pts += e.value || 2;
          if (e.value === 1) { opp.fta++; opp.ftm++; }
          else if (e.value === 3) { opp.m3++; opp.a3++; }
          else { opp.m2++; opp.a2++; }
          score('them', e.value || 2, e.period, t);
        } else if (e.oppKind === 'miss') {
          if (e.value === 1) opp.fta++;
          else {
            opp.fgMiss++;
            if (e.value === 3) opp.a3++;
            else opp.a2++;
          }
        } else if (e.oppKind === 'to') opp.to++;
        else if (e.oppKind === 'foul') {
          opp.pf++;
          const key = foulKey(s, e.period);
          oppFouls[key] = (oppFouls[key] || 0) + 1;
        }
        break;
    }
  }

  // close out minutes for players still on court
  const endT = g.status === 'final' ? periodStart(s, maxPeriod + 1) : elapsedOf(s, g.period, liveClock(g));
  onCourt.forEach((id) => {
    if (enteredAt[id] !== undefined) L(id)!.secs += Math.max(0, endT - enteredAt[id]);
  });

  const hasEvents = g.events.length > 0;
  if (!hasEvents && g.status === 'final') {
    us = g.usFinal ?? 0;
    them = g.oppFinal ?? 0;
  }
  const team = Object.values(lines).reduce(addLine, emptyLine());
  return {
    us, them, byPeriod, lines, team, opp, teamFouls, oppFouls, timeouts, onCourt,
    timeline, shots, maxPeriod, hasEvents, largestLead, leadChanges,
  };
}

export const foulKey = (s: Settings, period: number) =>
  s.foulsResetEach === 'half' && period <= s.periods ? Math.ceil(period / (s.periods / 2)) : period;

export const pct = (m: number, a: number) => (a ? (m / a) * 100 : 0);
export const fmtPct = (m: number, a: number) => (a ? `${Math.round((m / a) * 100)}%` : '—');
export const fmtClock = (secs: number) => {
  const s = Math.max(0, secs);
  if (s < 60) return s.toFixed(1);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
};
export const fmtMin = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`;

export function fourFactors(t: Line, oppDrebEst?: number) {
  const efg = t.fga ? (t.fgm + 0.5 * t.tpm) / t.fga : 0;
  const poss = t.fga - t.oreb + t.to + 0.44 * t.fta;
  const tov = poss ? t.to / (t.fga + 0.44 * t.fta + t.to) : 0;
  const misses = t.fga - t.fgm;
  const orebPct = misses ? t.oreb / misses : 0;
  const ftr = t.fga ? t.ftm / t.fga : 0;
  return { efg, tov, orebPct, ftr, poss };
}

export interface SeasonAgg {
  played: Game[];
  wins: number;
  losses: number;
  pf: number;
  pa: number;
  lines: Record<ID, Line>;
  team: Line;
  streak: string;
  results: { g: Game; sum: GameSummary; win: boolean }[];
}

export function season(games: Game[], s: Settings): SeasonAgg {
  const played = games.filter((g) => g.status === 'final').sort((a, b) => a.date.localeCompare(b.date));
  const lines: Record<ID, Line> = {};
  let wins = 0, losses = 0, pf = 0, pa = 0;
  let team = emptyLine();
  const results = played.map((g) => {
    const sum = summarize(g, s);
    const win = sum.us > sum.them;
    if (win) wins++;
    else losses++;
    pf += sum.us;
    pa += sum.them;
    Object.entries(sum.lines).forEach(([id, l]) => (lines[id] = addLine(lines[id] || emptyLine(), l)));
    if (sum.hasEvents) team = addLine(team, sum.team);
    return { g, sum, win };
  });
  let streak = '';
  if (results.length) {
    const last = results[results.length - 1].win;
    let n = 0;
    for (let i = results.length - 1; i >= 0 && results[i].win === last; i--) n++;
    streak = `${last ? 'W' : 'L'}${n}`;
  }
  return { played, wins, losses, pf, pa, lines, team, streak, results };
}

export const perGame = (v: number, gp: number) => (gp ? v / gp : 0);
export const f1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

export const playerName = (p?: Player) => (p ? `${p.first} ${p.last}` : 'Unknown');
export const shortName = (p?: Player) => (p ? `${p.first[0]}. ${p.last}` : '—');
