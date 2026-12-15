import { useState, useMemo } from 'react';
import { ThumbsUp, TrendingDown, Microscope, BarChart3, Crosshair, TrendingUp, PieChart, Timer, Table2 } from 'lucide-react';
import { useData, useStatPlayers, useTeam, teamOf } from '../store';
import { season, fourFactors, f1, fmtPct, fmtMin, periodName, type Line } from '../stats';
import { PageHead, Card, Seg, CountUp, go, Bar } from '../ui';
import { ShotChart, TrendChart } from '../components/Charts';
import { TeamInsights } from '../components/Insights';
import { teamInsights, playerInsights } from '../insights';
import { deepDive, type DiveItem } from '../deepDive';

type SortKey = 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'to' | 'fg' | 'tp' | 'ft' | 'min' | 'pm' | 'gp';

export default function Analytics() {
  const data = useData();
  const { games, settings: s } = data;
  const players = useStatPlayers();
  const team = useTeam();
  const ins = useMemo(() => teamInsights(data), [data]);
  const pins = useMemo(() => playerInsights({ ...data, players }), [data, players]);
  const sea = season(games, s);
  const dive = useMemo(() => deepDive(sea, players, s.periods), [games, players, s]); // eslint-disable-line
  const [mode, setMode] = useState<'pg' | 'tot'>('pg');
  const [sort, setSort] = useState<SortKey>('pts');
  const [chart, setChart] = useState<'dots' | 'zones'>('zones');
  const [trend, setTrend] = useState<'score' | 'eff'>('score');
  const withStats = sea.results.filter((r) => r.sum.hasEvents);
  const ff = fourFactors(sea.team);
  const gp = withStats.length || 1;
  const allShots = withStats.flatMap((r) => r.sum.shots);
  const oppPoss = withStats.reduce((a, r) => a + fourFactors(r.sum.team).poss, 0);
  const ortg = oppPoss ? (withStats.reduce((a, r) => a + r.sum.us, 0) / oppPoss) * 100 : 0;
  const drtg = oppPoss ? (withStats.reduce((a, r) => a + r.sum.them, 0) / oppPoss) * 100 : 0;

  const labels = sea.results.map((r) => r.g.opponent.slice(0, 3).toUpperCase());
  const periods = s.periods;
  const qMargin = Array.from({ length: periods }, (_, i) => {
    const m = withStats.reduce((a, r) => a + ((r.sum.byPeriod.us[i] || 0) - (r.sum.byPeriod.them[i] || 0)), 0);
    return m / gp;
  });
  const qMax = Math.max(1, ...qMargin.map(Math.abs));

  const val = (l: Line, k: SortKey) => {
    const g = l.gp || 1;
    const d = mode === 'pg' ? g : 1;
    switch (k) {
      case 'reb': return (l.oreb + l.dreb) / d;
      case 'fg': return l.fga ? l.fgm / l.fga : 0;
      case 'tp': return l.tpa ? l.tpm / l.tpa : 0;
      case 'ft': return l.fta ? l.ftm / l.fta : 0;
      case 'min': return l.secs / d;
      case 'gp': return l.gp;
      case 'pm': return l.pm / d;
      default: return l[k] / d;
    }
  };
  const rows = players.map((p) => ({ p, l: sea.lines[p.id] })).filter((r) => r.l && r.l.gp).sort((a, b) => val(b.l, sort) - val(a.l, sort));
  const totalPts = rows.reduce((a, r) => a + r.l.pts, 0) || 1;
  const cols: [SortKey, string][] = [['gp', 'GP'], ['min', 'MIN'], ['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['stl', 'STL'], ['blk', 'BLK'], ['to', 'TO'], ['fg', 'FG%'], ['tp', '3P%'], ['ft', 'FT%'], ['pm', '+/-']];
  const show = (l: Line, k: SortKey) => {
    const v = val(l, k);
    if (k === 'fg') return fmtPct(l.fgm, l.fga);
    if (k === 'tp') return fmtPct(l.tpm, l.tpa);
    if (k === 'ft') return fmtPct(l.ftm, l.fta);
    if (k === 'min') return fmtMin(v);
    if (k === 'gp') return v;
    if (k === 'pm') return (v > 0 ? '+' : '') + (mode === 'pg' ? f1(v) : v);
    return mode === 'pg' ? f1(v) : v;
  };

  const kpis = [
    { l: 'Offensive rating', v: ortg, d: 1, sub: 'Points per 100 possessions' },
    { l: 'Defensive rating', v: drtg, d: 1, sub: 'Allowed per 100 possessions' },
    { l: 'Effective FG%', v: ff.efg * 100, d: 1, suf: '%', sub: 'Counts threes as 1.5 makes' },
    { l: 'Turnover rate', v: ff.tov * 100, d: 1, suf: '%', sub: 'Of possessions' },
    { l: 'Off. rebound rate', v: ff.orebPct * 100, d: 1, suf: '%', sub: 'Of our misses' },
    { l: 'Pace', v: withStats.length ? oppPoss / gp : 0, d: 1, sub: `Possessions per ${s.periods * s.periodMinutes} min` },
  ];

  return (
    <div className="page">
      <PageHead eyebrow={`${s.season} · ${sea.played.length} games`} title={<>Season <span className="gold-text">Analytics</span></>} />

      <div className="grid" style={{ gridTemplateColumns: 'repeat(6, minmax(0,1fr))', marginBottom: 18 }}>
        {kpis.map((k) => (
          <div key={k.l} className="card pad">
            <div className="stat">
              <span className="l">{k.l}</span>
              <span className="v" style={{ fontSize: 34 }}><CountUp value={k.v} decimals={k.d} suffix={k.suf} /></span>
              <span className="d faint" style={{ fontSize: 11 }}>{k.sub}</span>
            </div>
          </div>
        ))}
      </div>

      <TeamInsights insights={ins.insights} players={pins} />

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)', gap: 18, marginBottom: 18 }}>
        <Card title="Game by game" icon={<TrendingUp />} action={<Seg value={trend} onChange={setTrend} options={[{ v: 'score', label: 'Scoring' }, { v: 'eff', label: 'Efficiency' }]} />}>
          {trend === 'score' ? (
            <>
              <TrendChart labels={labels} series={[
                { name: s.team, values: sea.results.map((r) => r.sum.us), color: '#ecdc93' },
                { name: 'Opponent', values: sea.results.map((r) => r.sum.them), color: '#8d8879', dashed: true },
              ]} />
              <div className="row" style={{ gap: 18, fontSize: 12, marginTop: 6 }}>
                <span className="row" style={{ gap: 6 }}><i style={{ width: 18, height: 3, background: '#ecdc93', borderRadius: 2 }} /> {s.team}</span>
                <span className="row" style={{ gap: 6 }}><i style={{ width: 18, height: 0, borderTop: '2px dashed #8d8879' }} /> Opponents</span>
              </div>
            </>
          ) : (
            <>
              <TrendChart labels={withStats.map((r) => r.g.opponent.slice(0, 3).toUpperCase())} yMin={0} yMax={70} fmt={(v) => `${Math.round(v)}%`} series={[
                { name: 'eFG%', values: withStats.map((r) => fourFactors(r.sum.team).efg * 100), color: '#ecdc93' },
                { name: 'TOV%', values: withStats.map((r) => fourFactors(r.sum.team).tov * 100), color: '#ec6a5e', dashed: true },
                { name: 'OREB%', values: withStats.map((r) => fourFactors(r.sum.team).orebPct * 100), color: '#8fb6a8', dashed: true },
              ]} />
              <div className="row" style={{ gap: 18, fontSize: 12, marginTop: 6 }}>
                <span style={{ color: '#ecdc93' }}>● eFG%</span><span style={{ color: '#ec6a5e' }}>● Turnover %</span><span style={{ color: '#8fb6a8' }}>● Off. rebound %</span>
              </div>
            </>
          )}
        </Card>
        <Card title="Margin by quarter" icon={<Timer />}>
          <div className="col" style={{ gap: 16, paddingTop: 6 }}>
            {qMargin.map((m, i) => (
              <div key={i} className="row" style={{ gap: 12 }}>
                <span className="display" style={{ width: 34, fontSize: 20, color: 'var(--text-2)' }}>{periodName(s, i + 1)}</span>
                <div className="grow" style={{ position: 'relative', height: 26 }}>
                  <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: 'var(--hair-2)' }} />
                  <div style={{
                    position: 'absolute', top: 3, bottom: 3, borderRadius: 6,
                    left: m >= 0 ? '50%' : `${50 - (Math.abs(m) / qMax) * 50}%`,
                    width: `${(Math.abs(m) / qMax) * 50}%`,
                    background: m >= 0 ? 'var(--gold-grad)' : 'linear-gradient(90deg,#ec6a5e,#8a3a33)',
                    animation: 'grow .9s var(--ease) both', transformOrigin: m >= 0 ? 'left' : 'right',
                  }} />
                </div>
                <span className={`display num ${m >= 0 ? 'gold-text' : 'loss'}`} style={{ width: 52, textAlign: 'right', fontSize: 20 }}>{m >= 0 ? '+' : ''}{f1(m)}</span>
              </div>
            ))}
            <div className="faint" style={{ fontSize: 12 }}>Average point differential in each quarter. Find where games are won and lost.</div>
          </div>
        </Card>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 18, marginBottom: 18 }}>
        <Card title="Team shot chart" icon={<Crosshair />} action={<Seg value={chart} onChange={setChart} options={[{ v: 'zones', label: 'Zones' }, { v: 'dots', label: 'All shots' }]} />}>
          <ShotChart shots={allShots} zones={chart === 'zones'} />
        </Card>
        <Card title="Scoring distribution" icon={<PieChart />}>
          {rows.slice().sort((a, b) => b.l.pts - a.l.pts).map((r) => (
            <div key={r.p.id} style={{ marginBottom: 12, cursor: 'pointer' }} onClick={() => go(`player/${r.p.id}`)}>
              <div className="row between" style={{ marginBottom: 5, fontSize: 13 }}>
                <span><span className="jersey-sm">{r.p.number}</span>{r.p.first} {r.p.last}{teamOf(r.p) !== team && <span className="chip" style={{ marginLeft: 6, fontSize: 10 }}>{teamOf(r.p) === 'jv' ? 'JV call-up' : 'Varsity'}</span>}</span>
                <span><b className="num">{Math.round((r.l.pts / totalPts) * 100)}%</b> <span className="faint num">· {r.l.pts} pts</span></span>
              </div>
              <Bar v={r.l.pts} max={rows.reduce((a, x) => Math.max(a, x.l.pts), 1)} />
            </div>
          ))}
        </Card>
      </div>

      <Card title="Player stats" icon={<Table2 />} action={<Seg value={mode} onChange={setMode} options={[{ v: 'pg', label: 'Per game' }, { v: 'tot', label: 'Totals' }]} />}>
        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr>
                <th>Player</th>
                {cols.map(([k, l]) => <th key={k} className={`sortable ${sort === k ? 'sorted' : ''}`} onClick={() => setSort(k)}>{l}{sort === k ? ' ▾' : ''}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, l }, i) => (
                <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => go(`player/${p.id}`)}>
                  <td><span className="jersey-sm">{p.number}</span>{p.first} {p.last} <span className="faint" style={{ fontSize: 11 }}>{teamOf(p) !== team ? (teamOf(p) === 'jv' ? 'JV call-up' : 'Varsity') : p.pos}</span></td>
                  {cols.map(([k]) => <td key={k} className={k === sort && i === 0 ? 'hi' : ''}>{show(l, k)}</td>)}
                </tr>
              ))}
              {sea.team.fga > 0 && (
                <tr className="total">
                  <td>Team</td>
                  <td>{gp}</td>
                  <td />
                  <td>{mode === 'pg' ? f1(sea.team.pts / gp) : sea.team.pts}</td>
                  <td>{mode === 'pg' ? f1((sea.team.oreb + sea.team.dreb) / gp) : sea.team.oreb + sea.team.dreb}</td>
                  <td>{mode === 'pg' ? f1(sea.team.ast / gp) : sea.team.ast}</td>
                  <td>{mode === 'pg' ? f1(sea.team.stl / gp) : sea.team.stl}</td>
                  <td>{mode === 'pg' ? f1(sea.team.blk / gp) : sea.team.blk}</td>
                  <td>{mode === 'pg' ? f1(sea.team.to / gp) : sea.team.to}</td>
                  <td>{fmtPct(sea.team.fgm, sea.team.fga)}</td>
                  <td>{fmtPct(sea.team.tpm, sea.team.tpa)}</td>
                  <td>{fmtPct(sea.team.ftm, sea.team.fta)}</td>
                  <td />
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <div className="muted" style={{ padding: 16 }}><BarChart3 size={16} /> Track a game on Game Day to fill this in.</div>}
      </Card>
      <Card title="Season deep dive" icon={<Microscope />} className="insights-card dive-card">
        {dive.games < 2 ? (
          <div className="muted">The deep dive needs at least 2 finished games with tracked stats.</div>
        ) : (
          <>
            <div className="muted" style={{ fontSize: 13, marginBottom: 14 }}>Based on {dive.games} tracked games. Compares your wins with your losses, your shot zones, quarters, home and away, and each player against the team.</div>
            <div className="insight-grid">
              <DiveCol title="What's working" cls="good" icon={<ThumbsUp size={16} />} items={dive.good} />
              <DiveCol title="Room to grow" cls="bad" icon={<TrendingDown size={16} />} items={dive.improve} />
            </div>
          </>
        )}
      </Card>
    </div>
  );
}


function DiveCol({ title, cls, icon, items }: { title: string; cls: string; icon: React.ReactNode; items: DiveItem[] }) {
  return (
    <div className={`insight-col ${cls}`}>
      <div className="insight-col-hd">{icon}<span>{title}</span><span className="count">{items.length}</span></div>
      {items.length === 0 && <div className="muted" style={{ fontSize: 13 }}>Nothing stands out yet.</div>}
      {items.map((i, n) => (
        <div key={n} className={`insight ${cls}`} style={{ animation: `rise .4s ${n * 40}ms both` }}>
          <div className="insight-hd"><span className="insight-area">{i.area}</span></div>
          <div className="insight-title">{i.title}</div>
          <div className="insight-detail">{i.detail}</div>
        </div>
      ))}
    </div>
  );
}
