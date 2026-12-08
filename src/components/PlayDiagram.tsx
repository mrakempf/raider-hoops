import { forwardRef, type ReactNode } from 'react';
import { Court } from './Court';
import type { Frame, Line, Token } from '../types';

type P = { x: number; y: number };

export function smoothPath(pts: P[]) {
  if (pts.length < 2) return '';
  if (pts.length === 2) return `M${pts[0].x} ${pts[0].y} L${pts[1].x} ${pts[1].y}`;
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p2.x} ${p2.y}`;
  }
  return d;
}

/** Resample a polyline into evenly spaced points (for zigzags and animation). */
export function resample(pts: P[], step = 0.4): P[] {
  const out: P[] = [pts[0]];
  let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let d = step - carry;
    while (d <= len) {
      out.push({ x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len });
      d += step;
    }
    carry = len - (d - step);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function pathLength(pts: P[]) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return l;
}
export function pointAt(pts: P[], t: number): P {
  const total = pathLength(pts);
  let target = total * t;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (target <= seg) {
      const k = seg ? target / seg : 0;
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k };
    }
    target -= seg;
  }
  return pts[pts.length - 1];
}

function zigzag(pts: P[]) {
  const r = resample(pts, 0.55);
  const n = r.length;
  const tail = Math.max(1, n - 4);
  let d = `M${r[0].x} ${r[0].y}`;
  for (let i = 1; i < n; i++) {
    const a = r[i - 1], b = r[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const amp = i < tail ? (i % 2 ? 0.45 : -0.45) : 0;
    d += ` L${b.x + nx * amp} ${b.y + ny * amp}`;
  }
  return d;
}

const COLORS = { cut: '#f3f0e4', pass: '#ecdc93', dribble: '#f3f0e4', screen: '#f3f0e4' };

export function LineShape({ l, opacity = 1, onPointerDown, highlight }: { l: Line; opacity?: number; onPointerDown?: (e: React.PointerEvent) => void; highlight?: boolean }) {
  if (l.pts.length < 2) return null;
  const end = l.pts[l.pts.length - 1];
  const prev = resample(l.pts, 0.3).slice(-3)[0] || l.pts[l.pts.length - 2];
  const ang = Math.atan2(end.y - prev.y, end.x - prev.x);
  const c = highlight ? '#ec6a5e' : COLORS[l.kind];
  const d = l.kind === 'dribble' ? zigzag(l.pts) : smoothPath(l.pts);
  return (
    <g opacity={opacity} style={{ transition: 'opacity .3s' }}>
      {onPointerDown && <path d={smoothPath(l.pts)} stroke="transparent" strokeWidth={2.2} fill="none" onPointerDown={onPointerDown} style={{ cursor: 'pointer' }} />}
      <path d={d} fill="none" stroke={c} strokeWidth={0.32} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={l.kind === 'pass' ? '0.9 0.7' : undefined} pointerEvents="none" />
      {l.kind === 'screen' ? (
        <line
          x1={end.x + Math.cos(ang + Math.PI / 2) * 1.1}
          y1={end.y + Math.sin(ang + Math.PI / 2) * 1.1}
          x2={end.x - Math.cos(ang + Math.PI / 2) * 1.1}
          y2={end.y - Math.sin(ang + Math.PI / 2) * 1.1}
          stroke={c}
          strokeWidth={0.45}
          strokeLinecap="round"
          pointerEvents="none"
        />
      ) : (
        <path
          d={`M${end.x} ${end.y} L${end.x - Math.cos(ang - 0.45) * 1.2} ${end.y - Math.sin(ang - 0.45) * 1.2} L${end.x - Math.cos(ang + 0.45) * 1.2} ${end.y - Math.sin(ang + 0.45) * 1.2} Z`}
          fill={c}
          pointerEvents="none"
        />
      )}
    </g>
  );
}

export function TokenShape({ t, selected, onPointerDown }: { t: Token; selected?: boolean; onPointerDown?: (e: React.PointerEvent) => void }) {
  const common = { onPointerDown, style: { cursor: onPointerDown ? 'grab' : 'default' } as React.CSSProperties };
  if (t.kind === 'ball')
    return (
      <g transform={`translate(${t.x} ${t.y})`} {...common}>
        <circle r={0.85} fill="#e8823a" stroke="#2b1607" strokeWidth={0.12} />
        <path d="M-0.85 0 H0.85 M0 -0.85 V0.85" stroke="#2b1607" strokeWidth={0.1} />
      </g>
    );
  if (t.kind === 'cone')
    return (
      <g transform={`translate(${t.x} ${t.y})`} {...common}>
        <path d="M0 -1 L0.9 0.8 L-0.9 0.8 Z" fill="#e8823a" stroke="#2b1607" strokeWidth={0.1} />
      </g>
    );
  if (t.kind === 'X')
    return (
      <g transform={`translate(${t.x} ${t.y})`} {...common}>
        <circle r={1.7} fill="transparent" />
        {selected && <circle r={2} fill="none" stroke="#ecdc93" strokeWidth={0.18} strokeDasharray="0.5 0.4" />}
        <text textAnchor="middle" y={0.75} fontSize={2.4} fontFamily="Anton" fill="#ec6a5e">X</text>
        {t.label && <text x={1.2} y={1.6} fontSize={1.2} fontFamily="Anton" fill="#ec6a5e">{t.label}</text>}
      </g>
    );
  return (
    <g transform={`translate(${t.x} ${t.y})`} {...common}>
      <circle r={1.45} fill="#0b0b0c" stroke={selected ? '#fff' : '#c5b358'} strokeWidth={selected ? 0.3 : 0.22} />
      <circle r={1.45} fill="url(#tokGlow)" />
      <text textAnchor="middle" y={0.62} fontSize={1.75} fontFamily="Anton" fill="#ecdc93">{t.label}</text>
    </g>
  );
}

/** Interpolated token positions between two frames. */
export function tweenTokens(a: Frame, b: Frame | undefined, t: number): Token[] {
  if (!b || t <= 0) return a.tokens;
  const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const seen: Record<string, number> = {};
  return a.tokens.map((tok) => {
    const key = tok.kind + '|' + tok.label;
    const k = (seen[key] = (seen[key] ?? -1) + 1);
    const match = b.tokens.filter((x) => x.kind + '|' + x.label === key)[k] || tok;
    if (tok.kind === 'O' || tok.kind === 'X') {
      const path = a.lines.find((l) => l.kind !== 'pass' && Math.hypot(l.pts[0].x - tok.x, l.pts[0].y - tok.y) < 1.8);
      if (path) {
        const end = path.pts[path.pts.length - 1];
        if (Math.hypot(end.x - match.x, end.y - match.y) < 1.8) {
          const p = pointAt(path.pts, e);
          return { ...tok, ...p };
        }
      }
    }
    return { ...tok, x: tok.x + (match.x - tok.x) * e, y: tok.y + (match.y - tok.y) * e };
  });
}

export const PlayDiagram = forwardRef<SVGSVGElement, {
  court: 'half' | 'full';
  frame: Frame;
  next?: Frame;
  t?: number;
  children?: ReactNode;
  onPointerDown?: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (e: React.PointerEvent<SVGSVGElement>) => void;
  tokenDown?: (t: Token, e: React.PointerEvent) => void;
  lineDown?: (l: Line, e: React.PointerEvent) => void;
  selected?: string | null;
  eraser?: boolean;
}>(function PlayDiagram({ court, frame, next, t = 0, children, onPointerDown, onPointerMove, onPointerUp, tokenDown, lineDown, selected, eraser }, ref) {
  const tokens = tweenTokens(frame, next, t);
  const order = (k: Token['kind']) => (k === 'cone' ? 0 : k === 'X' ? 1 : k === 'O' ? 2 : 3);
  return (
    <Court ref={ref} kind={court} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}>
      <defs>
        <radialGradient id="tokGlow" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="rgba(236,220,147,0.25)" />
          <stop offset="1" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
      </defs>
      {frame.lines.map((l) => (
        <LineShape key={l.id} l={l} opacity={t > 0 ? Math.max(0.15, 1 - t * 1.5) : 1} onPointerDown={lineDown ? (e) => lineDown(l, e) : undefined} highlight={eraser} />
      ))}
      {[...tokens].sort((a, b) => order(a.kind) - order(b.kind)).map((tok) => (
        <TokenShape key={tok.id} t={tok} selected={selected === tok.id} onPointerDown={tokenDown ? (e) => tokenDown(tok, e) : undefined} />
      ))}
      {children}
    </Court>
  );
});
