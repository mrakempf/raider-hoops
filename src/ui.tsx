import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, Check } from 'lucide-react';

/** Render full-screen layers at the document root so the sidebar never covers them. */
export function Portal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}
import type { DrillCategory } from './types';

// ---------- Router (hash) ----------
const routeSubs = new Set<() => void>();
window.addEventListener('hashchange', () => routeSubs.forEach((f) => f()));
export function useRoute(): string[] {
  const h = useSyncExternalStore(
    (f) => {
      routeSubs.add(f);
      return () => routeSubs.delete(f);
    },
    () => window.location.hash,
  );
  return h.replace(/^#\/?/, '').split('/').filter(Boolean);
}
export const go = (path: string) => {
  window.location.hash = '/' + path.replace(/^\//, '');
};

// ---------- Toasts ----------
type ToastT = { id: number; msg: string };
let toasts: ToastT[] = [];
const toastSubs = new Set<() => void>();
export function toast(msg: string) {
  const t = { id: Date.now() + Math.random(), msg };
  toasts = [...toasts, t];
  toastSubs.forEach((f) => f());
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    toastSubs.forEach((f) => f());
  }, 2400);
}
export function Toasts() {
  const list = useSyncExternalStore(
    (f) => {
      toastSubs.add(f);
      return () => toastSubs.delete(f);
    },
    () => toasts,
  );
  return (
    <div className="toast-wrap">
      {list.map((t) => (
        <div key={t.id} className="toast">
          <Check /> {t.msg}
        </div>
      ))}
    </div>
  );
}

// ---------- Building blocks ----------
export function PageHead({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="page-title">{title}</h1>
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

export function Card({ title, icon, action, children, className = '', pad = false }: { title?: ReactNode; icon?: ReactNode; action?: ReactNode; children?: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`card ${pad ? 'pad' : ''} ${className}`}>
      {(title || action) && (
        <div className="card-hd">
          <h3>
            {icon}
            {title}
          </h3>
          {action}
        </div>
      )}
      {title || action ? <div className="card-bd">{children}</div> : children}
    </section>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <Portal>
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <div className="modal-hd">
          <h2>{title}</h2>
          <button className="btn icon ghost" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="modal-bd">{children}</div>
        {footer && <div className="modal-ft">{footer}</div>}
      </div>
    </div>
    </Portal>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.v} className={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <div style={{ fontWeight: 700, color: 'var(--text)', fontSize: 16 }}>{title}</div>
      {children}
    </div>
  );
}

/** Animated number that counts up when it first appears or changes. */
export function CountUp({ value, decimals = 0, duration = 900, suffix = '' }: { value: number; decimals?: number; duration?: number; suffix?: string }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - p, 4);
      setShown(a + (value - a) * e);
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <span className="num">
      {shown.toFixed(decimals)}
      {suffix}
    </span>
  );
}

export const catClass = (c: DrillCategory | string) => `cat-${c.replace(/[^a-z]/gi, '-')}`;

export function Logo({ size = 48, className = '' }: { size?: number; className?: string }) {
  return <img src={import.meta.env.BASE_URL + 'raider-logo.png'} alt="Raiders" width={size} height={size} className={`logo ${className}`} draggable={false} />;
}

export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function daysUntil(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const a = new Date(y, m - 1, d).getTime();
  const t = new Date();
  const b = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
  return Math.round((a - b) / 86400000);
}
/** "7:30 PM" on a date -> Date */
export function gameDateTime(iso: string, time: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const mt = time.match(/(\d+):(\d+)\s*(AM|PM)?/i);
  let h = mt ? Number(mt[1]) : 19;
  const mi = mt ? Number(mt[2]) : 0;
  if (mt?.[3]?.toUpperCase() === 'PM' && h < 12) h += 12;
  if (mt?.[3]?.toUpperCase() === 'AM' && h === 12) h = 0;
  return new Date(y, m - 1, d, h, mi);
}
export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(i);
  }, [ms]);
  return now;
}

export function Bar({ v, max }: { v: number; max: number }) {
  return (
    <div className="bar">
      <i style={{ width: `${max ? Math.min(100, (v / max) * 100) : 0}%` }} />
    </div>
  );
}

export function confirmAction(msg: string) {
  return window.confirm(msg);
}
