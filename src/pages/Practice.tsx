import { useEffect, useRef, useState } from 'react';
import { Plus, Play, Pause, SkipForward, SkipBack, X, Copy, Trash2, Search, GripVertical, ClipboardList, Printer, ArrowLeft, Minus, Clock } from 'lucide-react';
import { useData, update, uid, stampTeam } from '../store';
import { PageHead, Card, go, fmtDate, todayISO, toast, catClass, Empty, useNow, Portal } from '../ui';
import { Ring } from '../components/Charts';
import { addMin, fmt12 } from './Dashboard';
import { useCanEdit } from '../cloud';
import type { DrillCategory, Practice as PracticeT, PracticeBlock } from '../types';

export const CATEGORIES: DrillCategory[] = ['Warm-up', 'Ball Handling', 'Shooting', 'Offense', 'Defense', 'Transition', 'Rebounding', 'Conditioning', 'Special Situations', 'Scrimmage', 'Water / Talk'];

export default function Practice({ id, run }: { id?: string; run?: boolean }) {
  const { practices } = useData();
  const canEdit = useCanEdit();
  useEffect(() => {
    if (id === 'new' && canEdit) {
      const pid = uid();
      update((d) => d.practices.push({ ...stampTeam(), id: pid, date: todayISO(), start: '15:30', focus: '', blocks: [], notes: '' }));
      go(`practice/${pid}`);
    }
  }, [id]);
  if (!id || id === 'new') return <PracticeList />;
  const p = practices.find((x) => x.id === id);
  if (!p) return <div className="page"><Empty icon={<ClipboardList />} title="Practice not found" /></div>;
  return (
    <>
      <PracticeEditor p={p} />
      {run && canEdit && <Portal><Runner p={p} onExit={() => go(`practice/${p.id}`)} /></Portal>}
    </>
  );
}

function PracticeList() {
  const { practices } = useData();
  const today = todayISO();
  const sorted = [...practices].sort((a, b) => b.date.localeCompare(a.date));
  const upcoming = sorted.filter((p) => p.date >= today).reverse();
  const past = sorted.filter((p) => p.date < today);
  const dup = (p: PracticeT) => {
    const nid = uid();
    update((d) => d.practices.push({ ...structuredClone(p), id: nid, date: today, blocks: p.blocks.map((b) => ({ ...b, id: uid() })) }));
    toast('Practice copied to today');
    go(`practice/${nid}`);
  };
  const Item = ({ p }: { p: PracticeT }) => {
    const mins = p.blocks.reduce((a, b) => a + b.minutes, 0);
    return (
      <div className="card hover" style={{ padding: 18, cursor: 'pointer' }} onClick={() => go(`practice/${p.id}`)}>
        <div className="row between">
          <div>
            <div className="eyebrow">{fmtDate(p.date, { weekday: 'long', month: 'short', day: 'numeric' })}{p.date === today ? ' · Today' : ''}</div>
            <div style={{ fontSize: 19, fontWeight: 750, marginTop: 4 }}>{p.focus || 'Practice'}</div>
            <div className="muted" style={{ fontSize: 13 }}>{fmt12(p.start)} – {fmt12(addMin(p.start, mins))} · {mins} min · {p.blocks.length} blocks</div>
          </div>
          <div className="row" onClick={(e) => e.stopPropagation()}>
            <button className="btn edit-only sm ghost" onClick={() => dup(p)} title="Copy to today"><Copy /></button>
            <button className="btn edit-only sm gold" onClick={() => go(`practice/${p.id}/run`)}><Play /> Run</button>
          </div>
        </div>
        <div style={{ display: 'flex', height: 8, borderRadius: 6, overflow: 'hidden', gap: 2, marginTop: 14 }}>
          {p.blocks.map((b) => <div key={b.id} className={catClass(b.category)} style={{ flex: b.minutes, background: 'var(--c)', opacity: 0.85 }} />)}
        </div>
      </div>
    );
  };
  return (
    <div className="page">
      <PageHead eyebrow="Prepare" title={<>Practice <span className="gold-text">Planner</span></>}>
        <button className="btn edit-only gold" onClick={() => go('practice/new')}><Plus /> New practice</button>
      </PageHead>
      <div className="eyebrow" style={{ marginBottom: 10 }}>Coming up</div>
      <div className="grid g2" style={{ marginBottom: 28 }}>
        {upcoming.map((p) => <Item key={p.id} p={p} />)}
        {upcoming.length === 0 && <div className="card pad muted">Nothing planned yet.</div>}
      </div>
      {past.length > 0 && (
        <>
          <div className="eyebrow" style={{ marginBottom: 10, color: 'var(--text-3)' }}>Past practices</div>
          <div className="grid g2">{past.map((p) => <Item key={p.id} p={p} />)}</div>
        </>
      )}
    </div>
  );
}

