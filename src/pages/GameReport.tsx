import { useState } from 'react';
import { ArrowLeft, Printer, RotateCcw, Crosshair, Activity, Gauge, NotebookPen, Radio, Clapperboard } from 'lucide-react';
import { useData, update, uid, stampTeam, useAllPlayers } from '../store';
import { summarize, periodName, fmtMin, fmtPct, fourFactors, periodStart } from '../stats';
import { Card, go, fmtDate, Seg, Logo, Empty, toast } from '../ui';
import { ShotChart, ScoreFlow } from '../components/Charts';
import { useCanEdit, useRole } from '../cloud';

export default function GameReport({ id }: { id: string }) {
  const data = useData();
  const { settings: s } = data;
  const players = useAllPlayers();
  const g = data.games.find((x) => x.id === id);
  const [chart, setChart] = useState<'dots' | 'zones'>('dots');
  const canEdit = useCanEdit();
  const isParent = useRole() === 'parent';
  if (!g) return <div className="page"><Empty icon={<Radio />} title="Game not found" /></div>;
  const sum = summarize(g, s);
  const win = sum.us > sum.them;
  const pmap = Object.fromEntries(players.map((p) => [p.id, p]));
  const rows = Object.entries(sum.lines).filter(([, l]) => l.gp).sort((a, b) => {
    const sa = g.starters.includes(a[0]) ? 0 : 1;
    const sb = g.starters.includes(b[0]) ? 0 : 1;
    return sa - sb || b[1].secs - a[1].secs;
  });
  const ff = fourFactors(sum.team);
  const t = sum.team;
  const best = Math.max(0, ...rows.map(([, l]) => l.pts));

  // scoring runs
  let runs = { us: 0, them: 0 };
  let cur = { team: '', pts: 0 };
  for (let i = 1; i < sum.timeline.length; i++) {
    const a = sum.timeline[i - 1], b = sum.timeline[i];
    const team = b.us > a.us ? 'us' : 'them';
    const pts = team === 'us' ? b.us - a.us : b.them - a.them;
    cur = cur.team === team ? { team, pts: cur.pts + pts } : { team, pts };
    runs[team as 'us' | 'them'] = Math.max(runs[team as 'us' | 'them'], cur.pts);
  }
  const film = data.films.find((f) => f.gameId === g.id);

  return (
    <div className="page">
      <div className="row between no-print" style={{ marginBottom: 10 }}>
        <button className="btn ghost sm" onClick={() => go('schedule')}><ArrowLeft /> Schedule</button>
        <div className="row">
          {g.status === 'final' && sum.hasEvents && <button className="btn sm ghost edit-only" onClick={() => { update((d) => { d.games.find((x) => x.id === g.id)!.status = 'live'; }); go(`game/${g.id}`); }}><RotateCcw /> Reopen stats</button>}
          {g.status === 'live' && <button className="btn sm gold" onClick={() => go(`game/${g.id}`)}><Radio /> Back to live</button>}
          {isParent ? null : film ? (
            <button className="btn sm outline" onClick={() => go(`film/${film.id}`)}><Clapperboard /> Film</button>
          ) : (
            <button className="btn sm outline edit-only" onClick={() => { const fid = uid(); update((d) => { d.films.unshift({ ...stampTeam(), id: fid, title: `${g.site === 'away' ? '@' : 'vs'} ${g.opponent}`, date: g.date, gameId: g.id, tags: [] }); }); toast('Film session created'); go(`film/${fid}`); }}><Clapperboard /> Start film session</button>
          )}
          <button className="btn sm" onClick={() => window.print()}><Printer /> Print</button>
        </div>
      </div>

      {/* Final scoreboard */}
      <section className="scoreboard" style={{ marginBottom: 18, padding: '26px 30px' }}>
        <div className="sb-team">
          <Logo size={72} />
          <div>
            <div className="sb-name gold-text" style={{ fontSize: 32 }}>{s.team}</div>
            {win && <span className="chip win" style={{ marginTop: 6 }}>WIN</span>}
          </div>
          <div className="sb-score num gold-text" style={{ marginLeft: 'auto', fontSize: 96 }}>{sum.us}</div>
        </div>
        <div className="sb-mid">
          <div className="eyebrow">{g.status === 'final' ? 'Final' : 'In progress'}{sum.maxPeriod > s.periods ? ` / ${periodName(s, sum.maxPeriod)}` : ''}</div>
          <div className="muted" style={{ marginTop: 6 }}>{fmtDate(g.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</div>
          <div className="faint" style={{ fontSize: 12 }}>{g.site === 'home' ? 'Home' : g.site === 'away' ? 'Away' : 'Neutral'} · {g.kind}</div>
        </div>
        <div className="sb-team right">
          <div className="sb-score num" style={{ marginRight: 'auto', fontSize: 96, color: win ? 'var(--text-2)' : 'var(--text)' }}>{sum.them}</div>
          <div>
            <div className="sb-name" style={{ fontSize: 32 }}>{g.opponent}</div>
            {!win && <span className="chip loss" style={{ marginTop: 6 }}>LOSS</span>}
          </div>
        </div>
      </section>

      {!sum.hasEvents ? (
        <div className="card pad muted">This result was entered as a final score only, so there's no box score. Use Game Day next time to track live stats.</div>
      ) : (
        <>
          <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 18, marginBottom: 18 }}>
            <Card title="Score flow" icon={<Activity />}>
              <table className="t" style={{ marginBottom: 14 }}>
                <thead><tr><th>Team</th>{sum.byPeriod.us.map((_, i) => <th key={i}>{periodName(s, i + 1)}</th>)}<th>Final</th></tr></thead>
                <tbody>
                  <tr><td style={{ fontWeight: 700 }} className="gold-text">{s.team}</td>{sum.byPeriod.us.map((v, i) => <td key={i} className={v > sum.byPeriod.them[i] ? 'hi' : ''}>{v}</td>)}<td className="hi">{sum.us}</td></tr>
                  <tr><td>{g.opponent}</td>{sum.byPeriod.them.map((v, i) => <td key={i}>{v}</td>)}<td style={{ fontWeight: 700 }}>{sum.them}</td></tr>
                </tbody>
              </table>
              <ScoreFlow timeline={sum.timeline} total={periodStart(s, sum.maxPeriod + 1)} periods={sum.maxPeriod} height={140} />
              <div className="grid g4" style={{ marginTop: 14 }}>
                {[
                  ['Largest lead', sum.largestLead],
                  ['Lead changes', sum.leadChanges],
                  ['Best run', `${runs.us}–0`],
                  ['Their best run', `${runs.them}–0`],
                ].map(([l, v]) => (
                  <div className="stat" key={l as string}><span className="l">{l}</span><span className="v" style={{ fontSize: 26 }}>{v}</span></div>
                ))}
              </div>
            </Card>
            <Card title="Shot chart" icon={<Crosshair />} action={<Seg value={chart} onChange={setChart} options={[{ v: 'dots', label: 'Shots' }, { v: 'zones', label: 'Zones' }]} />}>
              <ShotChart shots={sum.shots} zones={chart === 'zones'} />
            </Card>
          </div>

          <Card title="Box score">
            <div className="table-wrap">
              <table className="t">
                <thead>
                  <tr>{['Player', 'MIN', 'PTS', 'FG', '3PT', 'FT', 'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-'].map((h) => <th key={h}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map(([pid, l]) => (
                    <tr key={pid} style={{ cursor: 'pointer' }} onClick={() => go(`player/${pid}`)}>
                      <td><span className="jersey-sm">{pmap[pid]?.number}</span>{pmap[pid]?.first} {pmap[pid]?.last}{g.starters.includes(pid) && <span className="faint" style={{ fontSize: 11, marginLeft: 6 }}>S</span>}</td>
                      <td>{fmtMin(l.secs)}</td>
                      <td className={l.pts === best ? 'hi' : ''}>{l.pts}</td>
                      <td>{l.fgm}-{l.fga}</td>
                      <td>{l.tpm}-{l.tpa}</td>
                      <td>{l.ftm}-{l.fta}</td>
                      <td>{l.oreb}</td>
                      <td>{l.dreb}</td>
                      <td>{l.oreb + l.dreb}</td>
                      <td>{l.ast}</td>
                      <td>{l.stl}</td>
                      <td>{l.blk}</td>
                      <td>{l.to}</td>
                      <td style={{ color: l.pf >= s.foulOut ? 'var(--loss)' : undefined }}>{l.pf}</td>
                      <td className={l.pm > 0 ? 'win' : l.pm < 0 ? 'loss' : ''}>{l.pm > 0 ? '+' : ''}{l.pm}</td>
                    </tr>
                  ))}
                  <tr className="total">
                    <td>Team</td><td /><td>{t.pts}</td><td>{t.fgm}-{t.fga}</td><td>{t.tpm}-{t.tpa}</td><td>{t.ftm}-{t.fta}</td><td>{t.oreb}</td><td>{t.dreb}</td><td>{t.oreb + t.dreb}</td><td>{t.ast}</td><td>{t.stl}</td><td>{t.blk}</td><td>{t.to}</td><td>{t.pf}</td><td />
                  </tr>
                  <tr>
                    <td className="faint">Percentages</td><td /><td /><td className="muted">{fmtPct(t.fgm, t.fga)}</td><td className="muted">{fmtPct(t.tpm, t.tpa)}</td><td className="muted">{fmtPct(t.ftm, t.fta)}</td><td colSpan={9} />
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 18, marginTop: 18 }}>
            <Card title="Four factors" icon={<Gauge />}>
              {[
                ['Effective FG%', ff.efg, 0.5, 'Shot quality and making them'],
                ['Turnover rate', ff.tov, 0.18, 'Lower is better', true],
                ['Off. rebound rate', ff.orebPct, 0.3, 'Share of our misses we got back'],
                ['Free-throw rate', ff.ftr, 0.25, 'FT made per FG attempt'],
              ].map(([l, v, target, d, inv]: any) => {
                const good = inv ? v <= target : v >= target;
                return (
                  <div key={l} style={{ marginBottom: 14 }}>
                    <div className="row between" style={{ marginBottom: 6 }}>
                      <div><b>{l}</b> <span className="faint" style={{ fontSize: 12 }}>· {d}</span></div>
                      <span className={`display ${good ? 'gold-text' : ''}`} style={{ fontSize: 22, color: good ? undefined : 'var(--loss)' }}>{(v * 100).toFixed(1)}%</span>
                    </div>
                    <div className="bar" style={{ position: 'relative' }}>
                      <i style={{ width: `${Math.min(100, v * 100 * (l === 'Effective FG%' ? 1.4 : 2.5))}%`, background: good ? undefined : 'linear-gradient(90deg,#8a3a33,#ec6a5e)' }} />
                    </div>
                  </div>
                );
              })}
              <div className="faint" style={{ fontSize: 12 }}>About {Math.round(ff.poss)} possessions · {(sum.us / Math.max(ff.poss, 1)).toFixed(2)} points per possession</div>
            </Card>
            {!isParent && <Card title="Postgame notes" icon={<NotebookPen />}>
              <textarea readOnly={!canEdit} className="textarea" rows={9} placeholder="What won or lost this game? Adjustments, praise, practice priorities…" value={g.notes} onChange={(e) => update((d) => { d.games.find((x) => x.id === g.id)!.notes = e.target.value; })} />
            </Card>}
          </div>
        </>
      )}
    </div>
  );
}
