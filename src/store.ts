import { useSyncExternalStore } from 'react';
import type { AppData, TeamKey } from './types';
import { buildDemoData, emptyData } from './seed';

export const LOCAL_KEY = 'raider-hoops:v1';
let key = LOCAL_KEY;

function load(): AppData {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      if (parsed && parsed.version === 1) return parsed;
    }
  } catch {
    /* fall through to demo */
  }
  return buildDemoData();
}

let state: AppData = load();
const listeners = new Set<() => void>();
let saveTimer: number | undefined;

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch (e) {
    console.error('Save failed', e);
  }
}
function persist() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(save, 150);
}
window.addEventListener('beforeunload', save);

/** Local (no-cloud) mode keeps the original behaviour. Cloud mode caches under its own key. */
export function setStorageKey(k: string) {
  window.clearTimeout(saveTimer);
  key = k;
}
export function readLocalData(): AppData | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? (JSON.parse(raw) as AppData) : null;
  } catch {
    return null;
  }
}

/** Cloud hooks: `guard` can veto a change (view-only users), `onChange` sends it to the server. */
type Guard = (prev: AppData, next: AppData) => boolean;
type OnChange = (prev: AppData, next: AppData) => void;
let guard: Guard | null = null;
let onChange: OnChange | null = null;
export function setCloudHooks(g: Guard | null, c: OnChange | null) {
  guard = g;
  onChange = c;
}

function commit(next: AppData) {
  if (guard && !guard(state, next)) return false;
  const prev = state;
  state = next;
  persist();
  onChange?.(prev, next);
  listeners.forEach((l) => l());
  return true;
}

export function getData() {
  return state;
}

/** Mutate a deep copy of the data, then publish it. */
export function update(recipe: (d: AppData) => void) {
  const next = structuredClone(state);
  recipe(next);
  commit(next);
}

export function replaceData(d: AppData) {
  return commit(d);
}

/** Apply data that came from the server: no guard, no echo back to the server. */
export function applyRemote(d: AppData) {
  state = d;
  persist();
  listeners.forEach((l) => l());
}

export function resetToDemo() {
  replaceData(buildDemoData());
}
export function resetToEmpty() {
  replaceData(emptyData(state.settings));
}

// ---------- Varsity / JV ----------
// Pages read a view of the data holding only the selected team's players and games;
// update() recipes still get the full data, so new records must be stamped with stampTeam().
let team: TeamKey = (sessionStorage.getItem('rh-team') as TeamKey) || 'varsity';
export const teamOf = (x: { team?: TeamKey }) => x.team || 'varsity';
export function getTeam() {
  return team;
}
export function setTeam(t: TeamKey) {
  if (t === team) return;
  team = t;
  sessionStorage.setItem('rh-team', t);
  listeners.forEach((l) => l());
}
/** Team field for a new player or game: omitted for varsity. */
export const stampTeam = () => (team === 'jv' ? { team: 'jv' as const } : {});
let cache: { s: AppData; t: TeamKey; v: AppData } | null = null;
function view() {
  if (cache && cache.s === state && cache.t === team) return cache.v;
  const mine = <T extends { team?: TeamKey }>(xs: T[]) => xs.filter((x) => teamOf(x) === team);
  const v = { ...state, players: mine(state.players), games: mine(state.games), practices: mine(state.practices), plays: mine(state.plays), scouts: mine(state.scouts), films: mine(state.films) };
  cache = { s: state, t: team, v };
  return v;
}
/** Every player on both teams (for call-ups and box scores that mix rosters). */
export function useAllPlayers() {
  return useSyncExternalStore(subscribe, () => state.players);
}
let statCache: { s: AppData; t: TeamKey; v: AppData['players'] } | null = null;
function statPlayers() {
  if (statCache && statCache.s === state && statCache.t === team) return statCache.v;
  const v = view();
  const ids = new Set(v.games.flatMap((g) => g.callUps || []));
  const extra = state.players.filter((p) => ids.has(p.id) && teamOf(p) !== team);
  statCache = { s: state, t: team, v: extra.length ? [...v.players, ...extra] : v.players };
  return statCache.v;
}
/** This team's players plus anyone called up for one of its games: use for season stats. */
export function useStatPlayers() {
  return useSyncExternalStore(subscribe, statPlayers);
}
export function useTeam(): TeamKey {
  return useSyncExternalStore(subscribe, () => team);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useData(): AppData;
export function useData<T>(sel: (d: AppData) => T): T;
export function useData<T>(sel?: (d: AppData) => T) {
  return useSyncExternalStore(subscribe, () => (sel ? sel(view()) : view()));
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