function PracticeEditor({ p }: { p: PracticeT }) {
  const { drills } = useData();
  const canEdit = useCanEdit();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<DrillCategory | 'All'>('All');
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const mut = (fn: (x: PracticeT) => void) => update((d) => fn(d.practices.find((y) => y.id === p.id)!));
  const total = p.blocks.reduce((a, b) => a + b.minutes, 0);
  const byCat = CATEGORIES.map((c) => ({ c, m: p.blocks.filter((b) => b.category === c).reduce((a, b) => a + b.minutes, 0) })).filter((x) => x.m);
  const lib = drills.filter((d) => (cat === 'All' || d.category === cat) && d.name.toLowerCase().includes(q.toLowerCase()));

  const addBlock = (b: Omit<PracticeBlock, 'id'>) => mut((x) => x.blocks.push({ id: uid(), ...b }));
  const move = (from: number, to: number) => mut((x) => { const [b] = x.blocks.splice(from, 1); x.blocks.splice(to, 0, b); });
  let t = 0;

  return (
    <div className="page">
      <button className="btn ghost sm no-print" onClick={() => go('practice')} style={{ marginBottom: 10 }}><ArrowLeft /> All practices</button>
      <div className="page-head">
        <div className="grow">
          <div className="row" style={{ gap: 10 }}>
            <input className="input" type="date" readOnly={!canEdit} value={p.date} onChange={(e) => mut((x) => { x.date = e.target.value; })} style={{ width: 170 }} />
            <input className="input" type="time" readOnly={!canEdit} value={p.start} onChange={(e) => mut((x) => { x.start = e.target.value; })} style={{ width: 130 }} />
          </div>
          <input className="input bare page-title" style={{ fontSize: 'clamp(30px, 3.6vw, 48px)', marginTop: 10, fontFamily: 'var(--display)', textTransform: 'uppercase' }} placeholder="Practice focus…" readOnly={!canEdit} value={p.focus} onChange={(e) => mut((x) => { x.focus = e.target.value; })} />
        </div>
        <div className="page-actions">
          <button className="btn edit-only danger" onClick={() => { if (confirm('Delete this practice plan?')) { update((d) => { d.practices = d.practices.filter((x) => x.id !== p.id); }); go('practice'); } }}><Trash2 /></button>
          <button className="btn" onClick={() => window.print()}><Printer /> Print</button>
          <button className="btn edit-only gold lg" disabled={!p.blocks.length} onClick={() => go(`practice/${p.id}/run`)}><Play /> Run practice</button>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: canEdit ? 'minmax(0, 1.5fr) minmax(300px, 1fr)' : 'minmax(0, 1fr)', gap: 18 }}>
        <div className="col" style={{ gap: 16 }}>
          <div className="card pad">
            <div className="row between" style={{ marginBottom: 12 }}>
              <div className="row" style={{ gap: 20 }}>
                <div className="stat"><span className="l">Total</span><span className="v gold-text" style={{ fontSize: 34 }}>{total}<span style={{ fontSize: 16 }}> min</span></span></div>
                <div className="stat"><span className="l">Ends</span><span className="v" style={{ fontSize: 34 }}>{fmt12(addMin(p.start, total))}</span></div>
              </div>
              <div className="row wrap" style={{ gap: 6, justifyContent: 'flex-end', maxWidth: 380 }}>
                {byCat.map(({ c, m }) => (
                  <span key={c} className={`chip ${catClass(c)}`}><i className="dot" style={{ background: 'var(--c)' }} /> {c} {m}′</span>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', height: 10, borderRadius: 6, overflow: 'hidden', gap: 2 }}>
              {p.blocks.map((b) => <div key={b.id} className={catClass(b.category)} style={{ flex: b.minutes, background: 'var(--c)' }} title={b.name} />)}
            </div>
          </div>

          <div className="col" style={{ gap: 8 }}>
            {p.blocks.map((b, i) => {
              const start = addMin(p.start, t);
              t += b.minutes;
              const drill = drills.find((d) => d.id === b.drillId);
              return (
                <div
                  key={b.id}
                  className={`tl-block ${catClass(b.category)} ${drag === i ? 'dragging' : ''} ${over === i && drag !== i ? 'over' : ''}`}
                  draggable={canEdit}
                  onDragStart={() => setDrag(i)}
                  onDragOver={(e) => { e.preventDefault(); setOver(i); }}
                  onDragEnd={() => { setDrag(null); setOver(null); }}
                  onDrop={() => { if (drag !== null && drag !== i) move(drag, i); setDrag(null); setOver(null); }}
                  style={{ animation: `rise .35s ${i * 25}ms both` }}
                >
                  <div className="tl-time">
                    <div>{fmt12(start)}</div>
                    <GripVertical size={16} className="faint" style={{ marginTop: 6, cursor: 'grab' }} />
                  </div>
                  <div className="tl-swatch" style={{ background: 'var(--c)' }} />
                  <div style={{ minWidth: 0 }}>
                    <input className="input bare" style={{ fontWeight: 700, fontSize: 15, minHeight: 0, padding: '2px 0' }} readOnly={!canEdit} value={b.name} onChange={(e) => mut((x) => { x.blocks[i].name = e.target.value; })} />
                    <div className="faint" style={{ fontSize: 11.5, letterSpacing: '.06em', textTransform: 'uppercase', fontWeight: 650 }}>{b.category}</div>
                    {drill && drill.points.length > 0 && <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{drill.points.join(' · ')}</div>}
                    {(canEdit || b.notes) && <input className="input bare" style={{ fontSize: 13, minHeight: 0, padding: '4px 0', color: 'var(--gold-hi)' }} placeholder="+ coaching note" readOnly={!canEdit} value={b.notes} onChange={(e) => mut((x) => { x.blocks[i].notes = e.target.value; })} />}
                  </div>
                  <div className="row" style={{ alignItems: 'flex-start', gap: 4 }}>
                    <button className="btn edit-only icon sm ghost" onClick={() => mut((x) => { x.blocks[i].minutes = Math.max(1, x.blocks[i].minutes - 1); })} aria-label="Less time"><Minus /></button>
                    <div className="display num" style={{ fontSize: 26, minWidth: 34, textAlign: 'center' }}>{b.minutes}<span style={{ fontSize: 12, color: 'var(--text-3)' }}>′</span></div>
                    <button className="btn edit-only icon sm ghost" onClick={() => mut((x) => { x.blocks[i].minutes += 1; })} aria-label="More time"><Plus /></button>
                    <button className="btn edit-only icon sm ghost" onClick={() => mut((x) => { x.blocks.splice(i, 1); })} aria-label="Remove block"><X /></button>
                  </div>
                </div>
              );
            })}
            {p.blocks.length === 0 && <div className="card pad muted" style={{ textAlign: 'center' }}>{canEdit ? 'Add drills from the library to build your practice →' : 'No drills planned yet.'}</div>}
            <button className="btn edit-only ghost" style={{ alignSelf: 'flex-start' }} onClick={() => addBlock({ name: 'New block', category: 'Offense', minutes: 5, notes: '' })}><Plus /> Custom block</button>
          </div>

          <Card title="Practice notes">
            <textarea className="textarea" readOnly={!canEdit} placeholder="Attendance, injuries, what went well, what to carry into tomorrow…" value={p.notes} onChange={(e) => mut((x) => { x.notes = e.target.value; })} />
          </Card>
        </div>

        <div className="no-print edit-only">
          <div className="card" style={{ position: 'sticky', top: 20 }}>
            <div className="card-hd"><h3>Drill library</h3><button className="btn sm ghost" onClick={() => go('drills')}>Manage</button></div>
            <div className="card-bd">
              <div className="row" style={{ position: 'relative', marginBottom: 10 }}>
                <Search size={15} style={{ position: 'absolute', left: 12, color: 'var(--text-3)' }} />
                <input className="input" style={{ paddingLeft: 34 }} placeholder="Search drills" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <div className="row wrap" style={{ gap: 5, marginBottom: 12 }}>
                {(['All', ...CATEGORIES] as const).map((c) => (
                  <button key={c} className={`chip btnish ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>
                ))}
              </div>
              <div className="col" style={{ gap: 6, maxHeight: 'calc(100vh - 290px)', overflow: 'auto' }}>
                {lib.map((d) => (
                  <button key={d.id} className={`tool ${catClass(d.category)}`} style={{ height: 'auto', padding: '10px 12px', textAlign: 'left' }} onClick={() => { addBlock({ drillId: d.id, name: d.name, category: d.category, minutes: d.minutes, notes: '' }); toast(`${d.name} added`); }}>
                    <i className="dot" style={{ background: 'var(--c)', flex: 'none' }} />
                    <span className="grow">
                      <span style={{ display: 'block', color: 'var(--text)' }}>{d.name}</span>
                      <span className="faint" style={{ fontSize: 11.5 }}>{d.category}</span>
                    </span>
                    <span className="faint num">{d.minutes}′</span>
                    <Plus size={15} style={{ color: 'var(--gold)' }} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------- Runner ----------------
function horn(ctx: AudioContext | null, long = false) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sawtooth';
  o2.type = 'square';
  o.frequency.value = 220;
  o2.frequency.value = 277;
  g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.03);
  g.gain.setValueAtTime(0.25, ctx.currentTime + (long ? 1.1 : 0.5));
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + (long ? 1.3 : 0.7));
  o.connect(g); o2.connect(g); g.connect(ctx.destination);
  o.start(); o2.start();
  o.stop(ctx.currentTime + (long ? 1.4 : 0.8));
  o2.stop(ctx.currentTime + (long ? 1.4 : 0.8));
}

function Runner({ p, onExit }: { p: PracticeT; onExit: () => void }) {
  const { drills } = useData();
  const [idx, setIdx] = useState(0);
  const [remaining, setRemaining] = useState(p.blocks[0]?.minutes * 60 || 0);
  const [running, setRunning] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  const last = useRef(Date.now());
  const now = useNow(1000);
  const b = p.blocks[idx];
  const nextB = p.blocks[idx + 1];
  const drill = drills.find((d) => d.id === b?.drillId);
  const elapsedTotal = p.blocks.slice(0, idx).reduce((a, x) => a + x.minutes * 60, 0) + (b ? b.minutes * 60 - remaining : 0);
  const total = p.blocks.reduce((a, x) => a + x.minutes * 60, 0);

  useEffect(() => {
    if (!running) return;
    last.current = Date.now();
    const i = setInterval(() => {
      const n = Date.now();
      const dt = (n - last.current) / 1000;
      last.current = n;
      setRemaining((r) => r - dt);
    }, 250);
    return () => clearInterval(i);
  }, [running]);

  useEffect(() => {
    if (remaining <= 10.2 && remaining > 9.8 && running) horn(ctx.current);
    if (remaining <= 0 && running) {
      horn(ctx.current, true);
      if (idx < p.blocks.length - 1) {
        setIdx(idx + 1);
        setRemaining(p.blocks[idx + 1].minutes * 60);
      } else {
        setRunning(false);
        setRemaining(0);
        toast('Practice complete. Great work!');
      }
    }
  }, [remaining]); // eslint-disable-line

  const jump = (i: number) => {
    if (i < 0 || i >= p.blocks.length) return;
    setIdx(i);
    setRemaining(p.blocks[i].minutes * 60);
  };
  const toggle = () => {
    if (!ctx.current) ctx.current = new AudioContext();
    setRunning((r) => !r);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === 'Space') { e.preventDefault(); toggle(); }
      if (e.key === 'ArrowRight') jump(idx + 1);
      if (e.key === 'ArrowLeft') jump(idx - 1);
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  if (!b) return null;
  const r = Math.max(0, remaining);
  const mm = Math.floor(r / 60);
  const ss = Math.floor(r % 60);
  const urgent = r <= 30;

  return (
    <div className="runner">
      <div className="row between" style={{ padding: '22px 30px' }}>
        <div className="row" style={{ gap: 14 }}>
          <img src={import.meta.env.BASE_URL + 'raider-logo.png'} width={44} className="logo" alt="" />
          <div>
            <div className="eyebrow">{p.focus || 'Practice'}</div>
            <div className="muted num" style={{ fontSize: 13 }}>Block {idx + 1} of {p.blocks.length} · {Math.round((total - elapsedTotal) / 60)} min left in practice</div>
          </div>
        </div>
        <div className="row" style={{ gap: 18 }}>
          <span className="display num" style={{ fontSize: 30, color: 'var(--text-2)' }}><Clock size={18} style={{ marginRight: 8 }} />{new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
          <button className="btn icon ghost" onClick={onExit} aria-label="Exit"><X /></button>
        </div>
      </div>

      <div style={{ display: 'grid', placeItems: 'center', padding: 20 }}>
        <div className={catClass(b.category)} style={{ textAlign: 'center' }}>
          <span className="chip" style={{ background: 'color-mix(in srgb, var(--c) 18%, transparent)', color: 'var(--c)', borderColor: 'color-mix(in srgb, var(--c) 40%, transparent)', height: 30, fontSize: 13 }}>{b.category}</span>
          <div className="display" style={{ fontSize: 'clamp(40px, 6vw, 84px)', marginTop: 14 }}>{b.name}</div>
          <div style={{ display: 'grid', placeItems: 'center', marginTop: 10 }}>
            <Ring pct={1 - r / (b.minutes * 60)} size={Math.min(window.innerHeight * 0.48, 460)} stroke={12}>
              <div className={`big num ${urgent ? '' : 'gold-text'}`} style={{ color: urgent ? 'var(--loss)' : undefined, fontSize: 'clamp(90px, 13vw, 190px)' }}>{mm}:{String(ss).padStart(2, '0')}</div>
              {!running && <div className="eyebrow" style={{ color: 'var(--text-3)' }}>Paused · Space to start</div>}
            </Ring>
          </div>
          {(b.notes || drill?.points.length) && (
            <div className="row wrap" style={{ justifyContent: 'center', gap: 8, marginTop: 14, maxWidth: 900 }}>
              {b.notes && <span className="chip gold" style={{ height: 30, fontSize: 14 }}>{b.notes}</span>}
              {drill?.points.map((pt) => <span key={pt} className="chip" style={{ height: 30, fontSize: 14 }}>{pt}</span>)}
            </div>
          )}
        </div>
      </div>

      <div className="row between" style={{ padding: '18px 30px 28px', borderTop: '1px solid var(--hair)', background: 'rgba(0,0,0,.4)' }}>
        <div className="grow">
          {nextB ? (
            <>
              <div className="eyebrow" style={{ color: 'var(--text-3)' }}>Up next</div>
              <div style={{ fontSize: 22, fontWeight: 750 }}>{nextB.name} <span className="faint">· {nextB.minutes} min</span></div>
            </>
          ) : (
            <div className="eyebrow">Last block</div>
          )}
        </div>
        <div className="row" style={{ gap: 10 }}>
          <button className="btn lg icon" onClick={() => jump(idx - 1)} aria-label="Previous block"><SkipBack /></button>
          <button className="btn lg" onClick={() => setRemaining((x) => x + 60)}>+1 min</button>
          <button className="btn gold lg" style={{ minWidth: 150 }} onClick={toggle}>{running ? <><Pause /> Pause</> : <><Play /> {elapsedTotal > 0 ? 'Resume' : 'Start'}</>}</button>
          <button className="btn lg icon" onClick={() => jump(idx + 1)} aria-label="Next block"><SkipForward /></button>
        </div>
        <div className="grow" style={{ display: 'flex', gap: 3, height: 8, marginLeft: 30 }}>
          {p.blocks.map((x, i) => (
            <div key={x.id} className={catClass(x.category)} style={{ flex: x.minutes, borderRadius: 4, background: 'var(--c)', opacity: i < idx ? 0.25 : i === idx ? 1 : 0.55, cursor: 'pointer' }} onClick={() => jump(i)} title={x.name} />
          ))}
        </div>
      </div>
    </div>
  );
}
