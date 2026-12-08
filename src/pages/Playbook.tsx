import { useState } from 'react';
import { Plus, Star, Layers, Search } from 'lucide-react';
import { useData, update, uid, stampTeam } from '../store';
import { PageHead, go, Modal, Field, Seg } from '../ui';
import { PlayDiagram } from '../components/PlayDiagram';
import type { Play, PlayCategory } from '../types';

export const PLAY_CATS: PlayCategory[] = ['Half-court Set', 'Motion', 'Zone Offense', 'BLOB', 'SLOB', 'Press Break', 'Late Game', 'Defense', 'Press'];

export default function Playbook() {
  const { plays } = useData();
  const [cat, setCat] = useState<PlayCategory | 'All' | 'Favorites'>('All');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const list = plays.filter((p) => (cat === 'All' || (cat === 'Favorites' ? p.favorite : p.category === cat)) && p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="page">
      <PageHead eyebrow={`${plays.length} plays`} title={<>The <span className="gold-text">Playbook</span></>}>
        <button className="btn edit-only gold" onClick={() => setCreating(true)}><Plus /> New play</button>
      </PageHead>
      <div className="row wrap" style={{ marginBottom: 18, gap: 8 }}>
        <div className="row" style={{ position: 'relative', width: 240 }}>
          <Search size={15} style={{ position: 'absolute', left: 12, color: 'var(--text-3)' }} />
          <input className="input" style={{ paddingLeft: 34 }} placeholder="Search plays" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {(['All', 'Favorites', ...PLAY_CATS] as const).map((c) => (
          <button key={c} className={`chip btnish ${cat === c ? 'on' : ''}`} style={{ height: 30 }} onClick={() => setCat(c)}>
            {c === 'Favorites' && <Star size={12} />} {c}
          </button>
        ))}
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
        {list.map((p, i) => (
          <div key={p.id} className="card hover play-card" onClick={() => go(`playbook/${p.id}`)} style={{ animation: `rise .45s ${i * 40}ms both` }}>
            <div className="court-frame" style={{ maxHeight: 260, overflow: 'hidden' }}>
              <PlayDiagram court={p.court} frame={p.frames[0]} />
            </div>
            <div style={{ padding: '14px 16px 16px' }}>
              <div className="row between">
                <span className="eyebrow">{p.category}</span>
                {p.favorite && <Star size={15} fill="var(--gold)" color="var(--gold)" />}
              </div>
              <div className="display" style={{ fontSize: 26, marginTop: 6 }}>{p.name}</div>
              <div className="row faint" style={{ fontSize: 12, marginTop: 6, gap: 6 }}>
                <Layers size={13} /> {p.frames.length} frame{p.frames.length === 1 ? '' : 's'} · {p.court === 'full' ? 'Full court' : 'Half court'}
              </div>
            </div>
          </div>
        ))}
      </div>
      {creating && <NewPlayModal onClose={() => setCreating(false)} />}
    </div>
  );
}

function NewPlayModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PlayCategory>('Half-court Set');
  const [court, setCourt] = useState<'half' | 'full'>('half');
  const create = () => {
    const id = uid();
    const def = category === 'Defense' || category === 'Press';
    const base = court === 'half'
      ? [[25, 30], [8, 21], [42, 21], [4, 4], [46, 4]]
      : [[25, 60], [10, 50], [40, 50], [8, 30], [42, 30]];
    const tokens = base.map(([x, y], i) => ({ id: uid(), kind: (def ? 'X' : 'O') as 'X' | 'O', label: String(i + 1), x, y: def ? y - 3 : y }));
    if (!def) tokens.push({ id: uid(), kind: 'ball' as any, label: '', x: base[0][0] + 1.6, y: base[0][1] + 1.5 });
    const play: Play = { ...stampTeam(), id, name: name.trim() || 'New play', category, court, frames: [{ id: uid(), tokens, lines: [], caption: '' }], notes: '' };
    update((d) => d.plays.unshift(play));
    go(`playbook/${id}`);
  };
  return (
    <Modal title="New play" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn gold" onClick={create}>Create & draw</button></>}>
      <div className="col" style={{ gap: 14 }}>
        <Field label="Play name"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Floppy, Chin, Box Lob" onKeyDown={(e) => e.key === 'Enter' && create()} /></Field>
        <Field label="Category">
          <select className="select" value={category} onChange={(e) => setCategory(e.target.value as PlayCategory)}>
            {PLAY_CATS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Court"><Seg value={court} onChange={setCourt} options={[{ v: 'half', label: 'Half court' }, { v: 'full', label: 'Full court' }]} /></Field>
      </div>
    </Modal>
  );
}
