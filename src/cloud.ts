// Cloud mode: Supabase sign-in, team data sync and live updates.
// Without VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY the app runs in local mode (everything in this browser, full access).
import { useSyncExternalStore } from 'react';
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import type { AppData, Settings } from './types';
import { applyRemote, getData, readLocalData, replaceData, setCloudHooks, setStorageKey } from './store';
import { defaultSettings, emptyData } from './seed';
import { toast } from './ui';

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const cloudEnabled = !!(URL && ANON);
export const sb = cloudEnabled ? createClient(URL!, ANON!, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'raider-hoops-auth' } }) : null;

const DOMAIN = 'users.raider-hoops.app';
const CACHE = 'raider-hoops:cloud-cache';
const QUEUE = 'raider-hoops:cloud-queue';
const CLIENT = Math.random().toString(36).slice(2, 12);
const SYNCED = ['players', 'games', 'drills', 'practices', 'plays', 'scouts', 'films'] as const;
type Coll = (typeof SYNCED)[number] | 'settings';

export type Role = 'admin' | 'coach' | 'player' | 'parent';
export interface Profile { id: string; username: string; role: Role; display_name: string; player_id: string | null }

type Status = 'loading' | 'local' | 'setup' | 'signedOut' | 'ready';
interface AuthState { status: Status; profile: Profile | null; sync: 'saved' | 'saving' | 'offline'; error?: string }
let auth: AuthState = { status: cloudEnabled ? 'loading' : 'local', profile: null, sync: 'saved' };
const subs = new Set<() => void>();
function setAuth(p: Partial<AuthState>) {
  auth = { ...auth, ...p };
  subs.forEach((l) => l());
}
export function useAuth() {
  return useSyncExternalStore((l) => (subs.add(l), () => subs.delete(l)), () => auth);
}
export const canEditRole = (r?: Role | null) => !cloudEnabled || r === 'admin' || r === 'coach';
/** Dev only: localStorage 'rh-dev-role' = player | parent previews another role in local mode. */
const devRole = (import.meta.env.DEV && (localStorage.getItem('rh-dev-role') as Role | null)) || null;
export function useCanEdit() {
  const a = useAuth();
  if (devRole) return devRole === 'admin' || devRole === 'coach';
  return a.status === 'local' || canEditRole(a.profile?.role);
}
export function useRole(): Role {
  const a = useAuth();
  if (devRole) return devRole;
  return a.status === 'local' ? 'admin' : a.profile?.role || 'parent';
}

// ---------------- sign-in ----------------
const emailFor = (username: string) => `${username.trim().toLowerCase()}@${DOMAIN}`;

export async function initCloud() {
  if (!sb) return;
  const { data } = await sb.auth.getSession();
  if (data.session) return enter(data.session.user.id);
  const { data: setup } = await sb.rpc('needs_setup');
  setAuth({ status: setup ? 'setup' : 'signedOut' });
}

export async function signIn(username: string, password: string) {
  if (!sb) return;
  const { data, error } = await sb.auth.signInWithPassword({ email: emailFor(username), password });
  if (error) throw new Error(/invalid/i.test(error.message) ? 'Wrong username or password' : error.message);
  await enter(data.user.id);
}

/** Signs out this device only, so others sharing the same login stay signed in. */
export async function signOut() {
  if (!sb) return;
  channel?.unsubscribe();
  channel = null;
  setCloudHooks(null, null);
  localStorage.removeItem(CACHE);
  localStorage.removeItem(QUEUE);
  queue.clear();
  await sb.auth.signOut({ scope: 'local' });
  applyRemote(blank());
  setAuth({ status: 'signedOut', profile: null });
}

export async function changeMyPassword(password: string) {
  if (!sb) return;
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw new Error(error.message);
}

