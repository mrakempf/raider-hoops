import { useState } from 'react';
import { LogIn, ShieldCheck, Loader2 } from 'lucide-react';
import { Logo } from '../ui';
import { signIn, setupAdmin, useAuth } from '../cloud';
import { readLocalData } from '../store';

export default function Login() {
  const a = useAuth();
  if (a.status === 'loading') {
    return (
      <div className="login-wrap">
        <Logo size={96} className="login-logo pulse" />
      </div>
    );
  }
  return a.status === 'setup' ? <Setup /> : <SignIn error={a.error} />;
}

function Shell({ children, eyebrow }: { children: React.ReactNode; eyebrow: string }) {
  return (
    <div className="login-wrap">
      <div className="login-glow" />
      <form className="login-card" onSubmit={(e) => e.preventDefault()}>
        <Logo size={92} className="login-logo" />
        <div className="eyebrow" style={{ marginTop: 18 }}>{eyebrow}</div>
        <div className="display login-title">
          <span className="gold-text">Decatur</span> Raiders
        </div>
        <div className="login-sub">Girls Basketball</div>
        {children}
      </form>
    </div>
  );
}

function SignIn({ error }: { error?: string }) {
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(error || '');
  const go = async () => {
    if (!u.trim() || !p) return setErr('Enter your username and password');
    setBusy(true);
    setErr('');
    try {
      await signIn(u, p);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Shell eyebrow="Team login">
      <label className="login-field">
        <span>Username</span>
        <input className="input" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={u} onChange={(e) => setU(e.target.value)} autoFocus />
      </label>
      <label className="login-field">
        <span>Password</span>
        <input className="input" type="password" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
      </label>
      {err && <div className="login-err">{err}</div>}
      <button type="submit" className="btn gold login-btn" onClick={go} disabled={busy}>
        {busy ? <Loader2 className="spin" /> : <LogIn />} Sign in
      </button>
      <div className="login-foot">Raider Pride</div>
    </Shell>
  );
}

function Setup() {
  const local = readLocalData();
  const hasLocal = !!local && !local.demo && (local.players.length > 0 || local.games.length > 0);
  const [u, setU] = useState('admin');
  const [name, setName] = useState('');
  const [p, setP] = useState('');
  const [p2, setP2] = useState('');
  const [upload, setUpload] = useState(hasLocal);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    if (p.length < 6) return setErr('Use at least 6 characters for the password');
    if (p !== p2) return setErr("The passwords don't match");
    setBusy(true);
    setErr('');
    try {
      await setupAdmin(u, p, name || 'Admin', upload);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Shell eyebrow="First-time setup">
      <div className="login-note"><ShieldCheck size={16} /> Create the admin account. You'll add the coach, parent and player logins from Settings → Users.</div>
      <label className="login-field"><span>Admin username</span><input className="input" autoCapitalize="none" value={u} onChange={(e) => setU(e.target.value)} /></label>
      <label className="login-field"><span>Your name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="login-field"><span>Password</span><input className="input" type="password" autoComplete="new-password" value={p} onChange={(e) => setP(e.target.value)} /></label>
      <label className="login-field"><span>Password again</span><input className="input" type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} /></label>
      {hasLocal && (
        <label className="login-check">
          <input type="checkbox" checked={upload} onChange={(e) => setUpload(e.target.checked)} />
          Start the team with this device's data ({local!.players.length} players, {local!.games.length} games)
        </label>
      )}
      {err && <div className="login-err">{err}</div>}
      <button type="submit" className="btn gold login-btn" onClick={go} disabled={busy}>
        {busy ? <Loader2 className="spin" /> : <ShieldCheck />} Create admin account
      </button>
    </Shell>
  );
}
