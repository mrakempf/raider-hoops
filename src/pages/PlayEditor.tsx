import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, MousePointer2, Circle, X as XIcon, CircleDot, Triangle, MoveUpRight, Waves, Minus, Eraser, Plus, Play as PlayIcon, Pause, Copy, Trash2, Star, Maximize2, ChevronLeft, ChevronRight, Spline, RotateCcw } from 'lucide-react';
import { useData, update, uid } from '../store';
import { go, toast, Empty, Field, Portal } from '../ui';
import { PlayDiagram } from '../components/PlayDiagram';
import { toCourt } from '../components/Court';
import { PLAY_CATS } from './Playbook';
import { useCanEdit } from '../cloud';
import type { Frame, Line, LineKind, Play, PlayCategory, Token, TokenKind } from '../types';

type Tool = 'select' | 'O' | 'X' | 'ball' | 'cone' | LineKind | 'erase';
const TOOLS: { t: Tool; label: string; icon: any; key: string }[] = [
  { t: 'select', label: 'Move', icon: MousePointer2, key: 'V' },
  { t: 'O', label: 'Offense', icon: Circle, key: 'O' },
  { t: 'X', label: 'Defense', icon: XIcon, key: 'X' },
  { t: 'ball', label: 'Ball', icon: CircleDot, key: 'B' },
  { t: 'cone', label: 'Cone', icon: Triangle, key: 'K' },
  { t: 'cut', label: 'Cut', icon: MoveUpRight, key: 'C' },
  { t: 'pass', label: 'Pass', icon: Spline, key: 'P' },
  { t: 'dribble', label: 'Dribble', icon: Waves, key: 'D' },
  { t: 'screen', label: 'Screen', icon: Minus, key: 'S' },
  { t: 'erase', label: 'Erase', icon: Eraser, key: 'E' },
];

/** Build the next frame: players move to the end of their lines, the ball follows passes and dribbles. */
function advance(f: Frame): Frame {
  const tokens = f.tokens.map((t) => ({ ...t, id: uid() }));
  const near = (a: { x: number; y: number }, b: { x: number; y: number }, r = 1.8) => Math.hypot(a.x - b.x, a.y - b.y) < r;
  const ball = tokens.find((t) => t.kind === 'ball');
  const holderIdx = ball ? f.tokens.findIndex((t) => t.kind === 'O' && near(t, ball, 3)) : -1;
  f.tokens.forEach((t, i) => {
    if (t.kind !== 'O' && t.kind !== 'X') return;
    const l = f.lines.find((x) => x.kind !== 'pass' && near(x.pts[0], t));
    if (l) {
      const e = l.pts[l.pts.length - 1];
      tokens[i].x = e.x;
      tokens[i].y = e.y;
    }
  });
  if (ball) {
    const holder = holderIdx >= 0 ? f.tokens[holderIdx] : null;
    const pass = holder ? f.lines.find((x) => x.kind === 'pass' && near(x.pts[0], holder, 2.2)) : null;
    if (pass) {
      const e = pass.pts[pass.pts.length - 1];
      const rcv = tokens.find((t) => t.kind === 'O' && near(t, e, 2.5));
      ball.x = (rcv?.x ?? e.x) + 1.5;
      ball.y = (rcv?.y ?? e.y) + 1.4;
    } else if (holder) {
      ball.x = tokens[holderIdx].x + (ball.x - holder.x);
      ball.y = tokens[holderIdx].y + (ball.y - holder.y);
    }
  }
  return { id: uid(), tokens, lines: [], caption: '' };
}

export default function PlayEditor({ id }: { id: string }) {
  const { plays } = useData();
  const play = plays.find((p) => p.id === id);
  if (!play) return <div className="page"><Empty icon={<XIcon />} title="Play not found" /></div>;
  return <Editor play={play} />;
}

