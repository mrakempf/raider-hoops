import { useCanEdit } from '../cloud';
import { useState } from 'react';
import { Plus, Search, Clock } from 'lucide-react';
import { useData, update, uid } from '../store';
import { PageHead, Modal, Field, toast, catClass } from '../ui';
import { CATEGORIES } from './Practice';
import type { Drill, DrillCategory } from '../types';

export default function Drills() {
  const { drills, practices } = useData();
  const canEdit = useCanEdit();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<DrillCategory | 'All'>('All');
  const [edit, setEdit] = useState<Drill | null>(null);
  const uses = (id: string) => practices.reduce((a, p) => a + p.blocks.filter((b) => b.drillId === id).length, 0);
  const list = drills.filter((d) => (cat === 'All' || d.category === cat) && (d.name + d.description).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="page">
      <PageHead eyebrow={`${drills.length} drills`} title={<>Drill <span className="gold-text">Library</span></>}>
        <button className="btn edit-only gold" onClick={() => setEdit({ id: uid(), name: '', category: 'Offense', minutes: 8, description: '', points: [] })}><Plus /> New drill</button>
      </PageHead>
      <div className="row wrap" style={{ marginBottom: 18, gap: 10 }}>
        <div className="row" style={{ position: 'relative', width: 280 }}>
          <Search size={15} style={{ position: 'absolute', left: 12, color: 'var(--text-3)' }} />
          <input className="input" style={{ paddingLeft: 34 }} placeholder="Search drills" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {(['All', ...CATEGORIES] as const).map((c) => (
          <button key={c} className={`chip btnish ${cat === c ? 'on' : ''}`} style={{ height: 30 }} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
        {list.map((d, i) => (
          <div key={d.id} className={`card hover ${catClass(d.category)}`} style={{ padding: 18, cursor: canEdit ? 'pointer' : 'default', animation: `rise .4s ${i * 20}ms both`, borderTop: '3px solid var(--c)' }} onClick={() => canEdit && setEdit(d)}>
            <div className="row between">
              <span className="eyebrow" style={{ color: 'var(--c)' }}>{d.category}</span>
              <span className="chip"><Clock size={11} /> {d.minutes} min</span>
            </div>
            <div style={{ fontSize: 18, fontWeight: 750, margin: '8px 0 6px' }}>{d.name}</div>
            <div className="muted" style={{ fontSize: 13 }}>{d.description}</div>
            {d.points.length > 0 && (
              <ul style={{ margin: '10px 0 0', paddingLeft: 18, fontSize: 13, color: 'var(--gold-hi)' }}>
                {d.points.map((p) => <li key={p}>{p}</li>)}
              </ul>
            )}
            <div className="faint" style={{ fontSize: 11.5, marginTop: 12 }}>Used in {uses(d.id)} practice{uses(d.id) === 1 ? '' : 's'}</div>
          </div>
        ))}
      </div>
      {edit && <DrillModal drill={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function DrillModal({ drill, onClose }: { drill: Drill; onClose: () => void }) {
  const [d, setD] = useState(drill);
  const [pts, setPts] = useState(drill.points.join('\n'));
  const exists = useData((x) => x.drills).some((x) => x.id === drill.id);
  const save = () => {
    if (!d.name.trim()) return;
    const nd = { ...d, points: pts.split('\n').map((s) => s.trim()).filter(Boolean) };
    update((x) => {
      const i = x.drills.findIndex((y) => y.id === d.id);
      if (i >= 0) x.drills[i] = nd;
      else x.drills.push(nd);
    });
    toast('Drill saved');
    onClose();
  };
  return (
    <Modal title={exists ? 'Edit drill' : 'New drill'} onClose={onClose} footer={<>
      {exists && <button className="btn danger" style={{ marginRight: 'auto' }} onClick={() => { if (confirm('Delete this drill? Practices that use it keep their blocks.')) { update((x) => { x.drills = x.drills.filter((y) => y.id !== d.id); }); onClose(); } }}>Delete</button>}
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn gold" onClick={save}>Save</button>
    </>}>
      <div className="col" style={{ gap: 14 }}>
        <Field label="Name"><input className="input" autoFocus value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
        <div className="grid g2" style={{ gap: 14 }}>
          <Field label="Category">
            <select className="select" value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as DrillCategory })}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Default minutes"><input className="input" type="number" min={1} value={d.minutes} onChange={(e) => setD({ ...d, minutes: Math.max(1, Number(e.target.value)) })} /></Field>
        </div>
        <Field label="Description"><textarea className="textarea" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} /></Field>
        <Field label="Coaching points (one per line)"><textarea className="textarea" value={pts} onChange={(e) => setPts(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
