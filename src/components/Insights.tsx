import { useMemo, useState, type ReactNode } from 'react';
import { ThumbsUp, Wrench, Plus, Dumbbell, Sparkles, ChevronDown } from 'lucide-react';
import type { Drill } from '../types';
import { update, uid, useData, stampTeam, getTeam, teamOf } from '../store';
import { go, toast, todayISO } from '../ui';
import { useCanEdit } from '../cloud';
import { findDrills, type Insight, type Gauge as GaugeT } from '../insights';

/** Horizontal gauge: track from min→max, gold tick at the typical value, dot at ours. */
export function Gauge({ g, tone }: { g: GaugeT; tone: Insight['tone'] }) {
  const pos = (v: number) => Math.max(0, Math.min(100, ((v - g.min) / (g.max - g.min)) * 100));
  const v = pos(g.value);
  const b = pos(g.bench);
  return (
    <div className="gauge" aria-label={`${g.fmt(g.value)} vs typical ${g.fmt(g.bench)}`}>
      <div className={`gauge-track ${g.higherBetter ? '' : 'rev'}`} />
      <div className="gauge-bench" style={{ left: `${b}%` }}><span>typ {g.fmt(g.bench)}</span></div>
      <div className={`gauge-dot ${tone}`} style={{ left: `${v}%` }} />
    </div>
  );
}

