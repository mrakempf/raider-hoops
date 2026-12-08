import { useEffect, useMemo, useState } from 'react';
import { UserPlus, KeyRound, Trash2, Users, Loader2, Shirt, ShieldCheck } from 'lucide-react';
import { Card, Modal, Field, toast } from '../ui';
import { useData } from '../store';
import type { Player } from '../types';
import { manageUsers, changeMyPassword, useAuth, type Profile, type Role } from '../cloud';

const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', coach: 'Coach', player: 'Player', parent: 'Parent' };
const ROLE_NOTE: Record<Role, string> = {
  admin: 'Full access, including the admin account',
  coach: 'Full access: edit everything, keep stats, manage users',
  player: 'Sees everything, cannot change anything',
  parent: 'Locker Room, Schedule and live Game Day only',
};

/** Username suggestion for a player: first initial + last name, e.g. jalcauter. */
export function playerUsername(first: string, last: string) {
  return (first.trim()[0] + last.trim()).toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function UsersAdmin() {
  const me = useAuth().profile!;
  const players = useData((d) => d.players);
  const [users, setUsers] = useState<Profile[] | null>(null);
  const [err, setErr] = useState('');
  const [adding, setAdding] = useState(false);
  const [pw, setPw] = useState<Profile | null>(null);
  const [roster, setRoster] = useState(false);

  const load = async () => {
    try {
      const r = await manageUsers<{ users: Profile[] }>({ action: 'list' });
      setUsers(r.users);
      setErr('');
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const order: Role[] = ['admin', 'coach', 'parent', 'player'];
  const sorted = useMemo(() => (users || []).slice().sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role) || a.username.localeCompare(b.username)), [users]); // eslint-disable-line
  const missing = players.filter((p) => p.active && !(users || []).some((u) => u.player_id === p.id || u.username === playerUsername(p.first, p.last)));

  const setRole = async (u: Profile, role: Role) => {
    try {
      await manageUsers({ action: 'update', id: u.id, role });
      toast(`${u.username} is now ${ROLE_LABEL[role].toLowerCase()}`);
      load();
    } catch (e) {
      toast((e as Error).message);
    }
  };
  const remove = async (u: Profile) => {
    if (!confirm(`Delete the login "${u.username}"? Anyone using it will be signed out.`)) return;
    try {
      await manageUsers({ action: 'delete', id: u.id });
      toast(`${u.username} deleted`);
      load();
    } catch (e) {
      toast((e as Error).message);
    }
  };

  return (
    <Card title="Users" icon={<Users />} action={
      <div className="row wrap" style={{ gap: 8 }}>
        {missing.length > 0 && <button className="btn sm outline" onClick={() => setRoster(true)}><Shirt /> Player logins ({missing.length})</button>}
        <button className="btn sm gold" onClick={() => setAdding(true)}><UserPlus /> Add user</button>
      </div>
    }>
      <div className="muted" style={{ fontSize: 13, marginBottom: 12 }}>Many people can sign in with the same login at once (the parent login, for example). Signing out only signs out that one device.</div>
      {err && <div className="login-err">{err}</div>}
      {!users && !err && <div className="muted"><Loader2 className="spin" size={16} /> Loading…</div>}
      {users && (
        <div className="table-wrap">
          <table className="t users-t">
            <thead><tr><th>Username</th><th>Name</th><th>Access</th><th /></tr></thead>
            <tbody>
              {sorted.map((u) => {
                const locked = u.role === 'admin' && me.role !== 'admin';
                return (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 650 }}>{u.username}{u.id === me.id && <span className="faint" style={{ fontSize: 11, marginLeft: 6 }}>you</span>}</td>
                    <td className="muted">{u.display_name}</td>
                    <td>
                      <select className="select sm" value={u.role} disabled={locked || u.id === me.id} title={ROLE_NOTE[u.role]} onChange={(e) => setRole(u, e.target.value as Role)}>
                        {(Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== 'admin' || me.role === 'admin' || u.role === 'admin').map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                      </select>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {!locked && <button className="btn sm ghost" onClick={() => setPw(u)}><KeyRound size={14} /> Password</button>}
                      {!locked && u.id !== me.id && <button className="btn icon sm ghost" aria-label={`Delete ${u.username}`} onClick={() => remove(u)}><Trash2 size={14} /></button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="role-key">
        {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <div key={r}><b>{ROLE_LABEL[r]}</b> <span className="muted">{ROLE_NOTE[r]}</span></div>)}
      </div>
      {adding && <AddUser isAdmin={me.role === 'admin'} onClose={() => setAdding(false)} onDone={load} />}
      {pw && <SetPassword user={pw} self={pw.id === me.id} onClose={() => setPw(null)} />}
      {roster && <RosterLogins missing={missing} onClose={() => setRoster(false)} onDone={load} />}
    </Card>
  );
}

function AddUser({ isAdmin, onClose, onDone }: { isAdmin: boolean; onClose: () => void; onDone: () => void }) {
  const players = useData((d) => d.players);
  const [f, setF] = useState({ username: '', display_name: '', role: 'parent' as Role, password: '', player_id: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      await manageUsers({ action: 'create', ...f, player_id: f.role === 'player' ? f.player_id || null : null });
      toast(`${f.username.toLowerCase()} created`);
      onDone();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal title="Add user" onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn gold" onClick={save} disabled={busy}>{busy ? <Loader2 className="spin" /> : <UserPlus />} Create</button></>}>
      <div className="col" style={{ gap: 14 }}>
        <div className="grid g2" style={{ gap: 14 }}>
          <Field label="Username"><input className="input" autoCapitalize="none" autoComplete="off" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field>
          <Field label="Password"><input className="input" type="text" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        </div>
        <div className="grid g2" style={{ gap: 14 }}>
          <Field label="Name (optional)"><input className="input" value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} /></Field>
          <Field label="Access">
            <select className="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
              {(Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== 'admin' || isAdmin).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </Field>
        </div>
        {f.role === 'player' && (
          <Field label="Roster player">
            <select className="select" value={f.player_id} onChange={(e) => setF({ ...f, player_id: e.target.value })}>
              <option value="">Not linked</option>
              {players.map((p) => <option key={p.id} value={p.id}>#{p.number} {p.first} {p.last}</option>)}
            </select>
          </Field>
        )}
        <div className="faint" style={{ fontSize: 12 }}>{ROLE_NOTE[f.role]}. Usernames are 3–32 lowercase letters or numbers; passwords need 6+ characters.</div>
        {err && <div className="login-err">{err}</div>}
      </div>
    </Modal>
  );
}

function SetPassword({ user, self, onClose }: { user: Profile; self: boolean; onClose: () => void }) {
  const [p, setP] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      if (self) await changeMyPassword(p);
      else await manageUsers({ action: 'set_password', id: user.id, password: p });
      toast(`Password changed for ${user.username}`);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal title={`New password for ${user.username}`} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn gold" onClick={save} disabled={busy || p.length < 6}>{busy ? <Loader2 className="spin" /> : <KeyRound />} Save password</button></>}>
      <Field label="New password"><input className="input" type="text" autoComplete="new-password" autoFocus value={p} onChange={(e) => setP(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && p.length >= 6 && save()} /></Field>
      <div className="faint" style={{ fontSize: 12, marginTop: 10 }}>At least 6 characters. Devices already signed in with this login stay signed in.</div>
      {err && <div className="login-err" style={{ marginTop: 10 }}>{err}</div>}
    </Modal>
  );
}

function RosterLogins({ missing: list, onClose, onDone }: { missing: Player[]; onClose: () => void; onDone: () => void }) {
  const [prefix, setPrefix] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ username: string; password: string; name: string }[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const rows = list.map((p) => ({ p, username: playerUsername(p.first, p.last), password: `${prefix}${p.number}` }));
  const create = async () => {
    setBusy(true);
    try {
      const r = await manageUsers<{ users: Profile[]; errors: string[] }>({
        action: 'bulk_create',
        users: rows.map((x) => ({ username: x.username, password: x.password, role: 'player', display_name: `${x.p.first} ${x.p.last}`, player_id: x.p.id })),
      });
      setDone(rows.filter((x) => r.users.some((u) => u.username === x.username)).map((x) => ({ username: x.username, password: x.password, name: `#${x.p.number} ${x.p.first} ${x.p.last}` })));
      setErrors(r.errors);
      onDone();
    } catch (e) {
      setErrors([(e as Error).message]);
    }
    setBusy(false);
  };
  const ok = prefix.length > 0 && rows.every((x) => x.password.length >= 6 && x.username.length >= 3);
  return (
    <Modal wide title="Player logins" onClose={onClose} footer={done ? <button className="btn gold" onClick={onClose}>Done</button> : <><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn gold" onClick={create} disabled={busy || !ok}>{busy ? <Loader2 className="spin" /> : <ShieldCheck />} Create {rows.length} logins</button></>}>
      {!done ? (
        <>
          <div className="muted" style={{ fontSize: 13, marginBottom: 12 }}>Username is first initial + last name. Password is the word below + jersey number. Players can see everything but can't change anything.</div>
          <Field label="Password word (before the jersey number)">
            <input className="input" autoCapitalize="none" autoComplete="off" value={prefix} onChange={(e) => setPrefix(e.target.value.replace(/\s/g, ''))} placeholder="e.g. a team word" />
          </Field>
          <div className="table-wrap" style={{ marginTop: 14 }}>
            <table className="t">
              <thead><tr><th>Player</th><th>Username</th><th>Password</th></tr></thead>
              <tbody>{rows.map((x) => <tr key={x.p.id}><td>#{x.p.number} {x.p.first} {x.p.last}</td><td style={{ fontWeight: 650 }}>{x.username}</td><td className="muted">{prefix ? x.password : '…'}</td></tr>)}</tbody>
            </table>
          </div>
          {prefix && !ok && <div className="faint" style={{ fontSize: 12, marginTop: 8 }}>Each password needs at least 6 characters; use a longer word.</div>}
        </>
      ) : (
        <>
          <div className="muted" style={{ fontSize: 13, marginBottom: 12 }}>Created. Hand these out, or print this window.</div>
          <table className="t">
            <thead><tr><th>Player</th><th>Username</th><th>Password</th></tr></thead>
            <tbody>{done.map((x) => <tr key={x.username}><td>{x.name}</td><td style={{ fontWeight: 650 }}>{x.username}</td><td>{x.password}</td></tr>)}</tbody>
          </table>
        </>
      )}
      {errors.length > 0 && <div className="login-err" style={{ marginTop: 12 }}>{errors.join(' · ')}</div>}
    </Modal>
  );
}

/** Change your own password (players and coaches). */
export function MyAccount() {
  const me = useAuth().profile!;
  const [open, setOpen] = useState(false);
  return (
    <Card title="My account" icon={<KeyRound />}>
      <div className="row between wrap" style={{ gap: 12 }}>
        <div>
          <div style={{ fontWeight: 700 }}>{me.display_name || me.username}</div>
          <div className="muted" style={{ fontSize: 13 }}>Signed in as <b>{me.username}</b> · {ROLE_LABEL[me.role]}</div>
        </div>
        <button className="btn outline sm" onClick={() => setOpen(true)}><KeyRound /> Change my password</button>
      </div>
      {open && <SetPassword user={me} self onClose={() => setOpen(false)} />}
    </Card>
  );
}