function Editor({ play }: { play: Play }) {
  const [fi, setFi] = useState(0);
  const [tool, setTool] = useState<Tool>('select');
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; dx: number; dy: number } | null>(null);
  const [draft, setDraft] = useState<Line | null>(null);
  const [anim, setAnim] = useState<number | null>(null); // progress across frames
  const [present, setPresent] = useState(false);
  const canEdit = useCanEdit();
  const svgRef = useRef<SVGSVGElement>(null);
  const frameIdx = Math.min(fi, play.frames.length - 1);
  const frame = play.frames[frameIdx];

  const mutPlay = (fn: (p: Play) => void) => update((d) => fn(d.plays.find((x) => x.id === play.id)!));
  const mutFrame = (fn: (f: Frame) => void) => mutPlay((p) => fn(p.frames[frameIdx]));

  // Animation loop
  useEffect(() => {
    if (anim === null) return;
    let raf = 0;
    let last = performance.now();
    const step = (t: number) => {
      const dt = (t - last) / 1000;
      last = t;
      setAnim((a) => {
        if (a === null) return null;
        const n = a + dt / 1.9;
        if (n >= play.frames.length - 1 + 0.6) return null;
        return n;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [anim === null, play.frames.length]); // eslint-disable-line

  const animating = anim !== null;
  const aIdx = animating ? Math.min(Math.floor(anim!), play.frames.length - 1) : frameIdx;
  const frac = animating ? anim! - Math.floor(anim!) : 0;
  const tTween = animating ? Math.max(0, Math.min(1, (frac - 0.25) / 0.75)) : 0;
  const shownFrame = animating ? play.frames[aIdx] : frame;
  const nextFrame = animating ? play.frames[aIdx + 1] : undefined;

  // Drag override
  const displayFrame: Frame = drag
    ? { ...shownFrame, tokens: shownFrame.tokens.map((t) => (t.id === drag.id ? { ...t, x: drag.x, y: drag.y } : t)) }
    : draft
      ? { ...shownFrame, lines: [...shownFrame.lines, draft] }
      : shownFrame;

  const pt = (e: { clientX: number; clientY: number }) => toCourt(svgRef.current!, e);
  const snap = (p: { x: number; y: number }, kinds: TokenKind[]) => {
    const t = frame.tokens.filter((x) => kinds.includes(x.kind)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    return t && Math.hypot(t.x - p.x, t.y - p.y) < 2.5 ? { x: t.x, y: t.y } : p;
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (animating) return;
    const p = pt(e);
    if (tool === 'O' || tool === 'X') {
      const used = frame.tokens.filter((t) => t.kind === tool).map((t) => t.label);
      const label = ['1', '2', '3', '4', '5'].find((l) => !used.includes(l)) || '';
      mutFrame((f) => f.tokens.push({ id: uid(), kind: tool, label, x: p.x, y: p.y }));
    } else if (tool === 'ball' || tool === 'cone') {
      mutFrame((f) => {
        if (tool === 'ball') f.tokens = f.tokens.filter((t) => t.kind !== 'ball');
        f.tokens.push({ id: uid(), kind: tool, label: '', x: p.x, y: p.y });
      });
    } else if (['cut', 'pass', 'dribble', 'screen'].includes(tool)) {
      svgRef.current!.setPointerCapture(e.pointerId);
      const s = snap(p, ['O', 'X']);
      setDraft({ id: uid(), kind: tool as LineKind, pts: [s] });
    } else if (tool === 'select') {
      setSel(null);
    }
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drag) {
      const p = pt(e);
      setDrag({ ...drag, x: p.x - drag.dx, y: p.y - drag.dy });
    } else if (draft) {
      const p = pt(e);
      const last = draft.pts[draft.pts.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) > 1.1) setDraft({ ...draft, pts: [...draft.pts, p] });
    }
  };
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drag) {
      const d = drag;
      mutFrame((f) => {
        const t = f.tokens.find((x) => x.id === d.id);
        if (t) { t.x = Math.round(d.x * 10) / 10; t.y = Math.round(d.y * 10) / 10; }
      });
      setDrag(null);
    } else if (draft) {
      let pts = draft.pts;
      const end = pt(e);
      pts = [...pts, draft.kind === 'pass' ? snap(end, ['O']) : end];
      // simplify: keep every other point on long strokes
      if (pts.length > 8) pts = pts.filter((_, i) => i === 0 || i === pts.length - 1 || i % 2 === 0);
      if (Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) > 1.5) {
        const l = { ...draft, pts: pts.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })) };
        mutFrame((f) => f.lines.push(l));
      }
      setDraft(null);
    }
  };
  const tokenDown = (t: Token, e: React.PointerEvent) => {
    if (animating) return;
    if (tool === 'erase') {
      e.stopPropagation();
      mutFrame((f) => { f.tokens = f.tokens.filter((x) => x.id !== t.id); });
      return;
    }
    if (tool !== 'select') return;
    e.stopPropagation();
    svgRef.current!.setPointerCapture(e.pointerId);
    const p = pt(e);
    setSel(t.id);
    setDrag({ id: t.id, x: t.x, y: t.y, dx: p.x - t.x, dy: p.y - t.y });
  };
  const lineDown = (l: Line, e: React.PointerEvent) => {
    if (tool !== 'erase') return;
    e.stopPropagation();
    mutFrame((f) => { f.lines = f.lines.filter((x) => x.id !== l.id); });
  };

  const addFrame = () => {
    mutPlay((p) => p.frames.splice(frameIdx + 1, 0, advance(p.frames[frameIdx])));
    setFi(frameIdx + 1);
    toast('Next frame: players moved to the end of their lines');
  };
  const play_ = () => {
    if (animating) return setAnim(null);
    if (play.frames.length < 2) return toast('Add a second frame to animate');
    setAnim(0);
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); play_(); return; }
      if (e.key === 'ArrowRight') setFi(Math.min(play.frames.length - 1, frameIdx + 1));
      if (e.key === 'ArrowLeft') setFi(Math.max(0, frameIdx - 1));
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) mutFrame((f) => { f.tokens = f.tokens.filter((x) => x.id !== sel); });
      if (e.key === 'Escape') { setPresent(false); setAnim(null); }
      const tl = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
      if (tl && !e.ctrlKey && !e.metaKey) setTool(tl.t);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const diagram = (
    <PlayDiagram
      ref={svgRef}
      court={play.court}
      frame={displayFrame}
      next={nextFrame}
      t={tTween}
      onPointerDown={canEdit ? onDown : undefined}
      onPointerMove={canEdit ? onMove : undefined}
      onPointerUp={canEdit ? onUp : undefined}
      tokenDown={canEdit ? tokenDown : undefined}
      lineDown={canEdit ? lineDown : undefined}
      selected={sel}
      eraser={tool === 'erase'}
    />
  );

  if (present) {
    return (
      <Portal><div className="runner" style={{ gridTemplateRows: 'auto 1fr auto' }}>
        <div className="row between" style={{ padding: '18px 28px' }}>
          <div>
            <div className="eyebrow">{play.category}</div>
            <div className="display gold-text" style={{ fontSize: 44 }}>{play.name}</div>
          </div>
          <button className="btn icon ghost" onClick={() => setPresent(false)}><XIcon /></button>
        </div>
        <div style={{ display: 'grid', placeItems: 'center', minHeight: 0, padding: '0 20px' }}>
          <div className="court-frame" style={{ height: '100%', maxHeight: 'calc(100vh - 230px)', aspectRatio: play.court === 'half' ? '56/54' : '56/104' }}>{diagram}</div>
        </div>
        <div className="row between" style={{ padding: '16px 28px 24px' }}>
          <div className="grow" style={{ fontSize: 22, fontWeight: 600, maxWidth: 900 }}>{(animating ? play.frames[aIdx] : frame).caption}</div>
          <div className="row">
            <button className="btn lg icon" onClick={() => { setAnim(null); setFi(Math.max(0, frameIdx - 1)); }}><ChevronLeft /></button>
            <span className="display num" style={{ fontSize: 26, minWidth: 70, textAlign: 'center' }}>{aIdx + 1}/{play.frames.length}</span>
            <button className="btn lg icon" onClick={() => { setAnim(null); setFi(Math.min(play.frames.length - 1, frameIdx + 1)); }}><ChevronRight /></button>
            <button className="btn gold lg" onClick={play_}>{animating ? <><Pause /> Pause</> : <><PlayIcon /> Animate</>}</button>
          </div>
        </div>
      </div></Portal>
    );
  }

  return (
    <div className="page full" style={{ maxWidth: 1600 }}>
      <div className="row between" style={{ marginBottom: 14 }}>
        <button className="btn ghost sm" onClick={() => go('playbook')}><ArrowLeft /> Playbook</button>
        <div className="row">
          <button className="btn edit-only sm ghost" onClick={() => mutPlay((p) => { p.favorite = !p.favorite; })}><Star fill={play.favorite ? 'var(--gold)' : 'none'} color={play.favorite ? 'var(--gold)' : undefined} /> {play.favorite ? 'Favorite' : 'Favorite'}</button>
          <button className="btn edit-only sm ghost" onClick={() => { const nid = uid(); update((d) => { const c = structuredClone(play); c.id = nid; c.name = play.name + ' (copy)'; d.plays.unshift(c); }); go(`playbook/${nid}`); toast('Play copied'); }}><Copy /> Duplicate</button>
          <button className="btn edit-only sm danger" onClick={() => { if (confirm(`Delete "${play.name}"?`)) { update((d) => { d.plays = d.plays.filter((x) => x.id !== play.id); }); go('playbook'); } }}><Trash2 /></button>
          <button className="btn sm outline" onClick={() => setPresent(true)}><Maximize2 /> Present</button>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: canEdit ? '150px minmax(0, 1fr) 300px' : 'minmax(0, 1fr) 300px', gap: 18, alignItems: 'start' }}>
        <div className="tool-col edit-only" style={{ position: 'sticky', top: 20 }}>
          {TOOLS.map((tl) => (
            <button key={tl.t} className={`tool ${tool === tl.t ? 'on' : ''}`} onClick={() => setTool(tl.t)} title={`${tl.label} (${tl.key})`}>
              <tl.icon /> <span className="grow" style={{ textAlign: 'left' }}>{tl.label}</span> <span className="kbd">{tl.key}</span>
            </button>
          ))}
          <div className="sep" />
          <button className="tool" onClick={() => mutFrame((f) => { f.lines = []; })}><RotateCcw /> Clear lines</button>
        </div>

        <div>
          <div className="court-frame" style={{ maxWidth: play.court === 'full' ? 520 : 860, margin: '0 auto' }}>{diagram}</div>
          <div className="row between" style={{ margin: '14px 0 8px' }}>
            <div className="row">
              <button className="btn gold" onClick={play_}>{animating ? <><Pause /> Stop</> : <><PlayIcon /> Animate play</>}</button>
              <span className="faint" style={{ fontSize: 12 }}>Space to animate · arrows to step frames{canEdit ? ' · drag to move' : ''}</span>
            </div>
            <button className="btn edit-only outline" onClick={addFrame}><Plus /> Next frame</button>
          </div>
          <div className="frame-strip">
            {play.frames.map((f, i) => (
              <div key={f.id} className={`frame-thumb ${i === (animating ? aIdx : frameIdx) ? 'on' : ''}`} onClick={() => { setAnim(null); setFi(i); }}>
                <span className="fn">{i + 1}</span>
                <div style={{ borderRadius: 8, overflow: 'hidden', pointerEvents: 'none' }}><PlayDiagram court={play.court} frame={f} /></div>
              </div>
            ))}
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            <span className="display gold-text" style={{ fontSize: 22 }}>{frameIdx + 1}</span>
            {canEdit ? <input className="input" placeholder="Caption for this frame: what's the read, who's open…" value={frame.caption} onChange={(e) => mutFrame((f) => { f.caption = e.target.value; })} /> : <div className="muted" style={{ fontSize: 14 }}>{frame.caption}</div>}
            {play.frames.length > 1 && <button className="btn edit-only icon ghost" title="Delete frame" onClick={() => { mutPlay((p) => { p.frames.splice(frameIdx, 1); }); setFi(Math.max(0, frameIdx - 1)); }}><Trash2 /></button>}
          </div>
        </div>

        <div className="card pad col" style={{ gap: 14, position: 'sticky', top: 20 }}>
          <Field label="Play name"><input className="input display" style={{ fontSize: 24, fontFamily: 'var(--display)' }} readOnly={!canEdit} value={play.name} onChange={(e) => mutPlay((p) => { p.name = e.target.value; })} /></Field>
          <Field label="Category">
            <select className="select" disabled={!canEdit} value={play.category} onChange={(e) => mutPlay((p) => { p.category = e.target.value as PlayCategory; })}>
              {PLAY_CATS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Coaching notes"><textarea className="textarea" rows={8} readOnly={!canEdit} value={play.notes} onChange={(e) => mutPlay((p) => { p.notes = e.target.value; })} placeholder="When to call it, counters, who it's for…" /></Field>
          <div className="faint edit-only" style={{ fontSize: 12, lineHeight: 1.6 }}>
            <b style={{ color: 'var(--text-2)' }}>How to draw:</b> place players, then draw cuts, passes, dribbles and screens starting on a player. Press <span className="kbd">Next frame</span> and the players move to where their lines end. Animate to watch the whole play.
          </div>
        </div>
      </div>
    </div>
  );
}
