import { useSyncExternalStore } from 'react';
import type { AppData } from './types';
import { buildDemoData, emptyData } from './seed';

const KEY = 'raider-hoops:v1';

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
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
if (!localStorage.getItem(KEY)) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}
const listeners = new Set<() => void>();
let saveTimer: number | undefined;

function persist() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Save failed', e);
    }
  }, 150);
}
window.addEventListener('beforeunload', () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
});

export function getData() {
  return state;
}

/** Mutate a deep copy of the data, then publish it. */
export function update(recipe: (d: AppData) => void) {
  const next = structuredClone(state);
  recipe(next);
  state = next;
  persist();
  listeners.forEach((l) => l());
}

export function replaceData(d: AppData) {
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

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useData(): AppData;
export function useData<T>(sel: (d: AppData) => T): T;
export function useData<T>(sel?: (d: AppData) => T) {
  return useSyncExternalStore(subscribe, () => (sel ? sel(state) : state));
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