export function InsightItem({ i, onAddDrill: add, showDrills = true }: { i: Insight; onAddDrill?: (d: Drill) => void; showDrills?: boolean }) {
  const drills = useData((d) => d.drills);
  const onAddDrill = useCanEdit() ? add : undefined;
  const sugg = showDrills ? findDrills(i.drills, drills) : [];
  return (
    <div className={`insight ${i.tone}`}>
      <div className="insight-hd">
        <span className="insight-area">{i.area}</span>
        {i.gauge && <span className="insight-val">{i.gauge.fmt(i.gauge.value)}</span>}
      </div>
      <div className="insight-title">{i.title}</div>
      <div className="insight-detail">{i.detail}</div>
      {i.gauge && <Gauge g={i.gauge} tone={i.tone} />}
      {sugg.length > 0 && (
        <div className="insight-drills">
          <Dumbbell size={13} />
          {sugg.map((d) => (
            <button key={d.id} className="chip drill-chip" onClick={() => onAddDrill?.(d)} disabled={!onAddDrill} title={onAddDrill ? 'Add to next practice' : d.name}>
              {d.name} {onAddDrill && <Plus size={11} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Add a drill to the next upcoming practice (today or later); create one for tomorrow if none. */
export function addDrillToNextPractice(d: Drill) {
  const today = todayISO();
  let target = '';
  update((data) => {
    const next = [...data.practices].filter((p) => teamOf(p) === getTeam() && p.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (next) {
      target = next.id;
      if (!next.blocks.some((b) => b.drillId === d.id)) next.blocks.push({ id: uid(), drillId: d.id, name: d.name, category: d.category, minutes: d.minutes, notes: 'From stat insights' });
    } else {
      const t = new Date();
      t.setDate(t.getDate() + 1);
      target = uid();
      data.practices.push({ ...stampTeam(), id: target, date: t.toISOString().slice(0, 10), start: '15:30', focus: 'Stat insights', notes: '', blocks: [{ id: uid(), drillId: d.id, name: d.name, category: d.category, minutes: d.minutes, notes: 'From stat insights' }] });
    }
  });
  toast(`${d.name} added to next practice`);
  return target;
}

/** Build a practice from the "needs work" list: warm-up, the suggested drills, scrimmage. */
export function buildPracticeFrom(list: Insight[], drills: Drill[], focus: string) {
  const picked: Drill[] = [];
  for (const i of list) for (const d of findDrills(i.drills, drills)) if (!picked.some((p) => p.id === d.id) && picked.length < 6) picked.push(d);
  const byName = (n: string) => drills.find((d) => d.name === n);
  const seq = [byName('Dynamic Warm-up'), ...picked, byName('Water / Huddle'), byName('Controlled Scrimmage')].filter(Boolean) as Drill[];
  const t = new Date();
  t.setDate(t.getDate() + 1);
  const id = uid();
  update((data) =>
    data.practices.push({
      ...stampTeam(),
      id, date: t.toISOString().slice(0, 10), start: '15:30', focus, notes: `Built from stat insights: ${list.slice(0, 4).map((i) => i.title).join(', ')}.`,
      blocks: seq.map((d) => ({ id: uid(), drillId: d.id, name: d.name, category: d.category, minutes: d.minutes, notes: '' })),
    }),
  );
  toast('Practice built for tomorrow');
  go(`practice/${id}`);
}

export function InsightColumn({ title, icon, tone, items, empty, max = 5, onAddDrill, showDrills }: { title: string; icon: ReactNode; tone: Insight['tone']; items: Insight[]; empty: string; max?: number; onAddDrill?: (d: Drill) => void; showDrills?: boolean }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, max);
  return (
    <div className={`insight-col ${tone}`}>
      <div className="insight-col-hd">{icon}<span>{title}</span><span className="count">{items.length}</span></div>
      {shown.length ? shown.map((i) => <InsightItem key={i.id} i={i} onAddDrill={onAddDrill} showDrills={showDrills} />) : <div className="faint" style={{ fontSize: 13, padding: '8px 2px' }}>{empty}</div>}
      {items.length > max && (
        <button className="btn ghost sm" onClick={() => setAll(!all)} style={{ alignSelf: 'flex-start' }}>
          <ChevronDown size={14} style={{ transform: all ? 'rotate(180deg)' : undefined }} /> {all ? 'Show fewer' : `${items.length - max} more`}
        </button>
      )}
    </div>
  );
}

/** Team "Doing well / Needs work" with drill suggestions. */
export function TeamInsights({ insights, players }: { insights: Insight[]; players?: Insight[] }) {
  const canEdit = useCanEdit();
  const drills = useData((d) => d.drills);
  const good = useMemo(() => insights.filter((i) => i.tone === 'good'), [insights]);
  const bad = useMemo(() => insights.filter((i) => i.tone !== 'good'), [insights]);
  if (!insights.length) return null;
  return (
    <section className="card insights-card">
      <div className="card-hd">
        <h3><Sparkles /> Scouting <span className="gold-text">ourselves</span></h3>
        {bad.some((i) => i.drills?.length) && (
          <button className="btn edit-only gold sm" onClick={() => buildPracticeFrom(bad, drills, bad.slice(0, 2).map((i) => i.title).join(' + '))}>
            <Dumbbell size={15} /> Build a practice from these
          </button>
        )}
      </div>
      <div className="insight-grid">
        <InsightColumn title="Doing well" icon={<ThumbsUp size={16} />} tone="good" items={good} empty="Not enough tracked games yet." onAddDrill={addDrillToNextPractice} />
        <InsightColumn title="Needs work" icon={<Wrench size={16} />} tone="bad" items={bad} empty="Nothing stands out. Nice." onAddDrill={addDrillToNextPractice} />
      </div>
      {players && players.length > 0 && (
        <div className="insight-players">
          <div className="eyebrow" style={{ marginBottom: 8 }}>Player notes</div>
          <div className="insight-player-grid">
            {players.slice(0, 6).map((i) => <InsightItem key={i.id} i={i} onAddDrill={addDrillToNextPractice} />)}
          </div>
        </div>
      )}
      <div className="faint" style={{ fontSize: 11, marginTop: 12 }}>
        "Typical" marks are rough Michigan high school varsity norms (32-minute games, no shot clock). {canEdit ? 'Tap a drill to drop it into your next practice.' : ''}
      </div>
    </section>
  );
}
