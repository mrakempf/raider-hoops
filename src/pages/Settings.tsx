import { useRef } from 'react';
import { Download, Upload, RotateCcw, Eraser, Sparkles, Shield, Trophy, Database } from 'lucide-react';
import { useData, update, replaceData, resetToDemo, resetToEmpty, getData, useTeam, teamOf } from '../store';
import { PageHead, Card, Field, toast, Logo } from '../ui';
import type { AppData, Settings } from '../types';
import { cloudEnabled, useAuth, useCanEdit } from '../cloud';
import { UsersAdmin, MyAccount } from '../components/UsersAdmin';

export default function SettingsPage() {
  const data = useData();
  const s = data.settings;
  const fileIn = useRef<HTMLInputElement>(null);
  const auth = useAuth();
  const team = useTeam();
  const teamName = team === 'jv' ? 'JV' : 'varsity';
  const canEdit = useCanEdit();
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => update((d) => { d.settings[k] = v; });
  const num = (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement>) => set(k, Math.max(0, Number(e.target.value)) as any);

  const exportData = () => {
    const blob = new Blob([JSON.stringify(getData(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `raider-hoops-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Backup downloaded');
  };
  const importData = async (file: File) => {
    try {
      const d = JSON.parse(await file.text()) as AppData;
      if (d.version !== 1 || !Array.isArray(d.players)) throw new Error('bad');
      if (!confirm(cloudEnabled ? "Replace the whole team's data with this backup? Everyone sees the change right away." : 'Replace everything in the app with this backup?')) return;
      replaceData(d);
      toast('Backup restored');
    } catch {
      alert("That file isn't a Raider Hoops backup.");
    }
  };

  return (
    <div className="page" style={{ maxWidth: 1100 }}>
      <PageHead eyebrow="App" title={<span className="gold-text">Settings</span>} />

      {auth.profile && (
        <div className="col" style={{ gap: 18, marginBottom: 18 }}>
          <MyAccount />
          {canEdit && <UsersAdmin />}
        </div>
      )}

      {data.demo && canEdit && (
        <div className="card gold-edge" style={{ padding: 20, marginBottom: 18, display: 'flex', alignItems: 'center', gap: 16 }}>
          <Sparkles color="var(--gold)" />
          <div className="grow">
            <div style={{ fontWeight: 750, fontSize: 16 }}>You're looking at a demo season</div>
            <div className="muted">The roster, games and scouting reports are sample data so every screen has something to show. Start fresh when you're ready; the drill library and starter plays stay.</div>
          </div>
          <button className="btn gold" onClick={() => { if (confirm('Clear the demo roster, games, practices, scouting reports and film? Drills and starter plays stay.')) { resetToEmpty(); toast('Fresh start. Add your roster first.'); } }}>Start my season</button>
        </div>
      )}

      <div className="grid g2" style={{ gap: 18 }}>
        <Card title="Program" icon={<Shield />}>
          <div className="row" style={{ gap: 16, marginBottom: 16 }}>
            <Logo size={72} />
            <div className="muted" style={{ fontSize: 13 }}>Black and Vegas gold, with the Decatur Raider.</div>
          </div>
          <div className="col" style={{ gap: 14 }}>
            <div className="grid g2" style={{ gap: 14 }}>
              <Field label="School"><input className="input" value={s.school} onChange={(e) => set('school', e.target.value)} /></Field>
              <Field label="Team name"><input className="input" value={s.team} onChange={(e) => set('team', e.target.value)} /></Field>
            </div>
            <div className="grid g2" style={{ gap: 14 }}>
              <Field label="Season"><input className="input" value={s.season} onChange={(e) => set('season', e.target.value)} /></Field>
              <Field label="Head coach"><input className="input" value={s.coach} onChange={(e) => set('coach', e.target.value)} /></Field>
            </div>
          </div>
        </Card>

        <Card title="Game rules" icon={<Trophy />}>
          <div className="grid g2" style={{ gap: 14 }}>
            <Field label="Periods">
              <select className="select" value={s.periods} onChange={(e) => set('periods', Number(e.target.value))}>
                <option value={4}>4 quarters</option><option value={2}>2 halves</option>
              </select>
            </Field>
            <Field label="Period length (min)"><input className="input" type="number" value={s.periodMinutes} onChange={num('periodMinutes')} /></Field>
            <Field label="Overtime length (min)"><input className="input" type="number" value={s.otMinutes} onChange={num('otMinutes')} /></Field>
            <Field label="Timeouts per game"><input className="input" type="number" value={s.timeouts} onChange={num('timeouts')} /></Field>
            <Field label="Bonus on team foul #"><input className="input" type="number" value={s.bonusAt} onChange={num('bonusAt')} /></Field>
            <Field label="Team fouls reset each">
              <select className="select" value={s.foulsResetEach} onChange={(e) => set('foulsResetEach', e.target.value as Settings['foulsResetEach'])}>
                <option value="period">Quarter</option><option value="half">Half</option>
              </select>
            </Field>
            <Field label="Foul out at"><input className="input" type="number" value={s.foulOut} onChange={num('foulOut')} /></Field>
          </div>
          <div className="faint" style={{ fontSize: 12, marginTop: 12 }}>Defaults follow NFHS high school rules: four 8-minute quarters, 4-minute overtime, bonus (two shots) on the 5th team foul each quarter, foul out at 5.</div>
        </Card>
      </div>

      <div style={{ height: 18 }} />
      <Card title="Your data" icon={<Database />} className="edit-only">
        <div className="muted" style={{ marginBottom: 14 }}>{cloudEnabled ? 'Team data is saved online and shared live with everyone who signs in. Download a backup now and then to keep your own copy. Restoring a backup replaces the team data for everyone.' : 'Everything is saved in this browser on this device. Nothing is sent anywhere. Download a backup to move your data to another device (an iPad on the bench, a laptop in the office) or to keep it safe.'}</div>
        <div className="row wrap">
          <button className="btn gold" onClick={exportData}><Download /> Download backup</button>
          <button className="btn" onClick={() => fileIn.current?.click()}><Upload /> Restore from backup</button>
          <input ref={fileIn} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
          <span className="grow" />
          <button className="btn danger" onClick={() => { if (confirm(`Clear the ${teamName} roster (${data.players.length} players) and schedule (${data.games.length} games, with their stats)? The other team, practices, scouting reports, drills and plays stay. This cannot be undone.`)) { const gone = new Set([...data.players, ...data.games].map((x) => x.id)); update((d) => { d.players = d.players.filter((p) => teamOf(p) !== team); d.games = d.games.filter((g) => teamOf(g) !== team); for (const f of d.films) { if (f.gameId && gone.has(f.gameId)) delete f.gameId; for (const t of f.tags) t.playerIds = t.playerIds.filter((id) => !gone.has(id)); } }); toast(`${team === 'jv' ? 'JV' : 'Varsity'} roster and schedule cleared`); } }}><Eraser /> Clear {teamName} roster & schedule</button>
          <button className="btn ghost" onClick={() => { if (confirm('Load the demo season? This replaces everything currently in the app.')) { resetToDemo(); toast('Demo season loaded'); } }}><RotateCcw /> Load demo season</button>
        </div>
        <div className="faint" style={{ fontSize: 12, marginTop: 12 }}>Film video files stay on the device where you loaded them and aren't part of the backup. Tags and notes are.</div>
      </Card>
    </div>
  );
}
