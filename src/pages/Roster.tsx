import { useState } from 'react';
import { Camera, Plus, UserPlus, Users } from 'lucide-react';
import { RosterImport } from '../components/RosterImport';
import { useData, update, uid, stampTeam } from '../store';
import { season, f1, fmtPct } from '../stats';
import { PageHead, Modal, Field, go, Empty, toast, Seg } from '../ui';
import type { Player } from '../types';

const POS: Player['pos'][] = ['PG', 'SG', 'SF', 'PF', 'C', 'G', 'F', 'W'];

export default function Roster() {
  const { players, games, settings } = useData();
  const [editing, setEditing] = useState<Player | null>(null);
  const [importing, setImporting] = useState(false);
  const [filter, setFilter] = useState<'active' | 'all'>('active');
  const sea = season(games, settings);
  const list = players.filter((p) => filter === 'all' || p.active).sort((a, b) => Number(a.number) - Number(b.number));

  return (
    <div className="page">
      <PageHead eyebrow={`${settings.season} · ${players.filter((p) => p.active).length} players`} title={<>The <span className="gold-text">Roster</span></>}>
        <Seg value={filter} onChange={setFilter} options={[{ v: 'active', label: 'Active' }, { v: 'all', label: 'All' }]} />
        <button className="btn edit-only outline" onClick={() => setImporting(true)}><Camera /> Import from photo</button>
        <button className="btn edit-only gold" onClick={() => setEditing(newPlayer())}>
          <UserPlus /> Add player
        </button>
      </PageHead>
      {list.length === 0 ? (
        <Empty icon={<Users />} title="No players yet">
          <button className="btn edit-only gold" onClick={() => setEditing(newPlayer())}><Plus /> Add your first player</button>
        </Empty>
      ) : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
          {list.map((p, i) => {
            const l = sea.lines[p.id];
            const gp = l?.gp || 0;
            return (
              <div key={p.id} className="card hover pcard" onClick={() => go(`player/${p.id}`)} style={{ animation: `rise .5s ${i * 35}ms both`, opacity: p.active ? 1 : 0.5 }}>
                <div className="top">
                  <span className="chip gold pos">{p.pos}</span>
                  <div className="bignum">{p.number}</div>
                  <div className="nm">
                    <div className="first">{p.first}</div>
                    <div className="last">{p.last}</div>
                  </div>
                </div>
                <div className="stats">
                  <div><b>{gp ? f1(l.pts / gp) : '–'}</b><span>PPG</span></div>
                  <div><b>{gp ? f1((l.oreb + l.dreb) / gp) : '–'}</b><span>RPG</span></div>
                  <div><b>{gp ? f1(l.ast / gp) : '–'}</b><span>APG</span></div>
                  <div><b>{gp ? fmtPct(l.fgm, l.fga) : '–'}</b><span>FG</span></div>
                </div>
                <div className="row between" style={{ padding: '0 16px 14px', fontSize: 12 }}>
                  <span className="faint">Gr {p.grade} · {p.height}</span>
                  <span className="faint">{gp} GP</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {importing && (
        <RosterImport
          title="Import players from a photo"
          showGrade
          onClose={() => setImporting(false)}
          takenNumbers={players.filter((p) => p.active).map((p) => p.number)}
          onImport={(rows) => {
            update((d) => {
              rows.forEach((x) => d.players.push({ ...newPlayer(), number: x.number.trim(), first: x.first.trim(), last: x.last.trim(), pos: (POS.includes(x.pos as Player['pos']) ? x.pos : 'G') as Player['pos'], grade: x.grade || '', height: x.height }));
            });
            toast(`${rows.length} player${rows.length === 1 ? '' : 's'} added`);
          }}
        />
      )}
      {editing && <PlayerModal player={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export function newPlayer(): Player {
  return { ...stampTeam(), id: uid(), number: '', first: '', last: '', pos: 'G', grade: '9', height: '', notes: '', goals: [], active: true };
}

export function PlayerModal({ player, onClose }: { player: Player; onClose: () => void }) {
  const [p, setP] = useState(player);
  const exists = useData((d) => d.players).some((x) => x.id === player.id);
  const set = <K extends keyof Player>(k: K, v: Player[K]) => setP({ ...p, [k]: v });
  const save = () => {
    if (!p.last.trim() && !p.first.trim()) return;
    update((d) => {
      const i = d.players.findIndex((x) => x.id === p.id);
      if (i >= 0) d.players[i] = p;
      else d.players.push(p);
    });
    toast(exists ? 'Player updated' : `${p.first} ${p.last} added`);
    onClose();
  };
  return (
    <Modal
      title={exists ? 'Edit player' : 'New player'}
      onClose={onClose}
      footer={
        <>
          {exists && (
            <button className="btn danger" style={{ marginRight: 'auto' }} onClick={() => { if (confirm(`Remove ${p.first} ${p.last}? Their past stats stay in old box scores.`)) { update((d) => { d.players = d.players.filter((x) => x.id !== p.id); }); onClose(); go('roster'); } }}>
              Remove
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn gold" onClick={save}>Save</button>
        </>
      }
    >
      <div className="grid" style={{ gridTemplateColumns: '90px 1fr 1fr', gap: 14 }}>
        <Field label="Number"><input className="input" value={p.number} onChange={(e) => set('number', e.target.value.slice(0, 3))} autoFocus /></Field>
        <Field label="First name"><input className="input" value={p.first} onChange={(e) => set('first', e.target.value)} /></Field>
        <Field label="Last name"><input className="input" value={p.last} onChange={(e) => set('last', e.target.value)} /></Field>
      </div>
      <div className="grid g3" style={{ gap: 14, marginTop: 14 }}>
        <Field label="Position">
          <select className="select" value={p.pos} onChange={(e) => set('pos', e.target.value as Player['pos'])}>
            {POS.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label="Grade"><input className="input" value={p.grade} onChange={(e) => set('grade', e.target.value)} /></Field>
        <Field label="Height"><input className="input" value={p.height} placeholder={`6'1"`} onChange={(e) => set('height', e.target.value)} /></Field>
      </div>
      <label className="row" style={{ marginTop: 16 }}>
        <input type="checkbox" checked={p.active} onChange={(e) => set('active', e.target.checked)} /> Active on the roster
      </label>
    </Modal>
  );
}
