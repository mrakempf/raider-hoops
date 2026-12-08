import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Plus, Upload, Play, Pause, Rewind, FastForward, ChevronLeft, ChevronRight, PenLine, Eraser, Tag, Trash2, ListVideo, Clapperboard, Maximize, ThumbsUp, ThumbsDown, Circle as CircleIcon, Square } from 'lucide-react';
import { useData, update, uid, stampTeam } from '../store';
import { PageHead, go, fmtDate, todayISO, Empty, toast, Modal, Field } from '../ui';
import { fmtMin } from '../stats';
import { putVideo, getVideo, deleteVideo } from '../idb';
import type { FilmSession, FilmTag, TagRating } from '../types';

const CATS = ['Offense', 'Defense', 'Transition O', 'Transition D', 'Rebounding', 'Press Break', 'Inbounds', 'Turnover', 'Effort', 'Shot Selection'];

export default function Film({ id }: { id?: string }) {
  const { films } = useData();
  if (id) {
    const f = films.find((x) => x.id === id);
    if (!f) return <div className="page"><Empty icon={<Clapperboard />} title="Film session not found" /></div>;
    return <FilmRoom f={f} />;
  }
  return <FilmList />;
}

function FilmList() {
  const { films, games } = useData();
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [gameId, setGameId] = useState('');
  const create = () => {
    const nid = uid();
    const g = games.find((x) => x.id === gameId);
    update((d) => d.films.unshift({ ...stampTeam(), id: nid, title: title || (g ? `${g.site === 'away' ? '@' : 'vs'} ${g.opponent}` : 'Film session'), date: g?.date || todayISO(), gameId: gameId || undefined, tags: [] }));
    go(`film/${nid}`);
  };
  return (
    <div className="page">
      <PageHead eyebrow="Review" title={<>Film <span className="gold-text">Room</span></>}>
        <button className="btn edit-only gold" onClick={() => setCreating(true)}><Plus /> New film session</button>
      </PageHead>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
        {films.map((f, i) => {
          const good = f.tags.filter((t) => t.rating === 'good').length;
          const bad = f.tags.filter((t) => t.rating === 'bad').length;
          return (
            <div key={f.id} className="card hover" style={{ overflow: 'hidden', cursor: 'pointer', animation: `rise .4s ${i * 40}ms both` }} onClick={() => go(`film/${f.id}`)}>
              <div style={{ aspectRatio: '16/7', background: 'radial-gradient(circle at 50% 120%, rgba(197,179,88,.25), transparent 60%), linear-gradient(160deg,#17150f,#0a0a0b)', display: 'grid', placeItems: 'center', position: 'relative', borderBottom: '1px solid var(--hair)' }}>
                <div style={{ width: 62, height: 62, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--gold-sheen)', color: 'var(--gold-ink)', boxShadow: '0 10px 30px -8px rgba(197,179,88,.7)' }}><Play fill="currentColor" /></div>
                <div style={{ position: 'absolute', left: 14, right: 14, bottom: 12, height: 4, borderRadius: 4, background: 'rgba(255,255,255,.1)' }}>
                  {f.tags.map((t) => <i key={t.id} style={{ position: 'absolute', left: `${Math.min(98, (t.t / Math.max(600, ...f.tags.map((x) => x.t + 30))) * 100)}%`, width: 3, height: 10, top: -3, borderRadius: 2, background: t.rating === 'good' ? 'var(--win)' : t.rating === 'bad' ? 'var(--loss)' : 'var(--text-3)' }} />)}
                </div>
              </div>
              <div style={{ padding: 16 }}>
                <div className="eyebrow">{fmtDate(f.date)}</div>
                <div className="display" style={{ fontSize: 28, marginTop: 4 }}>{f.title}</div>
                <div className="row" style={{ gap: 12, marginTop: 8, fontSize: 13 }}>
                  <span className="muted">{f.tags.length} clips</span>
                  <span className="row" style={{ gap: 5 }}><i className="dot good" />{good}</span>
                  <span className="row" style={{ gap: 5 }}><i className="dot bad" />{bad}</span>
                  {f.videoName && <span className="chip">{f.videoName}</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {films.length === 0 && <Empty icon={<Clapperboard />} title="No film yet">Create a session, load game video from this device, and start tagging.</Empty>}
      {creating && (
        <Modal title="New film session" onClose={() => setCreating(false)} footer={<><button className="btn ghost" onClick={() => setCreating(false)}>Cancel</button><button className="btn gold" onClick={create}>Create</button></>}>
          <div className="col" style={{ gap: 14 }}>
            <Field label="Link to a game (optional)">
              <select className="select" value={gameId} onChange={(e) => setGameId(e.target.value)}>
                <option value="">No game: practice or opponent film</option>
                {games.filter((g) => g.status === 'final').map((g) => <option key={g.id} value={g.id}>{fmtDate(g.date)} {g.site === 'away' ? '@' : 'vs'} {g.opponent}</option>)}
              </select>
            </Field>
            <Field label="Title"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. vs Westfield, or Practice 12/7 scrimmage" /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

function FilmRoom({ f }: { f: FilmSession }) {
  const { players } = useData();
  const roster = players.filter((p) => p.active).sort((a, b) => Number(a.number) - Number(b.number));
  const pmap = Object.fromEntries(players.map((p) => [p.id, p]));
  const vid = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!f.videoKey);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [draw, setDraw] = useState<'off' | 'pen' | 'circle' | 'box'>('off');
  const [hasInk, setHasInk] = useState(false);
  const [cat, setCat] = useState(CATS[0]);
  const [rating, setRating] = useState<TagRating>('neutral');
  const [who, setWho] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [filter, setFilter] = useState<{ cat: string; rating: string; player: string }>({ cat: '', rating: '', player: '' });
  const [active, setActive] = useState<string | null>(null);
  const [playlist, setPlaylist] = useState<FilmTag[] | null>(null);
  const [pIdx, setPIdx] = useState(0);

  const mut = (fn: (x: FilmSession) => void) => update((d) => fn(d.films.find((y) => y.id === f.id)!));

  // load stored video
  useEffect(() => {
    let url: string | null = null;
    if (f.videoKey) {
      getVideo(f.videoKey).then((b) => {
        if (b) {
          url = URL.createObjectURL(b);
          setSrc(url);
        }
        setLoading(false);
      }).catch(() => setLoading(false));
    }
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [f.videoKey]);

  const load = async (file: File) => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    const key = f.videoKey || uid();
    mut((x) => { x.videoName = file.name; });
    try {
      await putVideo(key, file);
      mut((x) => { x.videoKey = key; });
      toast('Film saved on this device');
    } catch {
      toast('Playing the file, but it was too big to save. Reload it next time.');
    }
  };

  const seek = (s: number) => {
    if (vid.current) vid.current.currentTime = Math.max(0, Math.min(dur || s, s));
  };
  const toggle = () => {
    const v = vid.current;
    if (!v) return;
    if (v.paused) { clearInk(); v.play(); } else v.pause();
  };
  const step = (dir: number) => {
    const v = vid.current;
    if (!v) return;
    v.pause();
    v.currentTime += dir / 30;
  };

  // telestrator
  const clearInk = () => {
    const c = canvas.current;
    if (!c) return;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    setHasInk(false);
  };
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const fit = () => {
      const r = c.getBoundingClientRect();
      if (c.width !== Math.round(r.width * 2)) {
        c.width = Math.round(r.width * 2);
        c.height = Math.round(r.height * 2);
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [src]);
  const drawState = useRef<{ x: number; y: number; snap?: ImageData } | null>(null);
  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvas.current!.width, y: ((e.clientY - r.top) / r.height) * canvas.current!.height };
  };
  const inkDown = (e: React.PointerEvent) => {
    if (draw === 'off') return;
    vid.current?.pause();
    const c = canvas.current!;
    c.setPointerCapture(e.pointerId);
    const p = pos(e);
    const ctx = c.getContext('2d')!;
    drawState.current = { ...p, snap: ctx.getImageData(0, 0, c.width, c.height) };
    ctx.strokeStyle = '#ecdc93';
    ctx.lineWidth = Math.max(4, c.width / 260);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  const inkMove = (e: React.PointerEvent) => {
    const s = drawState.current;
    if (!s) return;
    const ctx = canvas.current!.getContext('2d')!;
    const p = pos(e);
    if (draw === 'pen') {
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    } else {
      ctx.putImageData(s.snap!, 0, 0);
      ctx.beginPath();
      if (draw === 'circle') {
        ctx.ellipse((s.x + p.x) / 2, (s.y + p.y) / 2, Math.abs(p.x - s.x) / 2, Math.abs(p.y - s.y) / 2, 0, 0, Math.PI * 2);
      } else ctx.rect(s.x, s.y, p.x - s.x, p.y - s.y);
      ctx.stroke();
    }
    setHasInk(true);
  };
  const inkUp = () => { drawState.current = null; };

  const addTag = (category = cat) => {
    const tag: FilmTag = { id: uid(), t: Math.round(t * 10) / 10, category, playerIds: who, rating, note: note.trim() };
    if (hasInk && canvas.current) tag.drawing = canvas.current.toDataURL('image/png');
    mut((x) => { x.tags.push(tag); x.tags.sort((a, b) => a.t - b.t); });
    setNote('');
    setActive(tag.id);
    toast(`Tagged ${category} at ${fmtMin(tag.t)}`);
  };

  const jump = (tag: FilmTag) => {
    setActive(tag.id);
    seek(Math.max(0, tag.t - 3));
    const c = canvas.current;
    if (c) {
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);
      setHasInk(false);
      if (tag.drawing) {
        const img = new Image();
        img.onload = () => { ctx.drawImage(img, 0, 0, c.width, c.height); setHasInk(true); };
        img.src = tag.drawing;
        vid.current?.pause();
        seek(tag.t);
      }
    }
  };

  // playlist playback: each clip from t-4 to t+6
  useEffect(() => {
    if (!playlist) return;
    const clip = playlist[pIdx];
    if (!clip) { setPlaylist(null); toast('Playlist finished'); return; }
    if (t >= clip.t + 6) {
      if (pIdx + 1 < playlist.length) { setPIdx(pIdx + 1); seek(playlist[pIdx + 1].t - 4); setActive(playlist[pIdx + 1].id); }
      else { vid.current?.pause(); setPlaylist(null); toast('Playlist finished'); }
    }
  }, [t]); // eslint-disable-line
  const startPlaylist = (tags: FilmTag[]) => {
    if (!tags.length || !src) return toast(src ? 'No clips match' : 'Load the film first');
    clearInk();
    setPlaylist(tags);
    setPIdx(0);
    seek(Math.max(0, tags[0].t - 4));
    setActive(tags[0].id);
    vid.current?.play();
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); toggle(); }
      else if (e.key === 'j' || e.key === 'ArrowLeft') seek(t - 5);
      else if (e.key === 'l' || e.key === 'ArrowRight') seek(t + 5);
      else if (e.key === ',') step(-1);
      else if (e.key === '.') step(1);
      else if (e.key === 't') addTag();
      else if (e.key === 'd') setDraw((d) => (d === 'off' ? 'pen' : 'off'));
      else if (e.key === 'c') clearInk();
      else if (/^[1-9]$/.test(e.key)) { const c = CATS[Number(e.key) - 1]; if (c) { setCat(c); addTag(c); } }
      else if (e.key === 'g') setRating('good');
      else if (e.key === 'b') setRating('bad');
      else if (e.key === 'n') setRating('neutral');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const shown = f.tags.filter((x) => (!filter.cat || x.category === filter.cat) && (!filter.rating || x.rating === filter.rating) && (!filter.player || x.playerIds.includes(filter.player)));
  const total = dur || Math.max(600, ...f.tags.map((x) => x.t + 30));

  return (
    <div className="page full" style={{ maxWidth: 1640 }}>
      <div className="row between" style={{ marginBottom: 12 }}>
        <div className="row">
          <button className="btn ghost sm" onClick={() => go('film')}><ArrowLeft /> Film Room</button>
          <input className="input bare display" style={{ fontFamily: 'var(--display)', fontSize: 30, width: 'auto', minWidth: 300 }} value={f.title} onChange={(e) => mut((x) => { x.title = e.target.value; })} />
        </div>
        <div className="row">
          {f.gameId && <button className="btn sm ghost" onClick={() => go(`game/${f.gameId}/report`)}>Box score</button>}
          <button className="btn edit-only sm" onClick={() => fileIn.current?.click()}><Upload /> {src ? 'Replace film' : 'Load film'}</button>
          <button className="btn edit-only sm danger" onClick={() => { if (confirm('Delete this film session and its tags? The video saved on this device is removed too.')) { if (f.videoKey) deleteVideo(f.videoKey); update((d) => { d.films = d.films.filter((x) => x.id !== f.id); }); go('film'); } }}><Trash2 /></button>
        </div>
        <input ref={fileIn} type="file" accept="video/*" hidden onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) 360px', gap: 18, alignItems: 'start' }}>
        <div className="col" style={{ gap: 12 }}>
          <div className="film-wrap" ref={wrap}>
            {src ? (
              <>
                <video
                  ref={vid}
                  src={src}
                  onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => { setDur(e.currentTarget.duration); e.currentTarget.playbackRate = rate; }}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onClick={toggle}
                  playsInline
                />
                <canvas ref={canvas} onPointerDown={inkDown} onPointerMove={inkMove} onPointerUp={inkUp} style={{ pointerEvents: draw === 'off' ? 'none' : 'auto', cursor: draw === 'off' ? 'default' : 'crosshair' }} />
                {playlist && <div className="chip gold" style={{ position: 'absolute', left: 14, top: 14 }}><ListVideo size={12} /> Clip {pIdx + 1} of {playlist.length} · {playlist[pIdx]?.category}</div>}
                {active && (() => { const a = f.tags.find((x) => x.id === active); return a?.note ? <div style={{ position: 'absolute', left: 14, bottom: 14, right: 14, padding: '10px 14px', borderRadius: 12, background: 'rgba(0,0,0,.72)', fontWeight: 600, fontSize: 15, borderLeft: `3px solid ${a.rating === 'good' ? 'var(--win)' : a.rating === 'bad' ? 'var(--loss)' : 'var(--gold)'}`, pointerEvents: 'none' }}>{a.note}</div> : null; })()}
              </>
            ) : (
              <div
                style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', cursor: 'pointer', background: 'radial-gradient(circle at 50% 60%, rgba(197,179,88,.12), transparent 60%)' }}
                onClick={() => fileIn.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const file = e.dataTransfer.files[0]; if (file) load(file); }}
              >
                <div>
                  <div style={{ width: 84, height: 84, margin: '0 auto 16px', borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--gold-sheen)', color: 'var(--gold-ink)', boxShadow: '0 16px 40px -10px rgba(197,179,88,.7)' }}><Upload size={32} /></div>
                  <div className="display" style={{ fontSize: 34 }}>{loading ? 'Loading film…' : 'Load game film'}</div>
                  <div className="muted" style={{ marginTop: 6 }}>{f.videoName ? `Last used: ${f.videoName}. ` : ''}Drop a video here or click to pick one from this device.</div>
                  <div className="faint" style={{ marginTop: 4, fontSize: 12 }}>Saved on this device only. Nothing is uploaded.</div>
                </div>
              </div>
            )}
          </div>

          {/* transport */}
          <div className="card" style={{ padding: '10px 16px 14px' }}>
            <div className="scrub" onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * total); }}>
              <div className="track" />
              <div className="fill" style={{ width: `${(t / total) * 100}%` }} />
              {f.tags.map((x) => <div key={x.id} className="mark" title={`${fmtMin(x.t)} ${x.category}`} style={{ left: `${(x.t / total) * 100}%`, background: x.rating === 'good' ? 'var(--win)' : x.rating === 'bad' ? 'var(--loss)' : 'var(--text-2)', opacity: shown.includes(x) ? 1 : 0.25 }} />)}
              <div className="head" style={{ left: `${(t / total) * 100}%` }} />
            </div>
            <div className="row between wrap" style={{ gap: 10 }}>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn icon" onClick={() => seek(t - 5)} title="Back 5s (J)"><Rewind /></button>
                <button className="btn icon" onClick={() => step(-1)} title="Frame back (,)"><ChevronLeft /></button>
                <button className="btn gold" style={{ width: 54 }} onClick={toggle} title="Play/pause (Space)">{playing ? <Pause /> : <Play />}</button>
                <button className="btn icon" onClick={() => step(1)} title="Frame forward (.)"><ChevronRight /></button>
                <button className="btn icon" onClick={() => seek(t + 5)} title="Forward 5s (L)"><FastForward /></button>
                <span className="display num" style={{ fontSize: 22, marginLeft: 8 }}>{fmtMin(t)}<span className="faint" style={{ fontSize: 15 }}> / {fmtMin(dur)}</span></span>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <div className="seg">
                  {[0.25, 0.5, 1, 1.5, 2].map((r) => <button key={r} className={rate === r ? 'on' : ''} onClick={() => { setRate(r); if (vid.current) vid.current.playbackRate = r; }}>{r}×</button>)}
                </div>
                <div className="seg">
                  <button className={draw === 'pen' ? 'on' : ''} onClick={() => setDraw(draw === 'pen' ? 'off' : 'pen')} title="Draw (D)"><PenLine /></button>
                  <button className={draw === 'circle' ? 'on' : ''} onClick={() => setDraw(draw === 'circle' ? 'off' : 'circle')} title="Circle"><CircleIcon /></button>
                  <button className={draw === 'box' ? 'on' : ''} onClick={() => setDraw(draw === 'box' ? 'off' : 'box')} title="Box"><Square /></button>
                  <button onClick={clearInk} title="Clear drawing (C)"><Eraser /></button>
                </div>
                <button className="btn icon ghost" onClick={() => wrap.current?.requestFullscreen?.()} title="Full screen"><Maximize /></button>
              </div>
            </div>
          </div>

          {/* tagger */}
          <div className="card gold-edge" style={{ padding: 16 }}>
            <div className="row between" style={{ marginBottom: 10 }}>
              <span className="eyebrow"><Tag size={12} style={{ verticalAlign: -1 }} /> Tag this moment</span>
              <span className="faint" style={{ fontSize: 11.5 }}>Keys: <span className="kbd">T</span> tag · <span className="kbd">1</span>–<span className="kbd">9</span> quick tag · <span className="kbd">G</span>/<span className="kbd">B</span> rating · <span className="kbd">D</span> draw</span>
            </div>
            <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
              {CATS.map((c, i) => <button key={c} className={`chip btnish ${cat === c ? 'on' : ''}`} style={{ height: 30 }} onClick={() => setCat(c)}>{i < 9 && <span style={{ opacity: 0.6 }}>{i + 1}</span>} {c}</button>)}
            </div>
            <div className="row wrap" style={{ gap: 5, marginBottom: 10 }}>
              {roster.map((p) => <button key={p.id} className={`chip btnish ${who.includes(p.id) ? 'on' : ''}`} onClick={() => setWho(who.includes(p.id) ? who.filter((x) => x !== p.id) : [...who, p.id])}><b>{p.number}</b> {p.last}</button>)}
            </div>
            <div className="row">
              <div className="seg">
                <button className={rating === 'good' ? 'on' : ''} onClick={() => setRating('good')} style={rating === 'good' ? { color: 'var(--win)' } : undefined}><ThumbsUp /> Good</button>
                <button className={rating === 'neutral' ? 'on' : ''} onClick={() => setRating('neutral')}>Teach</button>
                <button className={rating === 'bad' ? 'on' : ''} onClick={() => setRating('bad')} style={rating === 'bad' ? { color: 'var(--loss)' } : undefined}><ThumbsDown /> Fix</button>
              </div>
              <input className="input" placeholder="Note for the team (optional)" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addTag()} />
              <button className="btn gold" onClick={() => addTag()}><Tag /> Tag {fmtMin(t)}</button>
            </div>
          </div>
        </div>

        {/* clip list */}
        <div className="card" style={{ position: 'sticky', top: 20 }}>
          <div className="card-hd">
            <h3><ListVideo /> Clips <span className="faint">({shown.length})</span></h3>
            <button className="btn sm gold" onClick={() => startPlaylist(shown)}><Play /> Play all</button>
          </div>
          <div style={{ padding: '12px 14px 0' }} className="col">
            <div className="row" style={{ gap: 6 }}>
              <select className="select" value={filter.cat} onChange={(e) => setFilter({ ...filter, cat: e.target.value })}>
                <option value="">All categories</option>
                {CATS.map((c) => <option key={c}>{c}</option>)}
              </select>
              <select className="select" value={filter.rating} onChange={(e) => setFilter({ ...filter, rating: e.target.value })} style={{ width: 120 }}>
                <option value="">Any</option><option value="good">Good</option><option value="bad">Fix</option><option value="neutral">Teach</option>
              </select>
            </div>
            <select className="select" value={filter.player} onChange={(e) => setFilter({ ...filter, player: e.target.value })}>
              <option value="">All players</option>
              {roster.map((p) => <option key={p.id} value={p.id}>#{p.number} {p.first} {p.last}</option>)}
            </select>
          </div>
          <div style={{ padding: 8, maxHeight: 'calc(100vh - 330px)', overflow: 'auto' }}>
            {shown.map((x) => (
              <div key={x.id} className={`tag-row ${active === x.id ? 'on' : ''}`} onClick={() => jump(x)}>
                <div>
                  <div className="display num" style={{ fontSize: 18 }}>{fmtMin(x.t)}</div>
                  <i className={`dot ${x.rating}`} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{x.category}{x.drawing && <PenLine size={12} style={{ marginLeft: 6, color: 'var(--gold)', verticalAlign: -1 }} />}</div>
                  {x.note && <div className="muted" style={{ fontSize: 12.5 }}>{x.note}</div>}
                  {x.playerIds.length > 0 && <div className="faint" style={{ fontSize: 11.5, marginTop: 2 }}>{x.playerIds.map((pid) => `#${pmap[pid]?.number ?? '?'}`).join(' ')}</div>}
                </div>
                <button className="btn icon sm ghost" onClick={(e) => { e.stopPropagation(); mut((y) => { y.tags = y.tags.filter((z) => z.id !== x.id); }); }} aria-label="Delete clip"><Trash2 size={14} /></button>
              </div>
            ))}
            {shown.length === 0 && <div className="muted" style={{ padding: 14 }}>No clips yet. Play the film and press <span className="kbd">T</span> to tag.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
