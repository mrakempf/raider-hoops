import { useEffect, useMemo, useState } from 'react';
import { Play, Pause, Undo2, Flag, ChevronRight, Binoculars, ArrowLeftRight, Timer, Trash2, FileText, Users, Check, Minus, Plus } from 'lucide-react';
import { useData, update, uid, useAllPlayers, teamOf } from '../store';
import { summarize, liveClock, fmtClock, periodName, periodLen, foulKey, fmtMin, shortName } from '../stats';
import { Card, Modal, go, useNow, Logo, toast, fmtDate, Empty } from '../ui';
import { Court, toCourt } from '../components/Court';
import type { Game, GameEvent, Player, Settings } from '../types';
import { useCanEdit } from '../cloud';
import GameWatch from './GameWatch';

export default function GameLive({ id }: { id: string }) {
  const data = useData();
  const g = data.games.find((x) => x.id === id);
  const canEdit = useCanEdit();
  if (!g) return <div className="page"><Empty icon={<Flag />} title="Game not found" /></div>;
  if (!canEdit) return <GameWatch g={g} />;
  if (g.status === 'scheduled') return <Pregame g={g} />;
  return <Live g={g} />;
}

/** Players who can play in this game: its team's roster plus anyone called up. */
export function useGameRoster(g: Game) {
  const all = useAllPlayers();
  return useMemo(() => all.filter((p) => teamOf(p) === teamOf(g) || (g.callUps || []).includes(p.id)), [all, g]);
}

