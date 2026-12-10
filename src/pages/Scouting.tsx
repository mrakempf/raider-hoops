import { useState, useMemo } from 'react';
import { Plus, ArrowLeft, Binoculars, Flame, Trash2, Printer, Swords, Shield, Camera, KeyRound, Users, PenTool, X, BarChart3, Target, AlertTriangle, ThumbsUp, TrendingDown, Dumbbell } from 'lucide-react';
import { opponentAnalysis } from '../insights';
import { InsightColumn, addDrillToNextPractice, buildPracticeFrom } from '../components/Insights';
import { useData, update, uid, stampTeam } from '../store';
import { PageHead, Card, go, fmtDate, todayISO, Empty, Modal, Field } from '../ui';
import { PlayDiagram } from '../components/PlayDiagram';
import { RosterImport } from '../components/RosterImport';
import type { Scout, OppStats } from '../types';

export default function Scouting({ id }: { id?: string }) {
  const { scouts } = useData();
  if (id) {
    const s = scouts.find((x) => x.id === id);
    if (!s) return <div className="page"><Empty icon={<Binoculars />} title="Report not found" /></div>;
    return <Report s={s} />;
  }
  return <ScoutList />;
}

function ScoutList() {
  const { scouts, games } = useData();
  const today = todayISO();
  const create = () => {
    const nid = uid();
    update((d) => d.scouts.unshift({ ...stampTeam(), id: nid, opponent: 'New opponent', record: '', coach: '', style: '', offense: '', defense: '', keyPlayers: [], keys: [], playIds: [], updated: today }));
    go(`scouting/${nid}`);
  };
  return (
    <div className="page">
      <PageHead eyebrow="Prepare" title={<><span className="gold-text">Scouting</span> Reports</>}>
        <button className="btn edit-only gold" onClick={create}><Plus /> New report</button>
      </PageHead>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
        {scouts.map((s, i) => {
          const g = games.filter((x) => x.opponent === s.opponent && x.status !== 'final' && x.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
          const threat = s.keyPlayers.filter((p) => p.threat === 3);
          return (
            <div key={s.id} className="card hover" style={{ padding: 22, cursor: 'pointer', animation: `rise .4s ${i * 40}ms both`, overflow: 'hidden' }} onClick={() => go(`scouting/${s.id}`)}>
              <div className="display" style={{ position: 'absolute', right: -6, top: -26, fontSize: 130, color: 'rgba(197,179,88,0.06)' }}>{s.opponent[0]}</div>
              <div className="eyebrow">{g ? `Play ${fmtDate(g.date)}` : 'Opponent'}</div>
              <div className="display" style={{ fontSize: 38, marginTop: 6 }}>{s.opponent}</div>
              <div className="row" style={{ gap: 6, marginTop: 8 }}>
                {s.record && <span className="chip gold">{s.record}</span>}
                <span className="chip">{s.keyPlayers.length} key players</span>
                <span className="chip">{s.keys.length} keys</span>
              </div>
              <div className="muted" style={{ marginTop: 12, fontSize: 13 }}>{s.style}</div>
              {threat.length > 0 && <div style={{ marginTop: 10, fontSize: 13 }}><Flame size={13} color="var(--loss)" style={{ verticalAlign: -2 }} /> Stop: {threat.map((t) => `#${t.number} ${t.name}`).join(', ')}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Report({ s }: { s: Scout }) {
  const { plays, games, settings } = useData();
  const [picking, setPicking] = useState(false);
  const [key, setKey] = useState('');
  const [importing, setImporting] = useState(false);
  const mut = (fn: (x: Scout) => void) => update((d) => { const x = d.scouts.find((y) => y.id === s.id)!; fn(x); x.updated = todayISO(); });
  const linked = plays.filter((p) => s.playIds.includes(p.id));
  const next = games.filter((g) => g.opponent === s.opponent && g.status === 'scheduled').sort((a, b) => a.date.localeCompare(b.date))[0];

  return (
    <div className="page">
      {importing && (
        <RosterImport
          title={`Import ${s.opponent} roster`}
          onClose={() => setImporting(false)}
          takenNumbers={s.keyPlayers.map((p) => p.number)}
          onImport={(rows) => mut((x) => { rows.forEach((r) => x.keyPlayers.push({ id: uid(), number: r.number.trim(), name: [r.first, r.last].filter(Boolean).join(' ').trim(), pos: r.pos, threat: 1, notes: '' })); })}
        />
      )}
      <div className="row between no-print" style={{ marginBottom: 10 }}>
        <button className="btn ghost sm" onClick={() => go('scouting')}><ArrowLeft /> All reports</button>
        <div className="row">
          <button className="btn sm" onClick={() => window.print()}><Printer /> Print for the team</button>
          <button className="btn edit-only sm danger" onClick={() => { if (confirm('Delete this scouting report?')) { update((d) => { d.scouts = d.scouts.filter((x) => x.id !== s.id); }); go('scouting'); } }}><Trash2 /></button>
        </div>
      </div>

      <section className="hero" style={{ marginBottom: 18 }}>
        <div className="display" style={{ position: 'absolute', right: 30, top: '50%', transform: 'translateY(-50%)', fontSize: 260, lineHeight: 1, color: 'rgba(197,179,88,0.07)' }}>{s.opponent.slice(0, 2)}</div>
        <div style={{ position: 'relative' }}>
          <div className="eyebrow">Scouting report{next ? ` · ${fmtDate(next.date, { weekday: 'long', month: 'short', day: 'numeric' })}, ${next.time}` : ''} · updated {fmtDate(s.updated)}</div>
          <input className="input bare display" style={{ fontSize: 'clamp(52px, 7vw, 100px)', height: 'auto', lineHeight: 1.05, marginTop: 8, padding: 0, fontFamily: 'var(--display)', color: 'var(--gold-hi)', textShadow: '0 2px 30px rgba(197,179,88,.25)' }} value={s.opponent} onChange={(e) => mut((x) => { x.opponent = e.target.value; })} />
          <div className="grid g3" style={{ gap: 14, maxWidth: 820, marginTop: 12 }}>
            <Field label="Record"><input className="input" value={s.record} onChange={(e) => mut((x) => { x.record = e.target.value; })} /></Field>
            <Field label="Head coach"><input className="input" value={s.coach} onChange={(e) => mut((x) => { x.coach = e.target.value; })} /></Field>
            <Field label="Style in a sentence"><input className="input" value={s.style} onChange={(e) => mut((x) => { x.style = e.target.value; })} /></Field>
          </div>
          {next && <button className="btn gold" style={{ marginTop: 16 }} onClick={() => go(`game/${next.id}`)}>Open game day</button>}
        </div>
      </section>

      <ScoutNumbers s={s} mut={mut} />

      <div className="grid g2" style={{ marginBottom: 18 }}>
        <Card title="Keys to the game" icon={<KeyRound />} className="gold-edge">
          {s.keys.map((k, i) => (
            <div key={i} className="row" style={{ padding: '10px 0', borderBottom: '1px solid var(--hair)', alignItems: 'flex-start' }}>
              <span className="display gold-text" style={{ fontSize: 30, width: 30, lineHeight: 1 }}>{i + 1}</span>
              <input className="input bare" style={{ fontSize: 16, fontWeight: 650 }} value={k} onChange={(e) => mut((x) => { x.keys[i] = e.target.value; })} />
              <button className="btn icon sm ghost no-print" onClick={() => mut((x) => { x.keys.splice(i, 1); })}><X /></button>
            </div>
          ))}
          <form className="row no-print" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); if (!key.trim()) return; mut((x) => { x.keys.push(key.trim()); }); setKey(''); }}>
            <input className="input" placeholder="Add a key…" value={key} onChange={(e) => setKey(e.target.value)} />
            <button className="btn edit-only icon outline"><Plus /></button>
          </form>
        </Card>
        <div className="col" style={{ gap: 18 }}>
          <Card title="Their offense" icon={<Swords />}>
            <textarea className="textarea" rows={4} value={s.offense} onChange={(e) => mut((x) => { x.offense = e.target.value; })} placeholder="Sets, actions, who they run things for, pace…" />
          </Card>
          <Card title="Their defense" icon={<Shield />}>
            <textarea className="textarea" rows={4} value={s.defense} onChange={(e) => mut((x) => { x.defense = e.target.value; })} placeholder="Man, zone, press, switching rules, weak spots…" />
          </Card>
        </div>
      </div>

      <Card title="Personnel" icon={<Users />} action={<div className="row" style={{ gap: 6 }}><button className="btn edit-only sm outline no-print" onClick={() => setImporting(true)}><Camera /> From photo</button><button className="btn edit-only sm outline no-print" onClick={() => mut((x) => { x.keyPlayers.push({ id: uid(), number: '', name: '', pos: '', threat: 2, notes: '' }); })}><Plus /> Add player</button></div>}>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
          {s.keyPlayers.sort((a, b) => b.threat - a.threat).map((p) => {
            const set = (fn: (x: typeof p) => void) => mut((x) => fn(x.keyPlayers.find((y) => y.id === p.id)!));
            return (
              <div key={p.id} style={{ padding: 16, borderRadius: 16, border: `1px solid ${p.threat === 3 ? 'rgba(236,106,94,.4)' : 'var(--hair-2)'}`, background: p.threat === 3 ? 'linear-gradient(180deg, rgba(236,106,94,.08), transparent)' : 'var(--s1)' }}>
                <div className="row">
                  <input className="input display" style={{ width: 66, fontFamily: 'var(--display)', fontSize: 30, textAlign: 'center', padding: 4 }} value={p.number} placeholder="#" onChange={(e) => set((x) => { x.number = e.target.value; })} />
                  <div className="grow">
                    <input className="input bare" style={{ fontWeight: 750, fontSize: 16, minHeight: 0 }} value={p.name} placeholder="Name" onChange={(e) => set((x) => { x.name = e.target.value; })} />
                    <div className="row" style={{ gap: 6 }}><input className="input bare faint" style={{ fontSize: 12, minHeight: 0, padding: '2px 0', flex: 1 }} value={p.pos} placeholder="Position" onChange={(e) => set((x) => { x.pos = e.target.value; })} /><input className="input bare faint" style={{ fontSize: 12, minHeight: 0, padding: '2px 0', width: 64, textAlign: 'right' }} inputMode="decimal" value={p.ppg ?? ''} placeholder="PPG" title="Points per game" onChange={(e) => set((x) => { const n = parseFloat(e.target.value); x.ppg = isFinite(n) ? n : undefined; })} />{p.ppg != null && <span className="faint" style={{ fontSize: 11 }}>ppg</span>}</div>
                  </div>
                  <div className="row" style={{ gap: 0 }} title="Threat level">
                    {[1, 2, 3].map((n) => (
                      <button key={n} className="btn icon sm ghost" onClick={() => set((x) => { x.threat = n as 1 | 2 | 3; })}>
                        <Flame size={16} color={n <= p.threat ? (p.threat === 3 ? 'var(--loss)' : 'var(--gold)') : 'var(--text-3)'} fill={n <= p.threat ? (p.threat === 3 ? 'var(--loss)' : 'var(--gold)') : 'none'} />
                      </button>
                    ))}
                  </div>
                </div>
                <textarea className="textarea" style={{ marginTop: 10, minHeight: 64 }} value={p.notes} placeholder="Tendencies and how we guard them" onChange={(e) => set((x) => { x.notes = e.target.value; })} />
                <button className="btn sm ghost no-print" style={{ marginTop: 6 }} onClick={() => mut((x) => { x.keyPlayers = x.keyPlayers.filter((y) => y.id !== p.id); })}><Trash2 size={13} /> Remove</button>
              </div>
            );
          })}
        </div>
      </Card>

      <div style={{ height: 18 }} />
      <Card title="Game plan: plays to run" icon={<PenTool />} action={<button className="btn edit-only sm outline no-print" onClick={() => setPicking(true)}><Plus /> Link plays</button>}>
        {linked.length === 0 && <div className="muted">Link plays from your playbook that attack this opponent.</div>}
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
          {linked.map((p) => (
            <div key={p.id} className="card hover play-card" onClick={() => go(`playbook/${p.id}`)}>
              <div className="court-frame" style={{ maxHeight: 200, overflow: 'hidden' }}><PlayDiagram court={p.court} frame={p.frames[0]} /></div>
              <div style={{ padding: 12 }}>
                <div className="eyebrow" style={{ fontSize: 10 }}>{p.category}</div>
                <div className="display" style={{ fontSize: 20 }}>{p.name}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {picking && (
        <Modal title="Link plays" onClose={() => setPicking(false)} footer={<button className="btn gold" onClick={() => setPicking(false)}>Done</button>}>
          <div className="col" style={{ gap: 6 }}>
            {plays.map((p) => {
              const on = s.playIds.includes(p.id);
              return (
                <button key={p.id} className={`tool ${on ? 'on' : ''}`} onClick={() => mut((x) => { x.playIds = on ? x.playIds.filter((y) => y !== p.id) : [...x.playIds, p.id]; })}>
                  <PenTool /> <span className="grow" style={{ textAlign: 'left' }}>{p.name}</span> <span className="faint">{p.category}</span>
                </button>
              );
            })}
          </div>
        </Modal>
      )}
    </div>
  );
}

const STAT_FIELDS: [keyof OppStats, string, string][] = [
  ['gp', 'Games', '7'], ['ppg', 'PPG', '55.0'], ['oppg', 'Allowed', '50.0'], ['fgPct', 'FG%', '42'], ['tpPct', '3P%', '32'], ['tpaPg', '3PA/g', '15'],
  ['ftPct', 'FT%', '65'], ['rpg', 'Reb/g', '30'], ['orpg', 'Off reb/g', '9'], ['topg', 'TO/g', '14'], ['spg', 'Stl/g', '7'], ['fpg', 'Fouls/g', '15'],
];

function ScoutNumbers({ s, mut }: { s: Scout; mut: (fn: (x: Scout) => void) => void }) {
  const data = useData();
  const a = useMemo(() => opponentAnalysis(s, data), [s, data]);
  const st = s.stats || {};
  return (
    <section className="card insights-card">
      <div className="card-hd">
        <h3><BarChart3 /> Their <span className="gold-text">numbers</span></h3>
        <span className="faint" style={{ fontSize: 12 }}>Season averages from MaxPreps, the league site, or your own charting</span>
      </div>
      <div className="opp-stats">
        {STAT_FIELDS.map(([k, label, ph]) => (
          <label key={k}>
            {label}
            <input className="input" inputMode="decimal" placeholder={ph} value={st[k] ?? ''} onChange={(e) => {
              const v = e.target.value.trim();
              const n = parseFloat(v);
              mut((x) => { x.stats = { ...(x.stats || {}), [k]: v === '' || !isFinite(n) ? undefined : n }; });
            }} />
          </label>
        ))}
      </div>

      {a.h2h && (
        <div className="h2h" style={{ marginTop: 16 }}>
          <span className="eyebrow" style={{ alignSelf: 'center' }}>Head to head</span>
          <span><b>{a.h2h.ppg.toFixed(1)}–{a.h2h.oppPpg.toFixed(1)}</b> avg score ({a.h2h.games} game{a.h2h.games > 1 ? 's' : ''})</span>
          <span><b>{a.h2h.their3}</b> their 3s</span>
          <span><b>{a.h2h.theirFt}</b> their FTs</span>
          <span><b>{a.h2h.theirTo.toFixed(1)}</b> their TO/g</span>
          {a.h2h.bestQ && <span>Their best quarter: <b>{a.h2h.bestQ}</b></span>}
        </div>
      )}

      {!a.hasData ? (
        <div className="faint" style={{ fontSize: 13, marginTop: 14 }}>Enter a few of their numbers (and key players' PPG below) to get strengths, weaknesses and a game plan to exploit them.</div>
      ) : (
        <>
          <div className="exploit-hero">
            <InsightColumn title="Exploit" icon={<Target size={16} />} tone="good" items={a.exploit} empty="Nothing obvious yet. Add more of their numbers." onAddDrill={addDrillToNextPractice} />
            <InsightColumn title="Watch out" icon={<AlertTriangle size={16} />} tone="bad" items={a.watch} empty="No mismatches against our weaknesses." onAddDrill={addDrillToNextPractice} />
          </div>
          <div className="exploit-hero">
            <InsightColumn title="What they do well" icon={<ThumbsUp size={16} />} tone="info" items={a.strengths} empty="No standout strengths in their numbers." showDrills={false} />
            <InsightColumn title="Where they're weak" icon={<TrendingDown size={16} />} tone="good" items={a.weaknesses} empty="No obvious weaknesses in their numbers." showDrills={false} />
          </div>
          <div className="row no-print" style={{ marginTop: 14, gap: 8, flexWrap: 'wrap' }}>
            {a.exploit.length > 0 && (
              <button className="btn outline sm" onClick={() => mut((x) => { a.exploit.slice(0, 3).forEach((i) => { if (!x.keys.includes(i.title)) x.keys.push(i.title); }); })}>
                <KeyRound size={14} /> Add top exploits to Keys
              </button>
            )}
            {[...a.watch, ...a.exploit].some((i) => i.drills?.length) && (
              <button className="btn edit-only gold sm" onClick={() => buildPracticeFrom([...a.watch, ...a.exploit], data.drills, `Prep: ${s.opponent}`)}>
                <Dumbbell size={14} /> Build {s.opponent} prep practice
              </button>
            )}
          </div>
          <div className="faint" style={{ fontSize: 11, marginTop: 10 }}>Cross-referenced with our own tracked numbers. Typical marks are rough Michigan varsity norms.</div>
        </>
      )}
    </section>
  );
}
