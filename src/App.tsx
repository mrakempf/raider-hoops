import { useEffect } from 'react';
import { Home, Users, CalendarDays, Radio, ClipboardList, Dumbbell, PenTool, Binoculars, Clapperboard, BarChart3, BookOpen, Settings as Cog } from 'lucide-react';
import { useData } from './store';
import { useRoute, go, Logo, Toasts, todayISO } from './ui';
import { season } from './stats';
import Dashboard from './pages/Dashboard';
import Roster from './pages/Roster';
import PlayerPage from './pages/PlayerPage';
import Schedule from './pages/Schedule';
import GameLive from './pages/GameLive';
import GameReport from './pages/GameReport';
import Practice from './pages/Practice';
import Drills from './pages/Drills';
import Playbook from './pages/Playbook';
import PlayEditor from './pages/PlayEditor';
import Scouting from './pages/Scouting';
import Film from './pages/Film';
import Analytics from './pages/Analytics';
import SettingsPage from './pages/Settings';
import Rulebook from './pages/Rulebook';

const NAV = [
  { group: 'Team', items: [
    { path: '', label: 'Locker Room', icon: Home },
    { path: 'schedule', label: 'Schedule', icon: CalendarDays },
    { path: 'gameday', label: 'Game Day', icon: Radio },
    { path: 'roster', label: 'Roster', icon: Users },
  ] },
  { group: 'Prepare', items: [
    { path: 'practice', label: 'Practice Planner', icon: ClipboardList },
    { path: 'drills', label: 'Drill Library', icon: Dumbbell },
    { path: 'playbook', label: 'Playbook', icon: PenTool },
    { path: 'scouting', label: 'Scouting', icon: Binoculars },
    { path: 'rulebook', label: 'Rule Book', icon: BookOpen },
  ] },
  { group: 'Review', items: [
    { path: 'film', label: 'Film Room', icon: Clapperboard },
    { path: 'analytics', label: 'Season Analytics', icon: BarChart3 },
  ] },
];

export default function App() {
  const route = useRoute();
  const data = useData();
  const [section, arg, sub] = route;
  const routeKey = route.join('/');
  useEffect(() => {
    document.getElementById('main')?.scrollTo({ top: 0 });
  }, [routeKey]);
  const live = data.games.find((g) => g.status === 'live');
  const s = season(data.games, data.settings);

  const gameDay = () => {
    if (live) return go(`game/${live.id}`);
    const next = data.games.filter((g) => g.status === 'scheduled' && g.date >= todayISO()).sort((a, b) => a.date.localeCompare(b.date))[0];
    go(next ? `game/${next.id}` : 'schedule');
  };
  const nav = (p: string) => (p === 'gameday' ? gameDay() : go(p));
  const activeKey = section === 'game' ? 'gameday' : section === 'player' ? 'roster' : section || '';

  let page;
  switch (section) {
    case undefined: page = <Dashboard />; break;
    case 'roster': page = <Roster />; break;
    case 'player': page = <PlayerPage id={arg} />; break;
    case 'schedule': page = <Schedule />; break;
    case 'game': page = sub === 'report' ? <GameReport id={arg} /> : <GameLive id={arg} />; break;
    case 'practice': page = <Practice id={arg} run={sub === 'run'} />; break;
    case 'drills': page = <Drills />; break;
    case 'playbook': page = arg ? <PlayEditor id={arg} /> : <Playbook />; break;
    case 'scouting': page = <Scouting id={arg} />; break;
    case 'film': page = <Film id={arg} />; break;
    case 'rulebook': page = <Rulebook />; break;
    case 'analytics': page = <Analytics />; break;
    case 'settings': page = <SettingsPage />; break;
    default: page = <Dashboard />;
  }

  return (
    <div className="app">
      <aside className="rail">
        <div className="brand" onClick={() => go('')} style={{ cursor: 'pointer' }}>
          <Logo size={48} />
          <div className="brand-text">
            <div className="brand-name gold-text">{data.settings.team}</div>
            <div className="brand-name" style={{ fontSize: 15, marginTop: 2 }}>Hoops HQ</div>
            <div className="brand-sub">{data.settings.school} · {data.settings.season}</div>
          </div>
        </div>
        {NAV.map((g) => (
          <div className="nav-group" key={g.group}>
            <div className="nav-label">{g.group}</div>
            {g.items.map((it) => (
              <button key={it.path} className={`nav-item ${activeKey === it.path ? 'active' : ''}`} onClick={() => nav(it.path)} title={it.label}>
                <it.icon />
                <span>{it.label}</span>
                {it.path === 'gameday' && live && <i className="live-dot" />}
              </button>
            ))}
          </div>
        ))}
        <div className="nav-group">
          <button className={`nav-item ${activeKey === 'settings' ? 'active' : ''}`} onClick={() => go('settings')} title="Settings">
            <Cog />
            <span>Settings</span>
          </button>
        </div>
        <div className="rail-foot">
          <div className="eyebrow" style={{ fontSize: 10 }}>Season record</div>
          <div className="record-mini">
            <span className="display gold-text">{s.wins}–{s.losses}</span>
            {s.streak && <span className={`chip ${s.streak[0] === 'W' ? 'win' : 'loss'}`}>{s.streak}</span>}
          </div>
        </div>
      </aside>
      <main className="main" id="main">
        <div key={route.join('/')}>{page}</div>
      </main>
      <nav className="tabbar">
        {[
          { p: '', l: 'Home', i: Home },
          { p: 'gameday', l: 'Game', i: Radio },
          { p: 'practice', l: 'Practice', i: ClipboardList },
          { p: 'playbook', l: 'Plays', i: PenTool },
          { p: 'film', l: 'Film', i: Clapperboard },
          { p: 'analytics', l: 'Stats', i: BarChart3 },
          { p: 'rulebook', l: 'Rules', i: BookOpen },
        ].map((t) => (
          <button key={t.p} className={activeKey === t.p ? 'active' : ''} onClick={() => nav(t.p)}>
            <t.i />
            {t.l}
          </button>
        ))}
      </nav>
      <Toasts />
    </div>
  );
}
