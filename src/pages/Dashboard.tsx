import { ArrowRight, Binoculars, ClipboardList, Clapperboard, Play, Radio, Trophy, TrendingUp, CalendarDays, Flame, MapPin, Clock } from 'lucide-react';
import { useData, useStatPlayers } from '../store';
import { useRole } from '../cloud';
import { season, summarize, fourFactors, perGame, f1, shortName, periodStart } from '../stats';
import { Card, CountUp, Logo, go, fmtDate, todayISO, gameDateTime, useNow, Bar, catClass } from '../ui';
import { Court } from '../components/Court';
import { ScoreFlow } from '../components/Charts';

export default function Dashboard() {
  const data = useData();
  const { settings: s, players, games, practices, scouts } = data;
  const now = useNow(1000);
  const statPlayers = useStatPlayers();
  const isParent = useRole() === 'parent';
  const sea = season(games, s);
  const today = todayISO();
  const live = games.find((g) => g.status === 'live');
  const upcoming = games.filter((g) => g.status === 'scheduled' && g.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const next = live || upcoming[0];
  const scout = next?.scoutId ? scouts.find((x) => x.id === next.scoutId) : scouts.find((x) => x.opponent === next?.opponent);
  const practice = practices.find((p) => p.date === today) || practices.filter((p) => p.date > today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const last = sea.results[sea.results.length - 1];

  const gp = sea.results.filter((r) => r.sum.hasEvents).length || 1;
  const ppg = sea.played.length ? sea.pf / sea.played.length : 0;
  const oppg = sea.played.length ? sea.pa / sea.played.length : 0;
  const ff = fourFactors(sea.team);

  let cd = { d: 0, h: 0, m: 0, s: 0 };
  if (next && !live) {
    const ms = Math.max(0, gameDateTime(next.date, next.time).getTime() - now);
    cd = { d: Math.floor(ms / 864e5), h: Math.floor((ms / 36e5) % 24), m: Math.floor((ms / 6e4) % 60), s: Math.floor((ms / 1e3) % 60) };
  }

  const leaders = (key: 'pts' | 'reb' | 'ast' | 'stl') => {
    const rows = statPlayers
      .map((p) => {
        const l = sea.lines[p.id];
        if (!l || !l.gp) return null;
        const v = key === 'reb' ? l.oreb + l.dreb : l[key];
        return { p, v: v / l.gp };
      })
      .filter(Boolean) as { p: (typeof players)[0]; v: number }[];
    return rows.sort((a, b) => b.v - a.v).slice(0, 3);
  };

  const practiceMins = practice?.blocks.reduce((a, b) => a + b.minutes, 0) ?? 0;

  return (
    <div className="page">
      {/* HERO */}
      <section className="hero" style={{ marginBottom: 22 }}>
        <div className="hero-court">
          <Court kind="half" wood={false} logo={false} />
        </div>
        <Logo size={230} className="hero-logo" />
        <div style={{ position: 'relative', maxWidth: 760 }}>
          <div className="row" style={{ gap: 10 }}>
            <span className="eyebrow">{live ? 'Live now' : next ? (next.date === today ? 'Game day' : 'Next up') : `${s.season} season`}</span>
            {live && <i className="live-dot" />}
          </div>
          {next ? (
            <>
              <div className="opp">
                <span className="faint" style={{ fontSize: '0.42em', verticalAlign: 'top', marginRight: 12 }}>{next.site === 'away' ? '@' : 'vs'}</span>
                <span className="gold-text">{next.opponent}</span>
              </div>
              <div className="row wrap" style={{ gap: 8 }}>
                <span className="chip"><CalendarDays size={12} /> {fmtDate(next.date, { weekday: 'long', month: 'long', day: 'numeric' })}</span>
                <span className="chip"><Clock size={12} /> {next.time}</span>
                <span className="chip"><MapPin size={12} /> {next.site === 'home' ? 'Home' : next.site === 'away' ? 'Away' : 'Neutral'}</span>
                <span className="chip gold">{next.kind}</span>
                {scout && <span className="chip">{scout.record}</span>}
              </div>
              {!live && (
                <div className="countdown">
                  {(['d', 'h', 'm', 's'] as const).map((k) => (
                    <div className="cd-cell" key={k}>
                      <div className="display num">{String(cd[k]).padStart(2, '0')}</div>
                      <div className="l">{{ d: 'Days', h: 'Hours', m: 'Min', s: 'Sec' }[k]}</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="row wrap" style={{ marginTop: 24 }}>
                <button className="btn gold lg" onClick={() => go(`game/${next.id}`)}>
                  {live ? <Radio /> : <Play />} {isParent ? (live ? 'Follow live' : 'Game day') : live ? 'Back to live stats' : 'Open game day'}
                </button>
                {scout && (
                  <button className="btn outline lg" onClick={() => go(`scouting/${scout.id}`)}>
                    <Binoculars /> Scouting report
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="opp gold-text">No games scheduled</div>
          )}
        </div>
      </section>

      {/* KPI STRIP */}
      <div className="grid g4" style={{ marginBottom: 18 }}>
        <Card pad>
          <div className="stat">
            <span className="l">Record</span>
            <span className="v gold-text">{sea.wins}–{sea.losses}</span>
            <span className="d">{sea.streak ? <><Flame size={12} style={{ verticalAlign: -1, color: 'var(--gold)' }} /> {sea.streak} streak</> : 'No games yet'}</span>
          </div>
        </Card>
        <Card pad>
          <div className="stat">
            <span className="l">Points per game</span>
            <span className="v"><CountUp value={ppg} decimals={1} /></span>
            <span className="d">Allowing {f1(oppg)} · <span className={ppg >= oppg ? 'win' : 'loss'}>{ppg >= oppg ? '+' : ''}{f1(ppg - oppg)}</span></span>
          </div>
        </Card>
        <Card pad>
          <div className="stat">
            <span className="l">Effective FG%</span>
            <span className="v"><CountUp value={ff.efg * 100} decimals={1} suffix="%" /></span>
            <span className="d">3PT {sea.team.tpa ? Math.round((sea.team.tpm / sea.team.tpa) * 100) : 0}% · FT {sea.team.fta ? Math.round((sea.team.ftm / sea.team.fta) * 100) : 0}%</span>
          </div>
        </Card>
        <Card pad>
          <div className="stat">
            <span className="l">Turnovers per game</span>
            <span className="v"><CountUp value={perGame(sea.team.to, gp)} decimals={1} /></span>
            <span className="d">{f1(perGame(sea.team.ast, gp))} assists · {f1(perGame(sea.team.stl, gp))} steals</span>
          </div>
        </Card>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.35fr) minmax(0,1fr)', gap: 18 }}>
        <div className="col" style={{ gap: 18 }}>
          {/* Practice */}
          {!isParent && (<Card
            title={practice?.date === today ? "Today's practice" : 'Next practice'}
            icon={<ClipboardList />}
            action={practice && <button className="btn sm gold" onClick={() => go(`practice/${practice.id}/run`)}><Play /> Run practice</button>}
          >
            {practice ? (
              <>
                <div className="row between" style={{ marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: 20, fontWeight: 750 }}>{practice.focus || 'Practice'}</div>
                    <div className="muted">{fmtDate(practice.date, { weekday: 'long', month: 'short', day: 'numeric' })} · {fmt12(practice.start)} · {practiceMins} min · {practice.blocks.length} blocks</div>
                  </div>
                  <button className="btn sm ghost" onClick={() => go(`practice/${practice.id}`)}>Edit <ArrowRight /></button>
                </div>
                <div style={{ display: 'flex', height: 12, borderRadius: 8, overflow: 'hidden', gap: 2 }}>
                  {practice.blocks.map((b) => (
                    <div key={b.id} className={catClass(b.category)} title={`${b.name} · ${b.minutes}m`} style={{ flex: b.minutes, background: 'var(--c)', opacity: 0.85 }} />
                  ))}
                </div>
                <div className="grid g2" style={{ gap: '4px 18px', marginTop: 14 }}>
                  {practice.blocks.slice(0, 8).map((b, i) => (
                    <div key={b.id} className="row" style={{ fontSize: 13 }}>
                      <span className="faint num" style={{ width: 54 }}>{fmt12(addMin(practice.start, practice.blocks.slice(0, i).reduce((a, x) => a + x.minutes, 0)))}</span>
                      <span className={`dot ${catClass(b.category)}`} style={{ background: 'var(--c)' }} />
                      <span className="grow" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.name}</span>
                      <span className="faint">{b.minutes}′</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="muted">No practice planned. <button className="btn sm outline edit-only" onClick={() => go('practice/new')}>Plan one</button></div>
            )}
          </Card>)}

          {/* Last game */}
          {last && (
            <Card title="Last game" icon={<Trophy />} action={<button className="btn sm ghost" onClick={() => go(`game/${last.g.id}/report`)}>Box score <ArrowRight /></button>}>
              <div className="row between" style={{ marginBottom: 10 }}>
                <div className="row" style={{ gap: 14 }}>
                  <span className={`wl ${last.win ? 'w' : 'l'}`} style={{ width: 40, height: 40, fontSize: 20 }}>{last.win ? 'W' : 'L'}</span>
                  <div>
                    <div className="display" style={{ fontSize: 34 }}>
                      <span className={last.win ? 'gold-text' : ''}>{last.sum.us}</span>
                      <span className="faint" style={{ margin: '0 10px' }}>–</span>
                      {last.sum.them}
                    </div>
                    <div className="muted">{last.g.site === 'away' ? '@' : 'vs'} {last.g.opponent} · {fmtDate(last.g.date)}</div>
                  </div>
                </div>
                <div className="row" style={{ gap: 20 }}>
                  {topPerformers(last.sum.lines, players).map((t) => (
                    <div key={t.p.id} style={{ textAlign: 'right' }}>
                      <div className="display" style={{ fontSize: 24 }}>{t.l.pts}<span className="faint" style={{ fontSize: 13, marginLeft: 4 }}>PTS</span></div>
                      <div className="muted" style={{ fontSize: 12 }}>{shortName(t.p)} · {t.l.oreb + t.l.dreb}R {t.l.ast}A</div>
                    </div>
                  ))}
                </div>
              </div>
              {last.sum.hasEvents && <ScoreFlow timeline={last.sum.timeline} total={periodStart(s, last.sum.maxPeriod + 1)} periods={last.sum.maxPeriod} height={120} />}
              <div className="row between faint" style={{ fontSize: 11, marginTop: 6 }}>
                <span>Largest lead {last.sum.largestLead}</span>
                <span>{last.sum.leadChanges} lead changes</span>
              </div>
            </Card>
          )}

          {/* Film */}
          {data.films[0] && (
            <Card title="Film to review" icon={<Clapperboard />} action={<button className="btn sm ghost" onClick={() => go(`film/${data.films[0].id}`)}>Open <ArrowRight /></button>}>
              <div className="row between">
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{data.films[0].title}</div>
                  <div className="muted">{data.films[0].tags.length} tagged clips · {data.films[0].tags.filter((t) => t.rating === 'bad').length} to fix · {data.films[0].tags.filter((t) => t.rating === 'good').length} to praise</div>
                </div>
                <div className="row">
                  {['good', 'bad', 'neutral'].map((r) => (
                    <span key={r} className="row" style={{ gap: 5 }}><i className={`dot ${r}`} /> <span className="num">{data.films[0].tags.filter((t) => t.rating === r).length}</span></span>
                  ))}
                </div>
              </div>
            </Card>
          )}
        </div>

        <div className="col" style={{ gap: 18 }}>
          {/* Leaders */}
          <Card title="Season leaders" icon={<TrendingUp />} action={!isParent && <button className="btn sm ghost" onClick={() => go('analytics')}>All stats <ArrowRight /></button>}>
            <div className="grid g2" style={{ gap: 18 }}>
              {(['pts', 'reb', 'ast', 'stl'] as const).map((k) => {
                const rows = leaders(k);
                const max = rows[0]?.v || 1;
                return (
                  <div key={k}>
                    <div className="eyebrow" style={{ marginBottom: 8 }}>{{ pts: 'Points', reb: 'Rebounds', ast: 'Assists', stl: 'Steals' }[k]}</div>
                    {rows.map((r, i) => (
                      <div key={r.p.id} style={{ marginBottom: 8, cursor: 'pointer' }} onClick={() => !isParent && go(`player/${r.p.id}`)}>
                        <div className="row between" style={{ fontSize: 13, marginBottom: 4 }}>
                          <span><span className="faint num" style={{ marginRight: 6 }}>#{r.p.number}</span>{r.p.last}</span>
                          <span className={i === 0 ? 'display gold-text' : 'display'} style={{ fontSize: i === 0 ? 20 : 16 }}>{f1(r.v)}</span>
                        </div>
                        <Bar v={r.v} max={max} />
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Results + upcoming */}
          <Card title="Schedule" icon={<CalendarDays />} action={<button className="btn sm ghost" onClick={() => go('schedule')}>Full schedule <ArrowRight /></button>}>
            {sea.results.slice(-3).reverse().map(({ g, sum, win }) => (
              <div key={g.id} className="result-row" style={{ cursor: 'pointer' }} onClick={() => go(`game/${g.id}/report`)}>
                <span className={`wl ${win ? 'w' : 'l'}`}>{win ? 'W' : 'L'}</span>
                <div className="grow">
                  <div style={{ fontWeight: 650 }}>{g.site === 'away' ? '@ ' : 'vs '}{g.opponent}</div>
                  <div className="faint" style={{ fontSize: 12 }}>{fmtDate(g.date)}</div>
                </div>
                <span className="display num" style={{ fontSize: 20 }}>{sum.us}–{sum.them}</span>
              </div>
            ))}
            <div className="sep" />
            {upcoming.slice(0, 4).map((g) => (
              <div key={g.id} className="result-row" style={{ cursor: 'pointer' }} onClick={() => go(`game/${g.id}`)}>
                <span className="wl u">{fmtDate(g.date, { day: 'numeric' })}</span>
                <div className="grow">
                  <div style={{ fontWeight: 650 }}>{g.site === 'away' ? '@ ' : 'vs '}{g.opponent}</div>
                  <div className="faint" style={{ fontSize: 12 }}>{fmtDate(g.date)} · {g.time}</div>
                </div>
                <span className="chip">{g.kind}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </div>
  );
}

function topPerformers(lines: Record<string, import('../stats').Line>, players: import('../types').Player[]) {
  return Object.entries(lines)
    .map(([id, l]) => ({ p: players.find((p) => p.id === id)!, l }))
    .filter((x) => x.p)
    .sort((a, b) => b.l.pts - a.l.pts)
    .slice(0, 2);
}

export function addMin(hhmm: string, mins: number) {
  const [h, m] = hhmm.split(':').map(Number);
  const t = h * 60 + m + mins;
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
export function fmt12(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h >= 12 ? 'p' : 'a'}`;
}
