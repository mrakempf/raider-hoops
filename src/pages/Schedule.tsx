import { useState } from 'react';
import { Plus, CalendarDays, Radio, FileText, Pencil, Binoculars } from 'lucide-react';
import { useData, update, uid, stampTeam } from '../store';
import { season, summarize } from '../stats';
import { PageHead, Modal, Field, go, fmtDate, todayISO, toast, Seg } from '../ui';
import type { Game } from '../types';

export default function Schedule() {
  const data = useData();
  const { games, settings, scouts } = data;
  const [editing, setEditing] = useState<Game | null>(null);
  const [view, setView] = useState<'all' | 'upcoming' | 'results'>('all');
  const sea = season(games, settings);
  const today = todayISO();
  const list = [...games]
    .filter((g) => view === 'all' || (view === 'upcoming' ? g.status !== 'final' : g.status === 'final'))
    .sort((a, b) => a.date.localeCompare(b.date));
  const nextId = list.find((g) => g.status === 'scheduled' && g.date >= today)?.id;
  const months: Record<string, Game[]> = {};
  list.forEach((g) => {
    const k = g.date.slice(0, 7);
    (months[k] = months[k] || []).push(g);
  });
  const conf = sea.results.filter((r) => r.g.kind === 'conference');
  const home = sea.results.filter((r) => r.g.site === 'home');
  const away = sea.results.filter((r) => r.g.site !== 'home');
  const rec = (r: typeof conf) => `${r.filter((x) => x.win).length}–${r.filter((x) => !x.win).length}`;

  return (
    <div className="page">
      <PageHead eyebrow={`${settings.season} season`} title={<><span className="gold-text">Schedule</span> & Results</>}>
        <Seg value={view} onChange={setView} options={[{ v: 'all', label: 'All' }, { v: 'upcoming', label: 'Upcoming' }, { v: 'results', label: 'Results' }]} />
        <button className="btn edit-only gold" onClick={() => setEditing(newGame(settings.periodMinutes * 60))}><Plus /> Add game</button>
      </PageHead>

      <div className="grid g4" style={{ marginBottom: 22 }}>
        {[
          ['Overall', `${sea.wins}–${sea.losses}`],
          ['Conference', rec(conf)],
          ['Home', rec(home)],
          ['Away / Neutral', rec(away)],
        ].map(([l, v]) => (
          <div key={l} className="card pad">
            <div className="stat"><span className="l">{l}</span><span className="v gold-text">{v}</span></div>
          </div>
        ))}
      </div>

      {Object.entries(months).map(([m, gs]) => (
        <div key={m} style={{ marginBottom: 26 }}>
          <div className="display" style={{ fontSize: 26, margin: '0 0 10px', color: 'var(--text-2)' }}>
            {new Date(m + '-02').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </div>
          <div className="card" style={{ overflow: 'hidden' }}>
            {gs.map((g, i) => {
              const sum = g.status !== 'scheduled' ? summarize(g, settings) : null;
              const win = sum ? sum.us > sum.them : false;
              const isNext = g.id === nextId;
              const scout = scouts.find((s) => s.id === g.scoutId || s.opponent === g.opponent);
              return (
                <div key={g.id} className="row" style={{ padding: '16px 20px', borderTop: i ? '1px solid var(--hair)' : 0, gap: 18, background: isNext ? 'linear-gradient(90deg, var(--gold-a1), transparent 60%)' : undefined }}>
                  <div style={{ width: 62, textAlign: 'center' }}>
                    <div className="faint" style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em' }}>{fmtDate(g.date, { weekday: 'short' }).toUpperCase()}</div>
                    <div className="display" style={{ fontSize: 30 }}>{fmtDate(g.date, { day: 'numeric' })}</div>
                  </div>
                  <div className="grow">
                    <div style={{ fontSize: 17, fontWeight: 700 }}>
                      <span className="faint" style={{ fontWeight: 500, marginRight: 6 }}>{g.site === 'away' ? '@' : 'vs'}</span>
                      {g.opponent}
                    </div>
                    <div className="row" style={{ gap: 6, marginTop: 4 }}>
                      <span className="chip">{g.time}</span>
                      <span className="chip">{g.site}</span>
                      {g.kind !== 'non-conference' && <span className="chip gold">{g.kind}</span>}
                      {isNext && <span className="chip win">Next game</span>}
                    </div>
                  </div>
                  {g.status === 'final' && sum && (
                    <div className="row" style={{ gap: 14 }}>
                      <span className={`wl ${win ? 'w' : 'l'}`}>{win ? 'W' : 'L'}</span>
                      <span className="display num" style={{ fontSize: 28 }}>{sum.us}–{sum.them}</span>
                    </div>
                  )}
                  {g.status === 'live' && sum && (
                    <span className="row chip loss"><i className="live-dot" /> LIVE {sum.us}–{sum.them}</span>
                  )}
                  <div className="row" style={{ gap: 6 }}>
                    {scout && g.status !== 'final' && <button className="btn sm ghost" onClick={() => go(`scouting/${scout.id}`)}><Binoculars /> Scout</button>}
                    {g.status === 'final' ? (
                      <button className="btn sm outline" onClick={() => go(`game/${g.id}/report`)}><FileText /> Box score</button>
                    ) : (
                      <button className="btn sm gold" onClick={() => go(`game/${g.id}`)}><Radio /> {g.status === 'live' ? 'Resume' : 'Game day'}</button>
                    )}
                    <button className="btn edit-only icon sm ghost" onClick={() => setEditing(g)} aria-label="Edit game"><Pencil /></button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {list.length === 0 && <div className="card pad muted"><CalendarDays size={16} /> Nothing here yet.</div>}
      {editing && <GameModal game={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export function newGame(clock: number): Game {
  return {
    ...stampTeam(), id: uid(), date: todayISO(), time: '7:30 PM', opponent: '', site: 'home', kind: 'conference', status: 'scheduled',
    starters: [], events: [], period: 1, clock, clockRunning: false, notes: '',
  };
}

function GameModal({ game, onClose }: { game: Game; onClose: () => void }) {
  const [g, setG] = useState(game);
  const exists = useData((d) => d.games).some((x) => x.id === game.id);
  const set = <K extends keyof Game>(k: K, v: Game[K]) => setG({ ...g, [k]: v });
  const save = () => {
    if (!g.opponent.trim()) return;
    update((d) => {
      const i = d.games.findIndex((x) => x.id === g.id);
      if (i >= 0) d.games[i] = g;
      else d.games.push(g);
    });
    toast(exists ? 'Game updated' : 'Game added');
    onClose();
  };
  return (
    <Modal
      title={exists ? 'Edit game' : 'Add game'}
      onClose={onClose}
      footer={
        <>
          {exists && <button className="btn danger" style={{ marginRight: 'auto' }} onClick={() => { if (confirm('Delete this game and all its stats? This cannot be undone.')) { update((d) => { d.games = d.games.filter((x) => x.id !== g.id); }); onClose(); } }}>Delete</button>}
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn gold" onClick={save}>Save</button>
        </>
      }
    >
      <div className="col" style={{ gap: 14 }}>
        <Field label="Opponent"><input className="input" autoFocus value={g.opponent} onChange={(e) => set('opponent', e.target.value)} /></Field>
        <div className="grid g2" style={{ gap: 14 }}>
          <Field label="Date"><input className="input" type="date" value={g.date} onChange={(e) => set('date', e.target.value)} /></Field>
          <Field label="Tip-off"><input className="input" value={g.time} onChange={(e) => set('time', e.target.value)} /></Field>
        </div>
        <div className="grid g2" style={{ gap: 14 }}>
          <Field label="Site">
            <select className="select" value={g.site} onChange={(e) => set('site', e.target.value as Game['site'])}>
              <option value="home">Home</option><option value="away">Away</option><option value="neutral">Neutral</option>
            </select>
          </Field>
          <Field label="Type">
            <select className="select" value={g.kind} onChange={(e) => set('kind', e.target.value as Game['kind'])}>
              <option value="conference">Conference</option><option value="non-conference">Non-conference</option><option value="tournament">Tournament</option><option value="scrimmage">Scrimmage</option>
            </select>
          </Field>
        </div>
        {g.events.length === 0 && (
          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>Final score without live stats (optional)</div>
            <div className="grid g2" style={{ gap: 14 }}>
              <Field label="Raiders"><input className="input" type="number" value={g.usFinal ?? ''} onChange={(e) => setG({ ...g, usFinal: e.target.value === '' ? undefined : Number(e.target.value), status: e.target.value === '' ? g.status : 'final' })} /></Field>
              <Field label="Opponent"><input className="input" type="number" value={g.oppFinal ?? ''} onChange={(e) => setG({ ...g, oppFinal: e.target.value === '' ? undefined : Number(e.target.value), status: e.target.value === '' ? g.status : 'final' })} /></Field>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
