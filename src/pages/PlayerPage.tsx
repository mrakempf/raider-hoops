import { useState } from 'react';
import { ArrowLeft, Pencil, Trash2, Target, Plus, X, NotebookPen, Clapperboard, Crosshair, ListOrdered } from 'lucide-react';
import { useData, update, useAllPlayers, useTeam, teamOf } from '../store';
import { season, summarize, f1, fmtPct, fmtMin } from '../stats';
import { PageHead, Card, go, fmtDate, Seg, CountUp, Empty } from '../ui';
import { ShotChart } from '../components/Charts';
import { PlayerModal } from './Roster';

export default function PlayerPage({ id }: { id: string }) {
  const data = useData();
  const all = useAllPlayers();
  const team = useTeam();
  const p = all.find((x) => x.id === id);
  const [edit, setEdit] = useState(false);
  const [chart, setChart] = useState<'dots' | 'zones'>('dots');
  const [goal, setGoal] = useState('');
  if (!p) return <div className="page"><Empty icon={<X />} title="Player not found" /></div>;

  const sea = season(data.games, data.settings);
  const l = sea.lines[p.id];
  const gp = l?.gp || 0;
  const log = sea.results
    .map(({ g, sum, win }) => ({ g, win, l: sum.lines[p.id], sum }))
    .filter((x) => x.l && x.l.gp);
  const shots = sea.results.flatMap(({ sum }) => sum.shots.filter((s) => s.playerId === p.id));
  const clips = data.films.flatMap((f) => f.tags.filter((t) => t.playerIds.includes(p.id)).map((t) => ({ f, t })));
  const best = log.reduce((a, x) => Math.max(a, x.l.pts), 0);

  const tiles = [
    { l: 'PPG', v: gp ? l.pts / gp : 0 },
    { l: 'RPG', v: gp ? (l.oreb + l.dreb) / gp : 0 },
    { l: 'APG', v: gp ? l.ast / gp : 0 },
    { l: 'SPG', v: gp ? l.stl / gp : 0 },
    { l: 'MPG', v: gp ? l.secs / 60 / gp : 0 },
    { l: '+/-', v: l?.pm || 0, d: 0 },
  ];

  return (
    <div className="page">
      <button className="btn ghost sm" onClick={() => go('roster')} style={{ marginBottom: 10 }}><ArrowLeft /> Roster</button>
      <section className="hero" style={{ marginBottom: 18, padding: '30px 36px', minHeight: 220 }}>
        <div className="display" style={{ position: 'absolute', right: 30, bottom: -40, fontSize: 280, lineHeight: 1, background: 'linear-gradient(180deg, rgba(236,220,147,.55), rgba(197,179,88,0))', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>{p.number}</div>
        <div style={{ position: 'relative' }}>
          <div className="row" style={{ gap: 8 }}>
            <span className="chip gold">{p.pos}</span>
            <span className="chip">Grade {p.grade}</span>
            {p.height && <span className="chip">{p.height}</span>}
            {!p.active && <span className="chip loss">Inactive</span>}
            {teamOf(p) !== team && <span className="chip gold">{teamOf(p) === 'jv' ? 'JV player · varsity games below' : 'Varsity player · JV games below'}</span>}
          </div>
          <div style={{ fontSize: 20, fontWeight: 600, marginTop: 16 }} className="muted">{p.first}</div>
          <div className="display gold-text" style={{ fontSize: 'clamp(54px, 7vw, 96px)' }}>{p.last}</div>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn edit-only outline sm" onClick={() => setEdit(true)}><Pencil /> Edit profile</button>
            <button className="btn edit-only danger sm" onClick={() => { if (confirm(`Remove ${p.first} ${p.last} from the roster? Their past stats stay in old box scores.`)) { update((d) => { d.players = d.players.filter((x) => x.id !== p.id); }); go('roster'); } }}><Trash2 /> Remove</button>
            <span className="faint" style={{ fontSize: 12 }}>{gp} games · season high {best} pts</span>
          </div>
        </div>
      </section>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(6, minmax(0,1fr))', marginBottom: 18 }}>
        {tiles.map((t) => (
          <div className="card pad" key={t.l}>
            <div className="stat">
              <span className="l">{t.l}</span>
              <span className="v" style={{ fontSize: 34 }}>{t.l === '+/-' && t.v > 0 ? '+' : ''}<CountUp value={t.v} decimals={t.d ?? 1} /></span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 18 }}>
        <Card title="Shot chart" icon={<Crosshair />} action={<Seg value={chart} onChange={setChart} options={[{ v: 'dots', label: 'Shots' }, { v: 'zones', label: 'Zones' }]} />}>
          <ShotChart shots={shots} zones={chart === 'zones'} />
          <div className="row between" style={{ marginTop: 12, fontSize: 13 }}>
            <span>FG <b>{fmtPct(l?.fgm || 0, l?.fga || 0)}</b> <span className="faint">({l?.fgm || 0}/{l?.fga || 0})</span></span>
            <span>3PT <b>{fmtPct(l?.tpm || 0, l?.tpa || 0)}</b> <span className="faint">({l?.tpm || 0}/{l?.tpa || 0})</span></span>
            <span>FT <b>{fmtPct(l?.ftm || 0, l?.fta || 0)}</b> <span className="faint">({l?.ftm || 0}/{l?.fta || 0})</span></span>
          </div>
        </Card>
        <div className="col" style={{ gap: 18 }}>
          <Card title="Development goals" icon={<Target />}>
            {p.goals.map((g, i) => (
              <div key={i} className="row" style={{ padding: '8px 0', borderBottom: '1px solid var(--hair)' }}>
                <span className="display gold-text" style={{ fontSize: 18, width: 22 }}>{i + 1}</span>
                <span className="grow">{g}</span>
                <button className="btn icon sm ghost" onClick={() => update((d) => { d.players.find((x) => x.id === p.id)!.goals.splice(i, 1); })} aria-label="Remove goal"><X /></button>
              </div>
            ))}
            <form className="row edit-only" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); if (!goal.trim()) return; update((d) => { d.players.find((x) => x.id === p.id)!.goals.push(goal.trim()); }); setGoal(''); }}>
              <input className="input" placeholder="Add a goal…" value={goal} onChange={(e) => setGoal(e.target.value)} />
              <button className="btn edit-only icon outline" aria-label="Add goal"><Plus /></button>
            </form>
          </Card>
          <Card title="Coach's notes" icon={<NotebookPen />}>
            <textarea className="textarea" rows={5} placeholder="Private notes: strengths, things to work on, conversations…" value={p.notes} onChange={(e) => update((d) => { d.players.find((x) => x.id === p.id)!.notes = e.target.value; })} />
          </Card>
          {clips.length > 0 && (
            <Card title="Film clips" icon={<Clapperboard />}>
              {clips.slice(0, 6).map(({ f, t }) => (
                <div key={t.id} className="row" style={{ padding: '6px 0', cursor: 'pointer' }} onClick={() => go(`film/${f.id}`)}>
                  <i className={`dot ${t.rating}`} />
                  <span className="num faint" style={{ width: 44 }}>{fmtMin(t.t)}</span>
                  <span className="grow">{t.note || t.category}</span>
                  <span className="chip">{t.category}</span>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>

      <div style={{ height: 18 }} />
      <Card title="Game log" icon={<ListOrdered />}>
        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr>
                {['Game', 'Result', 'MIN', 'PTS', 'FG', '3PT', 'FT', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-'].map((h) => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {log.map(({ g, win, l: x, sum }) => (
                <tr key={g.id} style={{ cursor: 'pointer' }} onClick={() => go(`game/${g.id}/report`)}>
                  <td>{fmtDate(g.date, { month: 'short', day: 'numeric' })} <span className="muted">{g.site === 'away' ? '@' : 'vs'} {g.opponent}</span></td>
                  <td className={win ? 'win' : 'loss'}>{win ? 'W' : 'L'} {sum.us}–{sum.them}</td>
                  <td>{fmtMin(x.secs)}</td>
                  <td className={x.pts === best && best > 0 ? 'hi' : ''}>{x.pts}</td>
                  <td>{x.fgm}-{x.fga}</td>
                  <td>{x.tpm}-{x.tpa}</td>
                  <td>{x.ftm}-{x.fta}</td>
                  <td>{x.oreb + x.dreb}</td>
                  <td>{x.ast}</td>
                  <td>{x.stl}</td>
                  <td>{x.blk}</td>
                  <td>{x.to}</td>
                  <td>{x.pf}</td>
                  <td className={x.pm > 0 ? 'win' : x.pm < 0 ? 'loss' : ''}>{x.pm > 0 ? '+' : ''}{x.pm}</td>
                </tr>
              ))}
              {l && gp > 0 && (
                <tr className="total">
                  <td>Season averages</td>
                  <td />
                  <td>{fmtMin(l.secs / gp)}</td>
                  <td>{f1(l.pts / gp)}</td>
                  <td>{fmtPct(l.fgm, l.fga)}</td>
                  <td>{fmtPct(l.tpm, l.tpa)}</td>
                  <td>{fmtPct(l.ftm, l.fta)}</td>
                  <td>{f1((l.oreb + l.dreb) / gp)}</td>
                  <td>{f1(l.ast / gp)}</td>
                  <td>{f1(l.stl / gp)}</td>
                  <td>{f1(l.blk / gp)}</td>
                  <td>{f1(l.to / gp)}</td>
                  <td>{f1(l.pf / gp)}</td>
                  <td>{l.pm > 0 ? '+' : ''}{l.pm}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {log.length === 0 && <div className="muted" style={{ padding: 16 }}>No games played yet.</div>}
      </Card>
      {edit && <PlayerModal player={p} onClose={() => setEdit(false)} />}
    </div>
  );
}
