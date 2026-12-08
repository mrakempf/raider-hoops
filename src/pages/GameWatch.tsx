// Read-only Game Day for parents and players: everything updates live as the scorekeeper enters stats.
import { useMemo } from 'react';
import { ArrowLeft, Clock, MapPin, Radio, FileText, Users } from 'lucide-react';
import { useData } from '../store';
import { summarize, liveClock, fmtClock, periodName, foulKey, fmtPct } from '../stats';
import { Card, go, fmtDate, useNow, Logo, gameDateTime } from '../ui';
import { useRole } from '../cloud';
import { describe, useGameRoster } from './GameLive';
import type { Game } from '../types';

export default function GameWatch({ g }: { g: Game }) {
  const { settings: s } = useData();
  const players = useGameRoster(g);
  const isParent = useRole() === 'parent';
  const sum = useMemo(() => summarize(g, s), [g, s]);
  const pmap = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p])), [players]);
  const now = useNow(g.status === 'scheduled' ? 1000 : g.clockRunning ? 100 : 1000);

  const back = (
    <button className="btn ghost sm" onClick={() => go('schedule')} style={{ marginBottom: 10 }}>
      <ArrowLeft /> Schedule
    </button>
  );

  if (g.status === 'scheduled') {
    const ms = Math.max(0, gameDateTime(g.date, g.time).getTime() - now);
    const cd = [Math.floor(ms / 864e5), Math.floor((ms / 36e5) % 24), Math.floor((ms / 6e4) % 60), Math.floor((ms / 1e3) % 60)];
    return (
      <div className="page" style={{ maxWidth: 900 }}>
        {back}
        <section className="hero" style={{ padding: '34px 30px', textAlign: 'center' }}>
          <Logo size={88} />
          <div className="eyebrow" style={{ marginTop: 14 }}>Game day</div>
          <div className="display" style={{ fontSize: 'clamp(40px, 8vw, 72px)', marginTop: 6 }}>
            <span className="faint" style={{ fontSize: '0.5em', marginRight: 10 }}>{g.site === 'away' ? '@' : 'vs'}</span>
            <span className="gold-text">{g.opponent}</span>
          </div>
          <div className="row wrap" style={{ justifyContent: 'center', gap: 8, marginTop: 14 }}>
            <span className="chip"><Clock size={12} /> {fmtDate(g.date, { weekday: 'long', month: 'long', day: 'numeric' })} · {g.time}</span>
            <span className="chip"><MapPin size={12} /> {g.site === 'home' ? 'Home' : g.site === 'away' ? 'Away' : 'Neutral site'}</span>
          </div>
          <div className="row" style={{ justifyContent: 'center', gap: 12, marginTop: 26 }}>
            {['Days', 'Hours', 'Min', 'Sec'].map((l, i) => (
              <div key={l} className="countdown-cell" style={{ minWidth: 70, padding: '10px 8px', borderRadius: 14, border: '1px solid var(--hair-2)', background: 'rgba(255,255,255,0.02)' }}>
                <div className="display num gold-text" style={{ fontSize: 36 }}>{String(cd[i]).padStart(2, '0')}</div>
                <div className="faint" style={{ fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', fontWeight: 700 }}>{l}</div>
              </div>
            ))}
          </div>
          <div className="muted" style={{ marginTop: 22, fontSize: 14 }}>Live score and stats appear here at tip-off. Keep this page open; it updates by itself.</div>
        </section>
      </div>
    );
  }

  const live = g.status === 'live';
  const fk = foulKey(s, g.period);
  const ourFouls = sum.teamFouls[fk] || 0;
  const theirFouls = sum.oppFouls[fk] || 0;
  const rows = players
    .filter((p) => sum.lines[p.id]?.gp || g.starters.includes(p.id))
    .map((p) => ({ p, l: sum.lines[p.id] }))
    .sort((a, b) => (b.l?.pts || 0) - (a.l?.pts || 0));
  const t = sum.team;
  void now;

  return (
    <div className="page">
      <div className="row between">
        {back}
        {!live && !isParent && <button className="btn sm outline" onClick={() => go(`game/${g.id}/report`)} style={{ marginBottom: 10 }}><FileText /> Full report</button>}
      </div>

      <section className="scoreboard" style={{ marginBottom: 18, padding: '24px 28px' }}>
        <div className="sb-team">
          <Logo size={64} />
          <div>
            <div className="sb-name gold-text" style={{ fontSize: 28 }}>{s.team}</div>
            <div className="faint" style={{ fontSize: 12 }}>Fouls {ourFouls}{theirFouls >= s.bonusAt ? ' · BONUS' : ''}</div>
          </div>
          <div className="sb-score num gold-text" style={{ marginLeft: 'auto', fontSize: 84 }}>{sum.us}</div>
        </div>
        <div className="sb-mid">
          {live ? <span className="live-banner"><i /> Live</span> : <div className="eyebrow">Final</div>}
          {live && <div className={`sb-clock num ${g.clockRunning ? 'running' : ''}`} style={{ marginTop: 6 }}>{fmtClock(liveClock(g))}</div>}
          <div className="muted" style={{ marginTop: 4 }}>{live ? periodName(s, g.period) : fmtDate(g.date, { weekday: 'short', month: 'short', day: 'numeric' })}</div>
        </div>
        <div className="sb-team right">
          <div className="sb-score num" style={{ marginRight: 'auto', fontSize: 84 }}>{sum.them}</div>
          <div>
            <div className="sb-name" style={{ fontSize: 28 }}>{g.opponent}</div>
            <div className="faint" style={{ fontSize: 12 }}>Fouls {theirFouls}{ourFouls >= s.bonusAt ? ' · BONUS' : ''}</div>
          </div>
        </div>
      </section>

      {sum.byPeriod.us.length > 0 && (
        <div className="card pad" style={{ marginBottom: 18, overflowX: 'auto' }}>
          <table className="t">
            <thead><tr><th>Team</th>{sum.byPeriod.us.map((_, i) => <th key={i}>{periodName(s, i + 1)}</th>)}<th>Total</th></tr></thead>
            <tbody>
              <tr><td className="gold-text" style={{ fontWeight: 700 }}>{s.team}</td>{sum.byPeriod.us.map((v, i) => <td key={i}>{v}</td>)}<td className="hi">{sum.us}</td></tr>
              <tr><td>{g.opponent}</td>{sum.byPeriod.them.map((v, i) => <td key={i}>{v}</td>)}<td style={{ fontWeight: 700 }}>{sum.them}</td></tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 18 }}>
        <Card title="Box score" icon={<Users />}>
          <div className="table-wrap">
            <table className="t">
              <thead><tr>{['Player', 'PTS', 'REB', 'AST', 'STL', 'FG', '3PT', 'FT', 'PF'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.map(({ p, l }) => (
                  <tr key={p.id} style={{ opacity: sum.onCourt.includes(p.id) || !live ? 1 : 0.7 }}>
                    <td><span className="jersey-sm">{p.number}</span>{p.first} {p.last}{live && sum.onCourt.includes(p.id) && <span className="gold-text" style={{ fontSize: 10, marginLeft: 6 }}>●</span>}</td>
                    <td className="hi">{l?.pts || 0}</td>
                    <td>{(l?.oreb || 0) + (l?.dreb || 0)}</td>
                    <td>{l?.ast || 0}</td>
                    <td>{l?.stl || 0}</td>
                    <td>{l?.fgm || 0}-{l?.fga || 0}</td>
                    <td>{l?.tpm || 0}-{l?.tpa || 0}</td>
                    <td>{l?.ftm || 0}-{l?.fta || 0}</td>
                    <td style={{ color: (l?.pf || 0) >= s.foulOut ? 'var(--loss)' : undefined }}>{l?.pf || 0}</td>
                  </tr>
                ))}
                <tr className="total">
                  <td>Team</td><td>{t.pts}</td><td>{t.oreb + t.dreb}</td><td>{t.ast}</td><td>{t.stl}</td><td>{t.fgm}-{t.fga}</td><td>{t.tpm}-{t.tpa}</td><td>{t.ftm}-{t.fta}</td><td>{t.pf}</td>
                </tr>
                <tr><td className="faint">Shooting</td><td /><td /><td /><td /><td className="muted">{fmtPct(t.fgm, t.fga)}</td><td className="muted">{fmtPct(t.tpm, t.tpa)}</td><td className="muted">{fmtPct(t.ftm, t.fta)}</td><td /></tr>
              </tbody>
            </table>
          </div>
          {live && <div className="faint" style={{ fontSize: 11, marginTop: 8 }}><span className="gold-text">●</span> on the floor now</div>}
        </Card>

        <Card title="Play-by-play" icon={<Radio />}>
          <div className="pbp">
            {[...g.events].reverse().slice(0, 60).map((e) => {
              const scoring = (e.type === 'shot' || e.type === 'ft') && e.made;
              return (
                <div key={e.id} className={`pbp-row ${scoring ? 'score' : ''} ${e.type === 'opp' ? 'them' : ''}`}>
                  <span className="tm">{periodName(s, e.period)} {fmtClock(e.clock)}</span>
                  <span className="what">{describe(e, pmap, g.opponent)}</span>
                </div>
              );
            })}
            {g.events.length === 0 && <div className="muted" style={{ padding: 10 }}>Waiting for the first play…</div>}
          </div>
        </Card>
      </div>
    </div>
  );
}
