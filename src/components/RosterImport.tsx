// "Import from photo": read a roster card on the device, let the coach fix the rows, then hand them back.
import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Modal } from '../ui';
import { readRosterPhoto, type RosterRow } from '../rosterOcr';

const POS = ['', 'PG', 'SG', 'SF', 'PF', 'C', 'G', 'F', 'W'];

export function RosterImport({ title, onClose, onImport, takenNumbers = [], showGrade = false }: {
  title: string;
  onClose: () => void;
  onImport: (rows: RosterRow[]) => void;
  /** Jersey numbers already in the list: those rows start unticked and are flagged. */
  takenNumbers?: string[];
  showGrade?: boolean;
}) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ pct: number; label: string } | null>(null);
  const [rows, setRows] = useState<RosterRow[] | null>(null);
  const [text, setText] = useState('');
  const [showText, setShowText] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const taken = new Set(takenNumbers.map((n) => n.trim()).filter(Boolean));

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);

  const read = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setErr('That file is not a picture. Use a photo or screenshot of the roster.'); return; }
    setErr(''); setRows(null);
    setPhoto(URL.createObjectURL(file));
    setBusy({ pct: 0, label: 'Loading the reader…' });
    try {
      const r = await readRosterPhoto(file, (pct, label) => setBusy({ pct, label }));
      setText(r.text);
      setRows(r.rows.map((x) => ({ ...x, include: !taken.has(x.number) })));
      if (r.rows.length === 0) setShowText(true);
    } catch (e) {
      console.error(e);
      setErr(navigator.onLine ? 'The photo could not be read. Try another photo.' : 'The reader downloads once the first time it is used. Connect to the internet and try again.');
    } finally {
      setBusy(null);
    }
  };

  const set = (i: number, patch: Partial<RosterRow>) => setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const picked = rows?.filter((r) => r.include && (r.first.trim() || r.last.trim())) || [];

  return (
    <Modal
      title={title}
      wide
      onClose={onClose}
      footer={rows ? (
        <>
          <button className="btn ghost" style={{ marginRight: 'auto' }} onClick={() => input.current?.click()}><RotateCcw /> Different photo</button>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn gold" disabled={picked.length === 0} onClick={() => { onImport(picked); onClose(); }}>
            Add {picked.length} player{picked.length === 1 ? '' : 's'}
          </button>
        </>
      ) : undefined}
    >
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { read(e.target.files?.[0]); e.target.value = ''; }} />

      {!rows && !busy && (
        <div
          className="drop-zone"
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); read(e.dataTransfer.files[0]); }}
          style={{ padding: '40px 20px', textAlign: 'center', border: '1.5px dashed var(--gold-a3)', borderRadius: 18, cursor: 'pointer', background: 'var(--gold-a1, rgba(197,179,88,.05))' }}
        >
          <div className="row" style={{ justifyContent: 'center', gap: 14, color: 'var(--gold)' }}><Camera size={34} /><ImagePlus size={34} /></div>
          <div className="display" style={{ fontSize: 22, marginTop: 12 }}>Take or choose a photo of the roster</div>
          <div className="muted" style={{ marginTop: 8, fontSize: 14, maxWidth: 480, marginInline: 'auto' }}>
            Shoot it straight on, in good light, filling the frame. Printed cards work best. The photo is read on this device and is not uploaded.
          </div>
          {err && <div style={{ color: 'var(--loss)', marginTop: 12 }}>{err}</div>}
        </div>
      )}

      {busy && (
        <div style={{ padding: '30px 10px', textAlign: 'center' }}>
          {photo && <img src={photo} alt="" style={{ maxHeight: 180, maxWidth: '100%', borderRadius: 10, opacity: 0.6 }} />}
          <div className="muted" style={{ marginTop: 14 }}>{busy.label}</div>
          <div style={{ height: 6, borderRadius: 6, background: 'var(--hair-2)', marginTop: 10, overflow: 'hidden', maxWidth: 360, marginInline: 'auto' }}>
            <div style={{ height: '100%', width: `${Math.max(4, busy.pct)}%`, background: 'linear-gradient(90deg, var(--gold), var(--gold-hi, #e6d68a))', transition: 'width .2s' }} />
          </div>
        </div>
      )}

      {rows && (
        <div className="grid roster-import" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr)', gap: 18, alignItems: 'start' }}>
          <div>
            {photo && <a href={photo} target="_blank" rel="noreferrer"><img src={photo} alt="Roster photo" style={{ width: '100%', borderRadius: 12, border: '1px solid var(--hair-2)' }} /></a>}
            <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => setShowText((v) => !v)}>{showText ? 'Hide' : 'Show'} the text it read</button>
            {showText && <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11, maxHeight: 260, overflow: 'auto', background: 'var(--s1)', padding: 10, borderRadius: 10, marginTop: 6 }}>{text || '(nothing)'}</pre>}
          </div>
          <div>
            <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>
              {rows.length === 0 ? 'No players found. Add them by hand, or try a sharper, straighter photo.' : 'Check each row against the photo and fix anything it misread. Untick anyone you don’t want.'}
            </div>
            <div className="table-wrap">
              <table className="t">
                <thead><tr><th /><th>#</th><th>First</th><th>Last</th><th>Pos</th>{showGrade && <th>Gr</th>}<th /></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.key} style={{ opacity: r.include ? 1 : 0.45 }}>
                      <td><input type="checkbox" checked={r.include} onChange={(e) => set(i, { include: e.target.checked })} aria-label="Include" /></td>
                      <td style={{ width: 64 }}>
                        <input className="input sm" value={r.number} onChange={(e) => set(i, { number: e.target.value.slice(0, 3) })} style={{ width: 52 }} />
                        {taken.has(r.number) && <div className="faint" style={{ fontSize: 10 }}>already listed</div>}
                      </td>
                      <td><input className="input sm" value={r.first} onChange={(e) => set(i, { first: e.target.value })} /></td>
                      <td><input className="input sm" value={r.last} onChange={(e) => set(i, { last: e.target.value })} /></td>
                      <td style={{ width: 76 }}>
                        <select className="select sm" value={r.pos} onChange={(e) => set(i, { pos: e.target.value })}>
                          {POS.map((p) => <option key={p} value={p}>{p || '–'}</option>)}
                        </select>
                      </td>
                      {showGrade && <td style={{ width: 60 }}><input className="input sm" value={r.grade} onChange={(e) => set(i, { grade: e.target.value })} style={{ width: 46 }} /></td>}
                      <td><button className="btn icon sm ghost" aria-label="Delete row" onClick={() => setRows((rs) => rs!.filter((_, j) => j !== i))}><Trash2 size={14} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="btn sm outline" style={{ marginTop: 10 }} onClick={() => setRows((rs) => [...rs!, { key: 'new' + Date.now(), include: true, number: '', first: '', last: '', pos: '', grade: '', height: '' }])}>
              <Plus /> Add a row
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