export async function manageUsers<T = any>(body: Record<string, unknown>): Promise<T> {
  if (!sb) throw new Error('Cloud is not set up');
  const { data, error } = await sb.functions.invoke('manage-users', { body });
  if (error) {
    let msg = error.message;
    try { msg = (await (error as any).context.json()).error || msg; } catch { /* keep msg */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

/** First run: create the admin account, sign in, and fill the team cloud. */
export async function setupAdmin(username: string, password: string, display_name: string, uploadLocal: boolean) {
  await manageUsers({ action: 'setup', username, password, display_name });
  await signIn(username, password);
  const local = readLocalData();
  const { count } = await sb!.from('items').select('id', { count: 'exact', head: true });
  if (!count) {
    const start = uploadLocal && local && !local.demo ? local : emptyData(local?.settings || defaultSettings);
    replaceData({ ...start, demo: false, docs: local?.docs });
  }
}

async function enter(userId: string) {
  const { data: profile, error } = await sb!.from('profiles').select('id, username, role, display_name, player_id').eq('id', userId).single();
  if (error || !profile) {
    await sb!.auth.signOut({ scope: 'local' });
    setAuth({ status: 'signedOut', error: 'This login has no team account. Ask the coach to set it up.' });
    return;
  }
  setStorageKey(CACHE);
  try {
    const q = JSON.parse(localStorage.getItem(QUEUE) || '[]') as [string, Pending][];
    q.forEach(([k, v]) => queue.set(k, v));
  } catch { /* ignore */ }
  let cached: AppData | null = null;
  try { cached = JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch { /* ignore */ }
  applyRemote(cached || blank());
  setAuth({ status: 'ready', profile: profile as Profile, error: undefined });
  setCloudHooks(guard, onLocalChange);
  await refresh();
  subscribe();
  flush();
}

// ---------------- loading ----------------
/** Empty team shell shown until the server data arrives (never the demo season). */
function blank(): AppData {
  return { version: 1, settings: { ...defaultSettings }, players: [], games: [], drills: [], practices: [], plays: [], scouts: [], films: [], docs: readLocalData()?.docs, demo: false };
}
const ords = new Map<string, number>();
const k = (c: string, id: string) => `${c}/${id}`;

async function fetchAll() {
  const rows: { collection: Coll; id: string; data: any; ord: number }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb!.from('items').select('collection, id, data, ord').range(from, from + 999);
    if (error) throw error;
    rows.push(...(data as any));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

/** Full reload from the server (on sign-in, reconnect, and when the app comes back to the foreground). */
export async function refresh() {
  if (!sb || auth.status !== 'ready') return;
  try {
    const rows = await fetchAll();
    const cur = getData();
    const next: AppData = { version: 1, settings: { ...defaultSettings }, players: [], games: [], drills: [], practices: [], plays: [], scouts: [], films: [], docs: cur.docs, demo: false };
    ords.clear();
    rows.sort((a, b) => a.ord - b.ord);
    for (const r of rows) {
      ords.set(k(r.collection, r.id), r.ord);
      if (r.collection === 'settings') next.settings = { ...defaultSettings, ...(r.data as Settings) };
      else if ((SYNCED as readonly string[]).includes(r.collection)) (next[r.collection as (typeof SYNCED)[number]] as any[]).push(r.data);
    }
    // Keep this device's unsent edits on top.
    for (const [key, p] of queue) {
      if (p.collection === 'settings') { if (p.data) next.settings = p.data; continue; }
      const arr = next[p.collection] as any[];
      const i = arr.findIndex((x) => x.id === p.id);
      if (!p.data) { if (i >= 0) arr.splice(i, 1); }
      else if (i >= 0) arr[i] = p.data;
      else arr.push(p.data);
      ords.set(key, p.ord);
    }
    applyRemote(next);
  } catch (e) {
    console.warn('Refresh failed', e);
    setAuth({ sync: 'offline' });
  }
}

// ---------------- live updates ----------------
let channel: RealtimeChannel | null = null;
let wasDown = false;
function subscribe() {
  channel?.unsubscribe();
  channel = sb!
    .channel('team-items')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, (p: any) => {
      const row = p.eventType === 'DELETE' ? p.old : p.new;
      if (!row?.collection) return;
      if (p.eventType !== 'DELETE' && row.client === CLIENT) return; // our own write
      const key = k(row.collection, row.id);
      if (queue.has(key)) return; // we have a newer local edit for this record
      const cur = getData();
      if (row.collection === 'settings') {
        if (p.eventType !== 'DELETE') applyRemote({ ...cur, settings: { ...defaultSettings, ...row.data } });
        return;
      }
      if (!(SYNCED as readonly string[]).includes(row.collection)) return;
      const c = row.collection as (typeof SYNCED)[number];
      const arr = [...(cur[c] as any[])];
      const i = arr.findIndex((x) => x.id === row.id);
      if (p.eventType === 'DELETE') {
        if (i < 0) return;
        arr.splice(i, 1);
        ords.delete(key);
      } else {
        ords.set(key, row.ord ?? 0);
        if (i >= 0) arr[i] = row.data;
        else {
          const at = arr.findIndex((x) => (ords.get(k(c, x.id)) ?? 0) > (row.ord ?? 0));
          if (at < 0) arr.push(row.data);
          else arr.splice(at, 0, row.data);
        }
      }
      applyRemote({ ...cur, [c]: arr });
    })
    .subscribe((s) => {
      if (s === 'SUBSCRIBED') {
        if (wasDown) refresh();
        wasDown = false;
      } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') {
        wasDown = true;
      }
    });
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && auth.status === 'ready') {
    refresh();
    flush();
  }
});
window.addEventListener('online', () => flush());

// ---------------- sending changes ----------------
interface Pending { collection: Coll; id: string; data: any | null; ord: number }
const queue = new Map<string, Pending>();
let flushTimer: number | undefined;
let flushing = false;

function saveQueue() {
  try { localStorage.setItem(QUEUE, JSON.stringify([...queue])); } catch { /* ignore */ }
}

const syncedPart = (d: AppData) => JSON.stringify([d.settings, ...SYNCED.map((c) => d[c])]);

function guard(prev: AppData, next: AppData) {
  if (canEditRole(auth.profile?.role)) return true;
  if (syncedPart(prev) === syncedPart(next)) return true; // device-only change (e.g. rule-book PDFs)
  toast('View only. Ask a coach to make changes.');
  return false;
}

function onLocalChange(prev: AppData, next: AppData) {
  let changed = false;
  if (JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) {
    queue.set(k('settings', 'main'), { collection: 'settings', id: 'main', data: next.settings, ord: 0 });
    changed = true;
  }
  for (const c of SYNCED) {
    const a = prev[c] as any[];
    const b = next[c] as any[];
    if (a === b) continue;
    const before = new Map(a.map((x, i) => [x.id, { s: JSON.stringify(x), i }]));
    b.forEach((x, i) => {
      const was = before.get(x.id);
      before.delete(x.id);
      if (was && was.i === i && was.s === JSON.stringify(x)) return;
      queue.set(k(c, x.id), { collection: c, id: x.id, data: x, ord: i });
      ords.set(k(c, x.id), i);
      changed = true;
    });
    for (const id of before.keys()) {
      queue.set(k(c, id), { collection: c, id, data: null, ord: 0 });
      ords.delete(k(c, id));
      changed = true;
    }
  }
  if (!changed) return;
  saveQueue();
  setAuth({ sync: 'saving' });
  window.clearTimeout(flushTimer);
  flushTimer = window.setTimeout(flush, 250);
}

async function flush() {
  if (!sb || flushing || auth.status !== 'ready') return;
  if (!queue.size) return setAuth({ sync: 'saved' });
  flushing = true;
  const batch = [...queue.entries()];
  try {
    const ups = batch.filter(([, p]) => p.data).map(([, p]) => ({ collection: p.collection, id: p.id, data: p.data, ord: p.ord, client: CLIENT, updated_at: new Date().toISOString() }));
    if (ups.length) {
      const { error } = await sb.from('items').upsert(ups);
      if (error) throw error;
    }
    const dels = batch.filter(([, p]) => !p.data);
    for (const c of new Set(dels.map(([, p]) => p.collection))) {
      const ids = dels.filter(([, p]) => p.collection === c).map(([, p]) => p.id);
      const { error } = await sb.from('items').delete().eq('collection', c).in('id', ids);
      if (error) throw error;
    }
    for (const [key, p] of batch) if (queue.get(key) === p) queue.delete(key);
    saveQueue();
    flushing = false;
    if (queue.size) return flush();
    setAuth({ sync: 'saved' });
  } catch (e: any) {
    flushing = false;
    console.warn('Sync failed, will retry', e);
    if (e?.code === '42501') {
      // Row-level security refused it: this account can't write. Drop the edits.
      for (const [key] of batch) queue.delete(key);
      saveQueue();
      toast('That change was not saved: view-only account');
      setAuth({ sync: 'saved' });
      refresh();
      return;
    }
    setAuth({ sync: 'offline' });
    window.clearTimeout(flushTimer);
    flushTimer = window.setTimeout(flush, 4000);
  }
}
