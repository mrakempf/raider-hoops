// Season deep dive: compares the team with itself (wins vs losses, zones, quarters, splits, players)
// to say what is working and where the numbers point to room for improvement.
import { fourFactors, emptyLine, addLine, type SeasonAgg, type Line } from './stats';
import { zoneOf } from './components/Charts';
import type { Player } from './types';

export interface DiveItem { area: string; title: string; detail: string; weight: number }

const pct = (m: number, a: number) => (a ? m / a : NaN);
const P = (v: number) => `${Math.round(v * 100)}%`;
const n1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
const ts = (l: Line) => pct(l.pts, 2 * (l.fga + 0.44 * l.fta));

export function deepDive(sea: SeasonAgg, players: Player[], periods: number): { good: DiveItem[]; improve: DiveItem[]; games: number } {
  const good: DiveItem[] = [], improve: DiveItem[] = [];
  const rs = sea.results.filter((r) => r.sum.hasEvents);
  if (rs.length < 2) return { good, improve, games: rs.length };
  const name = (id: string) => { const p = players.find((x) => x.id === id); return p ? `#${p.number} ${p.first} ${p.last}` : ''; };

  // 1. Wins vs losses: which stat swings the most
  const W = rs.filter((r) => r.win), L = rs.filter((r) => !r.win);
  if (W.length && L.length) {
    const avg = (set: typeof rs, f: (r: (typeof rs)[number]) => number) => set.reduce((a, r) => a + f(r), 0) / set.length;
    const tot = (set: typeof rs) => set.reduce((a, r) => addLine(a, r.sum.team), emptyLine());
    const fw = fourFactors(tot(W)), fl = fourFactors(tot(L));
    const factors = [
      { k: 'Shooting', w: fw.efg, l: fl.efg, fmt: P, unit: 'effective FG%', better: 1, scale: 0.05 },
      { k: 'Ball security', w: avg(W, (r) => r.sum.team.to), l: avg(L, (r) => r.sum.team.to), fmt: n1, unit: 'turnovers a game', better: -1, scale: 3 },
      { k: 'Offensive boards', w: avg(W, (r) => r.sum.team.oreb), l: avg(L, (r) => r.sum.team.oreb), fmt: n1, unit: 'offensive rebounds a game', better: 1, scale: 3 },
      { k: 'Getting to the line', w: avg(W, (r) => r.sum.team.fta), l: avg(L, (r) => r.sum.team.fta), fmt: n1, unit: 'free throws a game', better: 1, scale: 4 },
      { k: 'Defense', w: avg(W, (r) => r.sum.them), l: avg(L, (r) => r.sum.them), fmt: n1, unit: 'points allowed', better: -1, scale: 6 },
    ].map((f) => ({ ...f, swing: ((f.w - f.l) * f.better) / f.scale }))
      .filter((f) => isFinite(f.swing) && f.swing > 0.5)
      .sort((a, b) => b.swing - a.swing);
    factors.slice(0, 2).forEach((f, i) =>
      improve.push({ area: 'Wins vs losses', title: `${f.k} decides your games`, detail: `${f.fmt(f.w)} ${f.unit} in wins vs ${f.fmt(f.l)} in losses (${W.length}–${L.length}). ${i === 0 ? 'This is the biggest gap between winning and losing; make it the focus of practice.' : 'The second-biggest gap between wins and losses.'}`, weight: 3 - i }),
    );
  }

  // 2. Shot zones: points per shot by zone and the shot diet
  const z: Record<string, { m: number; a: number; v: number }> = {};
  let rim = { m: 0, a: 0 }, mid = { m: 0, a: 0 }, three = { m: 0, a: 0 };
  rs.forEach((r) => r.sum.shots.forEach((sh) => {
    if (sh.x == null || sh.y == null) return;
    const k = zoneOf(sh.x, sh.y, sh.value);
    const v = k.includes('3') ? 3 : 2;
    (z[k] = z[k] || { m: 0, a: 0, v }).a++;
    const b = k === 'At the rim' || k.includes('block') ? rim : v === 3 ? three : mid;
    b.a++;
    if (sh.made) { z[k].m++; b.m++; }
  }));
  const zs = Object.entries(z).filter(([, s]) => s.a >= 8).map(([k, s]) => ({ k, ...s, pps: (s.m / s.a) * s.v }));
  if (zs.length >= 3) {
    zs.sort((a, b) => b.pps - a.pps);
    const best = zs[0], worst = zs[zs.length - 1];
    good.push({ area: 'Shot zones', title: `Best spot: ${best.k}`, detail: `${best.m}/${best.a} (${P(best.m / best.a)}), worth ${best.pps.toFixed(2)} points a shot. Run actions that get the ball here.`, weight: 2 });
    improve.push({ area: 'Shot zones', title: `Least productive spot: ${worst.k}`, detail: `${worst.m}/${worst.a} (${P(worst.m / worst.a)}), only ${worst.pps.toFixed(2)} points a shot. Pass up these looks or add reps from there.`, weight: 2 });
  }
  const allA = rim.a + mid.a + three.a;
  if (allA >= 30) {
    const pps = (b: { m: number; a: number }, v: number) => (b.a ? (b.m / b.a) * v : 0);
    const midShare = mid.a / allA, midPps = pps(mid, 2), alt = Math.max(pps(rim, 2), pps(three, 3));
    if (midShare >= 0.3 && midPps < alt - 0.15) improve.push({ area: 'Shot selection', title: 'Too many mid-range jumpers', detail: `${P(midShare)} of tracked shots are mid-range at ${midPps.toFixed(2)} points a shot, vs ${pps(rim, 2).toFixed(2)} in close and ${pps(three, 3).toFixed(2)} from three. Turning a few into drives or threes adds points without shooting better.`, weight: 2.5 });
    else if (midShare < 0.25) good.push({ area: 'Shot selection', title: 'Smart shot diet', detail: `Only ${P(midShare)} of shots are mid-range; most come in close (${P(rim.a / allA)}) or from three (${P(three.a / allA)}), the most valuable spots.`, weight: 1.5 });
  }

  // 3. Quarters
  const qm = Array.from({ length: periods }, (_, i) => rs.reduce((a, r) => a + ((r.sum.byPeriod.us[i] || 0) - (r.sum.byPeriod.them[i] || 0)), 0) / rs.length);
  const bq = qm.indexOf(Math.max(...qm)), wq = qm.indexOf(Math.min(...qm));
  if (qm[bq] > 1) good.push({ area: 'Quarters', title: `You own the ${ord(bq + 1)} quarter`, detail: `+${n1(qm[bq])} a game in Q${bq + 1}. Whatever you do coming out of that break, carry it into the others.`, weight: 1.5 });
  if (qm[wq] < -1) improve.push({ area: 'Quarters', title: `${ord(wq + 1)} quarter slump`, detail: `${n1(qm[wq])} a game in Q${wq + 1}. Look at rotations, energy and timeout use in that stretch.`, weight: 2 });

  // 4. Splits: home/away, close games, recent form
  const rec = (set: typeof sea.results) => `${set.filter((r) => r.win).length}–${set.filter((r) => !r.win).length}`;
  const marg = (set: typeof sea.results) => set.reduce((a, r) => a + r.sum.us - r.sum.them, 0) / (set.length || 1);
  const home = sea.results.filter((r) => r.g.site === 'home'), away = sea.results.filter((r) => r.g.site === 'away');
  if (home.length >= 2 && away.length >= 2 && Math.abs(marg(home) - marg(away)) >= 6) {
    const homeBetter = marg(home) > marg(away);
    improve.push({ area: 'Home & away', title: homeBetter ? 'Road games are a problem' : 'Not defending home court', detail: `${rec(home)} at home (${sign(marg(home))} a game), ${rec(away)} away (${sign(marg(away))}). ${homeBetter ? 'Simplify the game plan on the road and lean on defense.' : 'Find out what is different at home: routine, nerves or matchups.'}`, weight: 1.5 });
  }
  const close = sea.results.filter((r) => Math.abs(r.sum.us - r.sum.them) <= 5);
  if (close.length >= 2) {
    const cw = close.filter((r) => r.win).length;
    (cw / close.length >= 0.6 ? good : cw / close.length <= 0.4 ? improve : []).push({ area: 'Close games', title: cw / close.length >= 0.6 ? 'Finishing close games' : 'Losing the close ones', detail: `${rec(close)} in games decided by 5 or fewer. ${cw / close.length >= 0.6 ? 'Late-game execution is a strength.' : 'Practice late-game situations: free throws under pressure, inbounds plays, clock management.'}`, weight: 2 });
  }
  if (sea.results.length >= 5) {
    const last3 = sea.results.slice(-3), d = marg(last3) - marg(sea.results);
    if (Math.abs(d) >= 5) (d > 0 ? good : improve).push({ area: 'Recent form', title: d > 0 ? 'Trending up' : 'Trending down', detail: `${sign(marg(last3))} a game over the last 3 vs ${sign(marg(sea.results))} for the season.`, weight: 1.5 });
  }

  // 5. Team habits
  const t = sea.team, g = rs.length;
  const ft = pct(t.ftm, t.fta);
  if (t.fta >= 20) (ft >= 0.7 ? good : ft < 0.6 ? improve : []).push({ area: 'Free throws', title: ft >= 0.7 ? 'Reliable at the line' : 'Points left at the line', detail: `${P(ft)} on ${n1(t.fta / g)} attempts a game.${ft < 0.6 ? ` Hitting 70% would add about ${n1(((0.7 - ft) * t.fta) / g)} points a game.` : ''}`, weight: ft < 0.6 ? 2.5 : 1.5 });
  const at = t.to ? t.ast / t.to : 0;
  if (t.to) (at >= 1.2 ? good : at < 0.8 ? improve : []).push({ area: 'Ball movement', title: at >= 1.2 ? 'Sharing the ball' : 'More turnovers than assists', detail: `${n1(t.ast / g)} assists and ${n1(t.to / g)} turnovers a game (${at.toFixed(2)} to 1).`, weight: 1.5 });
  if (t.pf / g >= 16) improve.push({ area: 'Discipline', title: 'Fouling too much', detail: `${n1(t.pf / g)} fouls a game puts opponents in the bonus early. Work on defending without reaching.`, weight: 1.5 });

  // 6. Players
  const pl = Object.entries(sea.lines).map(([id, l]) => ({ id, l, nm: name(id) })).filter((p) => p.nm && p.l.gp >= 2);
  const scorers = pl.filter((p) => p.l.fga + 0.44 * p.l.fta >= 4 * p.l.gp).map((p) => ({ ...p, ts: ts(p.l), ppg: p.l.pts / p.l.gp }));
  if (scorers.length >= 2) {
    const byTs = [...scorers].sort((a, b) => b.ts - a.ts), teamTs = ts(t);
    const eff = byTs[0];
    if (eff.ts > teamTs + 0.05) good.push({ area: 'Players', title: `${eff.nm} is your most efficient scorer`, detail: `${P(eff.ts)} true shooting (team ${P(teamTs)}) on ${n1(eff.ppg)} points a game. Look for ways to get her more shots.`, weight: 2 });
    const vol = [...scorers].sort((a, b) => b.l.fga / b.l.gp - a.l.fga / a.l.gp)[0];
    if (vol.ts < teamTs - 0.05) improve.push({ area: 'Players', title: `${vol.nm}: high volume, low efficiency`, detail: `Takes the most shots (${n1(vol.l.fga / vol.l.gp)} a game) at ${P(vol.ts)} true shooting vs the team's ${P(teamTs)}. Work on shot selection or get her better looks.`, weight: 2 });
  }
  const ftp = pl.filter((p) => p.l.fta >= 10 && p.l.ftm / p.l.fta < 0.55).sort((a, b) => b.l.fta - a.l.fta)[0];
  if (ftp) improve.push({ area: 'Players', title: `${ftp.nm} at the free-throw line`, detail: `${ftp.l.ftm}/${ftp.l.fta} (${P(ftp.l.ftm / ftp.l.fta)}). She gets there often, so extra free throws in practice pay off.`, weight: 1.5 });
  const pg = pl.filter((p) => p.l.ast >= 2 * p.l.gp).sort((a, b) => b.l.ast / Math.max(1, b.l.to) - a.l.ast / Math.max(1, a.l.to))[0];
  if (pg && pg.l.ast / Math.max(1, pg.l.to) >= 1.5) good.push({ area: 'Players', title: `${pg.nm} runs the offense`, detail: `${n1(pg.l.ast / pg.l.gp)} assists vs ${n1(pg.l.to / pg.l.gp)} turnovers a game.`, weight: 1.5 });
  const foul = pl.filter((p) => p.l.pf / p.l.gp >= 3).sort((a, b) => b.l.pf / b.l.gp - a.l.pf / a.l.gp)[0];
  if (foul) improve.push({ area: 'Players', title: `${foul.nm} in foul trouble`, detail: `${n1(foul.l.pf / foul.l.gp)} fouls a game limits her minutes.`, weight: 1.2 });

  const byW = (a: DiveItem, b: DiveItem) => b.weight - a.weight;
  return { good: good.sort(byW), improve: improve.sort(byW), games: rs.length };
}

const ord = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);
const sign = (v: number) => `${v >= 0 ? '+' : ''}${n1(v)}`;