// ---------------- Pregame ----------------
function Pregame({ g }: { g: Game }) {
  const { settings, scouts, games } = useData();
  const all = useAllPlayers();
  const players = useGameRoster(g);
  const roster = players.filter((p) => p.active).sort((a, b) => Number(a.number) - Number(b.number));
  const otherTeam = teamOf(g) === 'jv' ? 'varsity' : 'jv';
  const pool = all.filter((p) => p.active && teamOf(p) === otherTeam).sort((a, b) => Number(a.number) - Number(b.number));
  const callUps = g.callUps || [];
  const toggleCallUp = (pid: string) => {
    const on = callUps.includes(pid);
    update((d) => {
      const x = d.games.find((y) => y.id === g.id)!;
      x.callUps = on ? (x.callUps || []).filter((id) => id !== pid) : [...(x.callUps || []), pid];
    });
    if (on) setStarters((s) => s.filter((x) => x !== pid));
  };
  const lastFive = () => {
    const last = games.filter((x) => x.status === 'final' && x.starters.length === 5).sort((a, b) => b.date.localeCompare(a.date))[0];
    const five = (last?.starters || []).filter((id) => roster.some((p) => p.id === id));
    return five.length === 5 ? five : [];
  };
  const [starters, setStarters] = useState<string[]>(g.starters.length ? g.starters : lastFive);
  const scout = scouts.find((s) => s.id === g.scoutId || s.opponent === g.opponent);
  const toggle = (pid: string) => setStarters((s) => (s.includes(pid) ? s.filter((x) => x !== pid) : s.length < 5 ? [...s, pid] : s));
  const tip = () => {
    update((d) => {
      const x = d.games.find((y) => y.id === g.id)!;
      x.starters = starters;
      x.status = 'live';
      x.period = 1;
      x.clock = periodLen(settings, 1);
      x.clockRunning = false;
      x.events = [];
    });
    toast('Tip-off! Tap the clock or press Space to start it');
  };
  return (
    <div className="page">
      <section className="hero" style={{ marginBottom: 20 }}>
        <Logo size={200} className="hero-logo" />
        <div style={{ position: 'relative' }}>
          <div className="eyebrow">Game day · {fmtDate(g.date, { weekday: 'long', month: 'long', day: 'numeric' })} · {g.time}</div>
          <div className="opp"><span className="faint" style={{ fontSize: '0.42em', verticalAlign: 'top', marginRight: 12 }}>{g.site === 'away' ? '@' : 'vs'}</span><span className="gold-text">{g.opponent}</span></div>
          <div className="row wrap" style={{ marginTop: 16 }}>
            <button className="btn gold lg" disabled={starters.length !== 5} onClick={tip}><Play /> Tip off</button>
            {scout && <button className="btn outline lg" onClick={() => go(`scouting/${scout.id}`)}><Binoculars /> Scouting report</button>}
            <span className="muted">{starters.length}/5 starters picked{starters.length === 5 && !g.starters.length ? ' (same as last game)' : ''}</span>
          </div>
        </div>
      </section>
      <Card title="Pick your starting five" icon={<Users />}>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
          {roster.map((p) => {
            const on = starters.includes(p.id);
            return (
              <button key={p.id} className={`pbtn ${on ? 'sel' : ''}`} onClick={() => toggle(p.id)}>
                <div className="n">{p.number}</div>
                <div className="nm">{p.first} {p.last}</div>
                <div className="ln">{callUps.includes(p.id) ? (otherTeam === 'jv' ? 'JV call-up' : 'From varsity') : `${p.pos}${p.height ? ' · ' + p.height : ''}`}</div>
                {on && <span className="chip gold" style={{ position: 'absolute', top: 10, right: 10 }}>{starters.indexOf(p.id) + 1}</span>}
              </button>
            );
          })}
        </div>
        {roster.length < 5 && <div className="muted" style={{ marginTop: 12 }}>Add at least five players on the Roster page first.</div>}
      </Card>
      {pool.length > 0 && (
        <>
          <div style={{ height: 18 }} />
          <Card title={otherTeam === 'jv' ? 'Call up from JV' : 'Varsity players dressing for JV'} icon={<Users />}>
            <div className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
              {otherTeam === 'jv'
                ? 'Tap a JV player who is dressing for this game. Their stats from this game count toward varsity numbers only; their JV games stay separate.'
                : 'Tap a varsity player who is playing in this JV game. Their stats from this game count toward JV numbers only.'}
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              {pool.map((p) => (
                <button key={p.id} className={`chip btnish ${callUps.includes(p.id) ? 'on' : ''}`} onClick={() => toggleCallUp(p.id)}>
                  #{p.number} {p.first} {p.last}{callUps.includes(p.id) ? ' ✓' : ''}
                </button>
              ))}
            </div>
          </Card>
        </>
      )}
      {scout && <div style={{ height: 18 }} />}
      {scout && (
        <Card title="Keys to the game" icon={<Binoculars />}>
          <div className="grid g2" style={{ gap: 10 }}>
            {scout.keys.map((k, i) => (
              <div key={i} className="row" style={{ alignItems: 'flex-start' }}>
                <span className="display gold-text" style={{ fontSize: 24, width: 26 }}>{i + 1}</span>
                <span style={{ fontSize: 15, paddingTop: 3 }}>{k}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

// ---------------- Live ----------------
type Prompt =
  | { kind: 'shot'; x: number; y: number; value: 2 | 3 }
  | { kind: 'assist'; shooter: string }
  | { kind: 'rebound' }
  | null;

function Live({ g }: { g: Game }) {
  const { settings: s } = useData();
  const players = useGameRoster(g);
  const sum = useMemo(() => summarize(g, s), [g, s]);
  const [sel, setSel] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [pop, setPop] = useState<'us' | 'them' | null>(null);
  const [clockEdit, setClockEdit] = useState(false);
  const pmap = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p])), [players]);
  const onCourt = sum.onCourt;
  const bench = players.filter((p) => p.active && !onCourt.includes(p.id)).sort((a, b) => Number(a.number) - Number(b.number));
  const final = g.status === 'final';
  useEffect(() => {
    if (sel && !onCourt.includes(sel)) setSel(null);
  }, [onCourt.join(), sel]); // eslint-disable-line

  const mut = (fn: (x: Game) => void) => update((d) => fn(d.games.find((y) => y.id === g.id)!));
  const add = (e: Omit<GameEvent, 'id' | 'period' | 'clock'>) => {
    const clock = Math.round(liveClock(g) * 10) / 10;
    mut((x) => x.events.push({ id: uid(), period: x.period, clock, ...e }));
    if ((e.type === 'shot' || e.type === 'ft') && e.made) flash('us');
    if (e.type === 'opp' && e.oppKind === 'score') flash('them');
  };
  const flash = (t: 'us' | 'them') => {
    setPop(t);
    setTimeout(() => setPop(null), 520);
  };

  const toggleClock = () => {
    mut((x) => {
      if (x.clockRunning) {
        x.clock = liveClock(x);
        x.clockRunning = false;
        x.clockStartedAt = undefined;
      } else if (x.clock > 0) {
        x.clockRunning = true;
        x.clockStartedAt = Date.now();
      }
    });
  };
  const nextPeriod = () => {
    mut((x) => {
      x.period += 1;
      x.clock = periodLen(s, x.period);
      x.clockRunning = false;
      x.clockStartedAt = undefined;
    });
    toast(`${periodName(s, g.period + 1)} ready`);
  };
  const endGame = () => {
    if (!confirm(`End the game? Final: ${s.team} ${sum.us}, ${g.opponent} ${sum.them}.`)) return;
    mut((x) => {
      x.clock = liveClock(x);
      x.clockRunning = false;
      x.status = 'final';
    });
    go(`game/${g.id}/report`);
  };
  const undo = () => {
    const last = g.events[g.events.length - 1];
    if (!last) return;
    mut((x) => void x.events.pop());
    toast(`Undid: ${describe(last, pmap, g.opponent)}`);
  };

  // keyboard: space = clock, ctrl+z = undo
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.code === 'Space') { e.preventDefault(); toggleClock(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
      if (e.key === 'Escape') { setSel(null); setPrompt(null); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  // auto-stop at 0
  const now = useNow(200);
  useEffect(() => {
    if (g.clockRunning && liveClock(g) <= 0) {
      mut((x) => { x.clock = 0; x.clockRunning = false; x.clockStartedAt = undefined; });
      toast(`End of ${periodName(s, g.period)}`);
    }
  }, [now]); // eslint-disable-line

  const fk = foulKey(s, g.period);
  const ourFouls = sum.teamFouls[fk] || 0;
  const theirFouls = sum.oppFouls[fk] || 0;
  const weBonus = theirFouls >= s.bonusAt;
  const theyBonus = ourFouls >= s.bonusAt;
  const selP = sel ? pmap[sel] : undefined;

  const doStat = (type: GameEvent['type'], extra: Partial<GameEvent> = {}) => {
    if (!sel) return toast('Pick a player first');
    // A spot tapped on the court stays attached even if the make/miss comes from the action pad
    if (type === 'shot' && extra.x === undefined && prompt?.kind === 'shot') extra = { ...extra, x: prompt.x, y: prompt.y };
    add({ type, playerId: sel, ...extra });
    if (type === 'shot' && extra.made) setPrompt({ kind: 'assist', shooter: sel });
    else if ((type === 'shot' && !extra.made) || (type === 'ft' && !extra.made)) setPrompt({ kind: 'rebound' });
    if (type === 'foul') {
      const pf = (sum.lines[sel]?.pf || 0) + 1;
      if (pf >= s.foulOut) toast(`${shortName(selP)} has fouled out`);
      else if (pf === s.foulOut - 1) toast(`${shortName(selP)}: ${pf} fouls`);
    }
  };

  const onCourtTap = (e: React.MouseEvent<SVGSVGElement>) => {
    if (final) return;
    const svg = e.currentTarget;
    const { x, y } = toCourt(svg, e);
    if (y < 0 || y > 47 || x < 0 || x > 50) return;
    if (!sel) return toast('Pick the shooter first');
    const d = Math.hypot(x - 25, y - 5.25);
    const three = d > 19.75 || ((x < 5.25 || x > 44.75) && y <= 5.25);
    setPrompt({ kind: 'shot', x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, value: three ? 3 : 2 });
  };

  const sub = (inId: string) => {
    if (!sel || !onCourt.includes(sel)) return toast('Tap a player on the floor first, then the sub');
    add({ type: 'sub', in: [inId], out: [sel] });
    toast(`#${pmap[inId]?.number} in for #${pmap[sel]?.number}`);
    setSel(inId);
  };

  const gameShots = sum.shots.filter((x) => x.x != null && x.y != null);

  return (
    <div className="page full" style={{ paddingTop: 20 }}>
      {/* SCOREBOARD */}
      <section className="scoreboard" style={{ marginBottom: 16 }}>
        <div className="sb-team">
          <Logo size={64} />
          <div>
            <div className="sb-name gold-text">{s.team}</div>
            <div className="row" style={{ gap: 10, marginTop: 6 }}>
              <span className="pips" title="Timeouts left">{Array.from({ length: s.timeouts }, (_, i) => <i key={i} className={i < s.timeouts - sum.timeouts.us ? 'on' : ''} />)}</span>
              <span className="faint" style={{ fontSize: 11 }}>FOULS <b className="num" style={{ color: 'var(--text)' }}>{ourFouls}</b></span>
              {weBonus && <span className="bonus">BONUS</span>}
            </div>
          </div>
          <div className={`sb-score num gold-text ${pop === 'us' ? 'score-pop' : ''}`} style={{ marginLeft: 'auto' }}>{sum.us}</div>
        </div>
        <div className="sb-mid">
          <ClockFace g={g} onClick={() => !final && toggleClock()} />
          <div className="sb-meta">
            <span className="chip gold">{final ? 'FINAL' : periodName(s, g.period)}</span>
            {!final && (
              <>
                <button className="btn sm ghost" onClick={toggleClock}>{g.clockRunning ? <Pause /> : <Play />}</button>
                <button className="btn sm ghost" onClick={() => setClockEdit(true)}><Timer /></button>
              </>
            )}
          </div>
          {!final && (
            <div className="clock-btns">
              <button className={`btn clock-go ${g.clockRunning ? 'running' : 'gold'}`} onClick={toggleClock}>
                {g.clockRunning ? <><Pause /> Stop</> : <><Play /> Start</>}
              </button>
              <button className="btn outline clock-next" onClick={() => { if (g.clock === 0 || confirm(`End ${periodName(s, g.period)} now and go to ${periodName(s, g.period + 1)}?`)) nextPeriod(); }}>
                {periodName(s, g.period + 1)} <ChevronRight />
              </button>
            </div>
          )}
        </div>
        <div className="sb-team right">
          <div className={`sb-score num ${pop === 'them' ? 'score-pop' : ''}`} style={{ marginRight: 'auto' }}>{sum.them}</div>
          <div>
            <div className="sb-name">{g.opponent}</div>
            <div className="row" style={{ gap: 10, marginTop: 6, justifyContent: 'flex-end' }}>
              {theyBonus && <span className="bonus">BONUS</span>}
              <span className="faint" style={{ fontSize: 11 }}>FOULS <b className="num" style={{ color: 'var(--text)' }}>{theirFouls}</b></span>
              <span className="pips">{Array.from({ length: s.timeouts }, (_, i) => <i key={i} className={i < s.timeouts - sum.timeouts.them ? 'on' : ''} />)}</span>
            </div>
          </div>
          <div style={{ width: 64, height: 64, borderRadius: 16, display: 'grid', placeItems: 'center', background: 'var(--s3)', border: '1px solid var(--hair-2)' }} className="display">
            <span style={{ fontSize: 30, color: 'var(--text-2)' }}>{g.opponent[0]}</span>
          </div>
        </div>
      </section>

      <div className="grid live-grid">
        <div className="col" style={{ gap: 16 }}>
          {/* On court */}
          <Card title="On the floor" icon={<Users />} action={<span className="faint" style={{ fontSize: 12 }}>Tap a player, then an action · tap the court to chart a shot</span>}>
            <div className="oncourt">
              {onCourt.map((pid) => {
                const p = pmap[pid];
                const l = sum.lines[pid];
                const pf = l?.pf || 0;
                return (
                  <button key={pid} className={`pbtn ${sel === pid ? 'sel' : ''} ${pf >= s.foulOut - 1 ? 'danger-fouls' : ''}`} onClick={() => setSel(sel === pid ? null : pid)}>
                    <div className="n">{p?.number}</div>
                    <div className="nm">{p?.last}</div>
                    <div className="ln num">{l?.pts || 0} pts · {(l?.oreb || 0) + (l?.dreb || 0)} reb · {fmtMin(l?.secs || 0)}</div>
                    <span className="fouls pips">{Array.from({ length: s.foulOut }, (_, i) => <i key={i} className={i < pf ? 'on' : ''} style={i < pf && pf >= s.foulOut - 1 ? { background: 'var(--loss)', boxShadow: '0 0 6px var(--loss)' } : undefined} />)}</span>
                  </button>
                );
              })}
            </div>
            <div className="row wrap" style={{ marginTop: 12, gap: 6 }}>
              <span className="faint row" style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', marginRight: 4 }}><ArrowLeftRight size={13} /> BENCH</span>
              {bench.map((p) => (
                <button key={p.id} className="chip btnish" onClick={() => sub(p.id)} title={`Sub in ${p.first} ${p.last}`} style={{ height: 30 }}>
                  <b className="display" style={{ fontSize: 14, fontWeight: 400 }}>{p.number}</b> {p.last}
                  {(sum.lines[p.id]?.pf || 0) > 0 && <span className="faint">· {sum.lines[p.id]?.pf}F</span>}
                </button>
              ))}
            </div>
          </Card>

          <div className="grid live-inner">
            {/* Shot court */}
            <Card title={`Shot chart${selP ? ` · #${selP.number} ${selP.last}` : ''}`}>
              <div className="court-frame" style={{ position: 'relative' }}>
                <Court kind="half" onClick={onCourtTap} style={{ cursor: sel ? 'crosshair' : 'default' }}>
                  {gameShots.map((sh) =>
                    sh.made ? (
                      <circle key={sh.id} cx={sh.x} cy={sh.y} r={0.8} fill="#ecdc93" stroke="#5b4f1c" strokeWidth={0.12} opacity={sh.playerId === sel || !sel ? 1 : 0.25} />
                    ) : (
                      <g key={sh.id} transform={`translate(${sh.x} ${sh.y})`} stroke="rgba(243,240,228,.5)" strokeWidth={0.22} opacity={sh.playerId === sel || !sel ? 1 : 0.25}>
                        <line x1={-0.55} y1={-0.55} x2={0.55} y2={0.55} /><line x1={-0.55} y1={0.55} x2={0.55} y2={-0.55} />
                      </g>
                    ),
                  )}
                  {prompt?.kind === 'shot' && (
                    <g transform={`translate(${prompt.x} ${prompt.y})`}>
                      <circle r={1.6} fill="none" stroke="#ecdc93" strokeWidth={0.25}><animate attributeName="r" values="1;2.2;1" dur="1.2s" repeatCount="indefinite" /></circle>
                      <circle r={0.6} fill="#ecdc93" />
                    </g>
                  )}
                </Court>
                {prompt?.kind === 'shot' && (
                  <div style={{ position: 'absolute', left: '50%', bottom: 12, transform: 'translateX(-50%)', display: 'flex', gap: 8, animation: 'rise .2s both' }}>
                    <button className="btn gold" onClick={() => { doStat('shot', { made: true, value: prompt.value, x: prompt.x, y: prompt.y }); }}>
                      <Check /> Make {prompt.value}
                    </button>
                    <button className="btn" onClick={() => { doStat('shot', { made: false, value: prompt.value, x: prompt.x, y: prompt.y }); }}>
                      Miss {prompt.value}
                    </button>
                    <button className="btn ghost" onClick={() => setPrompt({ ...prompt, value: prompt.value === 2 ? 3 : 2 })}>{prompt.value === 2 ? '→3' : '→2'}</button>
                  </div>
                )}
              </div>
            </Card>

            {/* Action pad */}
            <Card title="Actions" action={<button className="btn sm ghost" onClick={undo} disabled={!g.events.length}><Undo2 /> Undo</button>}>
              {prompt?.kind === 'assist' && (
                <FollowUp title="Assisted by?" onSkip={() => setPrompt(null)}>
                  {onCourt.filter((x) => x !== prompt.shooter).map((pid) => (
                    <button key={pid} className="btn sm outline" onClick={() => { add({ type: 'ast', playerId: pid }); setPrompt(null); }}>#{pmap[pid]?.number} {pmap[pid]?.last}</button>
                  ))}
                </FollowUp>
              )}
              {prompt?.kind === 'rebound' && (
                <FollowUp title="Rebound?" onSkip={() => setPrompt(null)}>
                  {onCourt.map((pid) => (
                    <button key={pid} className="btn sm outline" onClick={() => { add({ type: 'oreb', playerId: pid }); setPrompt(null); }}>#{pmap[pid]?.number}</button>
                  ))}
                  <button className="btn sm" onClick={() => setPrompt(null)}>Their board</button>
                </FollowUp>
              )}
              <div className="actions">
                <button className="abtn make" onClick={() => doStat('shot', { made: true, value: 2 })}>+2<small>MAKE</small></button>
                <button className="abtn miss" onClick={() => doStat('shot', { made: false, value: 2 })}>2PT<small>MISS</small></button>
                <button className="abtn make" onClick={() => doStat('shot', { made: true, value: 3 })}>+3<small>MAKE</small></button>
                <button className="abtn miss" onClick={() => doStat('shot', { made: false, value: 3 })}>3PT<small>MISS</small></button>
                <button className="abtn make" onClick={() => doStat('ft', { made: true })}>+1<small>FT MAKE</small></button>
                <button className="abtn miss" onClick={() => doStat('ft', { made: false })}>FT<small>MISS</small></button>
                <button className="abtn" onClick={() => doStat('oreb')}>OREB<small>OFF BOARD</small></button>
                <button className="abtn" onClick={() => doStat('dreb')}>DREB<small>DEF BOARD</small></button>
                <button className="abtn" onClick={() => doStat('ast')}>AST<small>ASSIST</small></button>
                <button className="abtn" onClick={() => doStat('stl')}>STL<small>STEAL</small></button>
                <button className="abtn" onClick={() => doStat('blk')}>BLK<small>BLOCK</small></button>
                <button className="abtn bad" onClick={() => doStat('to')}>TO<small>TURNOVER</small></button>
                <button className="abtn bad" onClick={() => doStat('foul')}>FOUL<small>PERSONAL</small></button>
                <button className="abtn" onClick={() => { add({ type: 'timeout', team: 'us' }); if (g.clockRunning) toggleClock(); }}>T.O.<small>OURS</small></button>
                <button className="abtn" style={{ gridColumn: 'span 2' }} onClick={() => setSel(null)} disabled={!sel}>Clear selection</button>
              </div>
              <div className="sep" />
              <div className="eyebrow" style={{ marginBottom: 8, color: 'var(--text-2)' }}>{g.opponent}</div>
              <div className="actions">
                <button className="abtn" onClick={() => add({ type: 'opp', oppKind: 'score', value: 2 })}>+2<small>THEM</small></button>
                <button className="abtn" onClick={() => add({ type: 'opp', oppKind: 'score', value: 3 })}>+3<small>THEM</small></button>
                <button className="abtn" onClick={() => add({ type: 'opp', oppKind: 'score', value: 1 })}>+1<small>THEM FT</small></button>
                <button className="abtn miss" onClick={() => add({ type: 'opp', oppKind: 'miss', value: 2 })}>MISS 2<small>THEM</small></button>
                <button className="abtn miss" onClick={() => add({ type: 'opp', oppKind: 'miss', value: 3 })}>MISS 3<small>THEM</small></button>
                <button className="abtn" onClick={() => add({ type: 'opp', oppKind: 'to' })}>TO<small>THEM</small></button>
                <button className="abtn" onClick={() => add({ type: 'opp', oppKind: 'foul' })}>FOUL<small>THEM</small></button>
                <button className="abtn" onClick={() => { add({ type: 'timeout', team: 'them' }); if (g.clockRunning) toggleClock(); }}>T.O.<small>THEM</small></button>
                <button className="abtn miss" onClick={() => add({ type: 'opp', oppKind: 'miss', value: 1 })}>FT MISS<small>THEM</small></button>
              </div>
            </Card>
          </div>
        </div>

        <div className="col" style={{ gap: 16 }}>
          {/* Scoring by period */}
          <Card title="By period">
            <table className="t">
              <thead><tr><th>Team</th>{sum.byPeriod.us.map((_, i) => <th key={i}>{periodName(s, i + 1)}</th>)}<th>T</th></tr></thead>
              <tbody>
                <tr><td className="gold-text" style={{ fontWeight: 700 }}>{s.team}</td>{sum.byPeriod.us.map((v, i) => <td key={i}>{i < g.period ? v : ''}</td>)}<td className="hi">{sum.us}</td></tr>
                <tr><td>{g.opponent}</td>{sum.byPeriod.them.map((v, i) => <td key={i}>{i < g.period ? v : ''}</td>)}<td style={{ fontWeight: 700 }}>{sum.them}</td></tr>
              </tbody>
            </table>
          </Card>

          {/* Quick box */}
          <Card title="Live box" action={<button className="btn sm ghost" onClick={() => go(`game/${g.id}/report`)}><FileText /> Full</button>}>
            <table className="t" style={{ fontSize: 13 }}>
              <thead><tr><th>Player</th><th>PTS</th><th>FG</th><th>REB</th><th>AST</th><th>TO</th><th>PF</th><th>+/-</th></tr></thead>
              <tbody>
                {Object.entries(sum.lines)
                  .filter(([, l]) => l.gp)
                  .sort((a, b) => b[1].pts - a[1].pts)
                  .map(([pid, l]) => (
                    <tr key={pid} style={{ background: onCourt.includes(pid) ? 'rgba(197,179,88,0.05)' : undefined }}>
                      <td><span className="faint num" style={{ marginRight: 6 }}>{pmap[pid]?.number}</span>{pmap[pid]?.last}{onCourt.includes(pid) && <span style={{ color: 'var(--gold)', marginLeft: 6 }}>●</span>}</td>
                      <td className="hi">{l.pts}</td>
                      <td>{l.fgm}-{l.fga}</td>
                      <td>{l.oreb + l.dreb}</td>
                      <td>{l.ast}</td>
                      <td>{l.to}</td>
                      <td style={{ color: l.pf >= s.foulOut - 1 ? 'var(--loss)' : undefined }}>{l.pf}</td>
                      <td className={l.pm > 0 ? 'win' : l.pm < 0 ? 'loss' : ''}>{l.pm > 0 ? '+' : ''}{l.pm}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </Card>

          {/* Play by play */}
          <Card title="Play-by-play" action={!final ? <button className="btn sm danger" onClick={endGame}><Flag /> End game</button> : <button className="btn sm gold" onClick={() => go(`game/${g.id}/report`)}>Report</button>}>
            <div className="pbp">
              {[...g.events].reverse().slice(0, 80).map((e) => {
                const scoring = (e.type === 'shot' || e.type === 'ft') && e.made;
                return (
                  <div key={e.id} className={`pbp-row ${scoring ? 'score' : ''} ${e.type === 'opp' ? 'them' : ''}`}>
                    <span className="tm">{periodName(s, e.period)} {fmtClock(e.clock)}</span>
                    <span className="what">{describe(e, pmap, g.opponent)}</span>
                    <button className="btn icon sm ghost" aria-label="Delete event" onClick={() => mut((x) => { x.events = x.events.filter((y) => y.id !== e.id); })}><Trash2 size={14} /></button>
                  </div>
                );
              })}
              {g.events.length === 0 && <div className="muted" style={{ padding: 10 }}>No plays yet. Start the clock with Space.</div>}
            </div>
          </Card>
        </div>
      </div>
      {clockEdit && <ClockModal g={g} s={s} onClose={() => setClockEdit(false)} onSave={(c, p) => mut((x) => { x.clock = c; x.period = p; x.clockRunning = false; x.clockStartedAt = undefined; })} />}
    </div>
  );
}

function ClockFace({ g, onClick }: { g: Game; onClick: () => void }) {
  useNow(g.clockRunning ? 100 : 1000);
  const c = liveClock(g);
  return (
    <div className={`sb-clock num ${g.clockRunning ? 'running' : ''}`} onClick={onClick} style={{ cursor: 'pointer' }} title="Tap or press Space to start/stop">
      {fmtClock(c)}
    </div>
  );
}

function FollowUp({ title, children, onSkip }: { title: string; children: React.ReactNode; onSkip: () => void }) {
  return (
    <div style={{ marginBottom: 12, padding: 12, borderRadius: 14, border: '1px solid var(--gold-a3)', background: 'var(--gold-a1)', animation: 'rise .25s both' }}>
      <div className="row between" style={{ marginBottom: 8 }}>
        <span className="eyebrow">{title}</span>
        <button className="btn sm ghost" onClick={onSkip}>Skip</button>
      </div>
      <div className="row wrap" style={{ gap: 6 }}>{children}</div>
    </div>
  );
}

function ClockModal({ g, s, onClose, onSave }: { g: Game; s: Settings; onClose: () => void; onSave: (clock: number, period: number) => void }) {
  const c = liveClock(g);
  const [m, setM] = useState(Math.floor(c / 60));
  const [sec, setSec] = useState(Math.floor(c % 60));
  const [p, setP] = useState(g.period);
  return (
    <Modal title="Set clock" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn gold" onClick={() => { onSave(Math.min(m * 60 + sec, periodLen(s, p)), p); onClose(); }}>Set</button></>}>
      <div className="row" style={{ justifyContent: 'center', gap: 24 }}>
        {[
          ['Period', p, setP, 1, s.periods + 4, (v: number) => periodName(s, v)],
          ['Min', m, setM, 0, s.periodMinutes, (v: number) => String(v)],
          ['Sec', sec, setSec, 0, 59, (v: number) => String(v).padStart(2, '0')],
        ].map(([l, v, set, lo, hi, f]: any) => (
          <div key={l} style={{ textAlign: 'center' }}>
            <div className="eyebrow">{l}</div>
            <button className="btn icon ghost" onClick={() => set(Math.min(hi, v + 1))}><Plus /></button>
            <div className="display num" style={{ fontSize: 56 }}>{f(v)}</div>
            <button className="btn icon ghost" onClick={() => set(Math.max(lo, v - 1))}><Minus /></button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function describe(e: GameEvent, pmap: Record<string, Player>, opp: string) {
  const p = e.playerId ? pmap[e.playerId] : undefined;
  const who = p ? `#${p.number} ${p.last}` : '';
  switch (e.type) {
    case 'shot': return `${who} ${e.made ? 'makes' : 'misses'} ${e.value === 3 ? 'a three' : 'a two'}`;
    case 'ft': return `${who} ${e.made ? 'makes' : 'misses'} a free throw`;
    case 'oreb': return `${who} offensive rebound`;
    case 'dreb': return `${who} defensive rebound`;
    case 'ast': return `${who} assist`;
    case 'stl': return `${who} steal`;
    case 'blk': return `${who} block`;
    case 'to': return `${who} turnover`;
    case 'foul': return `${who} foul`;
    case 'sub': return `Sub: ${(e.in || []).map((i) => '#' + pmap[i]?.number).join(', ')} in for ${(e.out || []).map((i) => '#' + pmap[i]?.number).join(', ')}`;
    case 'timeout': return `Timeout, ${e.team === 'them' ? opp : 'Raiders'}`;
    case 'opp':
      if (e.oppKind === 'score') return `${opp} +${e.value}`;
      if (e.oppKind === 'miss') return `${opp} miss${e.value === 1 ? 'es a free throw' : ''}`;
      if (e.oppKind === 'to') return `${opp} turnover`;
      return `${opp} foul`;
    default: return e.type;
  }
}
