import type { GameEvent } from '../types';
import type { ScorePoint } from '../stats';
import { Court } from './Court';

/** Score flow: margin over time with filled lead / deficit areas. */
export function ScoreFlow({ timeline, total, periods, height = 150 }: { timeline: ScorePoint[]; total: number; periods: number; height?: number }) {
  const W = 600;
  const H = height;
  const maxAbs = Math.max(6, ...timeline.map((p) => Math.abs(p.us - p.them)));
  const X = (t: number) => (t / Math.max(total, 1)) * W;
  const Y = (m: number) => H / 2 - (m / maxAbs) * (H / 2 - 8);
  let d = `M0 ${Y(0)}`;
  timeline.forEach((p, i) => {
    if (i === 0) return;
    const prev = timeline[i - 1];
    d += ` L${X(p.t)} ${Y(prev.us - prev.them)} L${X(p.t)} ${Y(p.us - p.them)}`;
  });
  const last = timeline[timeline.length - 1];
  d += ` L${W} ${Y(last.us - last.them)}`;
  const area = `${d} L${W} ${Y(0)} L0 ${Y(0)} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} preserveAspectRatio="none">
      <defs>
        <clipPath id="sf-top"><rect x="0" y="0" width={W} height={Y(0)} /></clipPath>
        <clipPath id="sf-bot"><rect x="0" y={Y(0)} width={W} height={H - Y(0)} /></clipPath>
        <linearGradient id="sf-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c5b358" stopOpacity="0.55" />
          <stop offset="1" stopColor="#c5b358" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id="sf-r" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ec6a5e" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ec6a5e" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      {Array.from({ length: periods - 1 }, (_, i) => (
        <line key={i} x1={((i + 1) / periods) * W} x2={((i + 1) / periods) * W} y1={0} y2={H} className="gridline" strokeDasharray="3 4" />
      ))}
      <line x1={0} x2={W} y1={Y(0)} y2={Y(0)} stroke="rgba(255,255,255,0.15)" />
      <path d={area} fill="url(#sf-g)" clipPath="url(#sf-top)" />
      <path d={area} fill="url(#sf-r)" clipPath="url(#sf-bot)" />
      <path d={d} fill="none" stroke="#ecdc93" strokeWidth={1.6} className="draw-in" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Simple multi-series line chart for per-game trends. */
export function TrendChart({ series, labels, height = 220, yMin, yMax, fmt = (v: number) => String(Math.round(v)) }: {
  series: { name: string; values: number[]; color: string; dashed?: boolean }[];
  labels: string[];
  height?: number;
  yMin?: number;
  yMax?: number;
  fmt?: (v: number) => string;
}) {
  const W = 720;
  const H = height;
  const pad = { l: 36, r: 14, t: 14, b: 26 };
  const all = series.flatMap((s) => s.values);
  const lo = yMin ?? Math.floor(Math.min(...all, 0) / 10) * 10;
  const hi = yMax ?? Math.ceil(Math.max(...all, 10) / 10) * 10;
  const n = Math.max(labels.length, 1);
  const X = (i: number) => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : (i / (n - 1)) * (W - pad.l - pad.r));
  const Y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);
  const ticks = 4;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <defs>
        <linearGradient id="goldArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c5b358" stopOpacity="0.35" />
          <stop offset="1" stopColor="#c5b358" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g className="axis">
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const v = lo + ((hi - lo) * i) / ticks;
          return (
            <g key={i}>
              <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} />
              <text x={pad.l - 8} y={Y(v) + 3.5} textAnchor="end">{fmt(v)}</text>
            </g>
          );
        })}
        {labels.map((l, i) => (
          <text key={i} x={X(i)} y={H - 6} textAnchor="middle">{l}</text>
        ))}
      </g>
      {series.map((s, si) => {
        const pts = s.values.map((v, i) => [X(i), Y(v)] as const);
        const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
        return (
          <g key={s.name}>
            {si === 0 && pts.length > 1 && <path d={`${d} L${pts[pts.length - 1][0]} ${Y(lo)} L${pts[0][0]} ${Y(lo)} Z`} fill="url(#goldArea)" />}
            <path d={d} fill="none" stroke={s.color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '5 5' : undefined} className={s.dashed ? '' : 'draw-in'} />
            {pts.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={3.6} fill="#0d0d0f" stroke={s.color} strokeWidth={2}>
                <title>{`${s.name}: ${fmt(s.values[i])} (${labels[i]})`}</title>
              </circle>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

/** 14 shot zones. Names with "3" are threes; insights treat everything else except "At the rim" as mid-range or paint. */
export function zoneOf(x: number, y: number, value?: number) {
  const d = Math.hypot(x - 25, y - 5.25);
  if (value === 3 || (value !== 2 && d > 19.75)) {
    if (y < 10) return x < 25 ? 'Left corner 3' : 'Right corner 3';
    if (Math.abs(x - 25) < 8) return 'Top 3';
    return x < 25 ? 'Left wing 3' : 'Right wing 3';
  }
  if (d < 4) return 'At the rim';
  if (x >= 19 && x <= 31 && y <= 19) return y <= 12 ? (x < 25 ? 'Left block' : 'Right block') : 'Free-throw line';
  if (y <= 10) return x < 25 ? 'Left baseline' : 'Right baseline';
  if (Math.abs(x - 25) < 6) return 'Top of key';
  return x < 25 ? 'Left elbow' : 'Right elbow';
}
export const ZONES = ['At the rim', 'Left block', 'Right block', 'Free-throw line', 'Left baseline', 'Right baseline', 'Left elbow', 'Right elbow', 'Top of key', 'Left corner 3', 'Right corner 3', 'Left wing 3', 'Right wing 3', 'Top 3'];

/** Shot chart on a half court: gold dots for makes, grey crosses for misses. */
export function ShotChart({ shots: all, zones = false }: { shots: GameEvent[]; zones?: boolean }) {
  const shots = all.filter((s) => s.x != null && s.y != null);
  const zstats: Record<string, { m: number; a: number }> = {};
  shots.forEach((s) => {
    const z = zoneOf(s.x ?? 25, s.y ?? 5, s.value);
    zstats[z] = zstats[z] || { m: 0, a: 0 };
    zstats[z].a++;
    if (s.made) zstats[z].m++;
  });
  return (
    <div className="court-frame">
      <Court kind="half">
        {zones &&
          ZONE_LABEL_POS.map(([z, x, y]) => {
            const st = zstats[z];
            if (!st) return null;
            const pct = st.m / st.a;
            return (
              <g key={z} transform={`translate(${x} ${y}) scale(0.72)`}>
                <title>{`${z}: ${st.m}/${st.a}`}</title>
                <rect x={-4.2} y={-2.2} width={8.4} height={4.4} rx={1.2} fill="rgba(0,0,0,0.72)" stroke={pct >= 0.45 ? '#c5b358' : 'rgba(255,255,255,0.15)'} strokeWidth={0.12} />
                <text y={0.2} textAnchor="middle" fontSize={1.9} fontFamily="Anton" fill={pct >= 0.45 ? '#ecdc93' : '#f3f0e4'}>{Math.round(pct * 100)}%</text>
                <text y={1.6} textAnchor="middle" fontSize={0.95} fill="#aaa594">{st.m}/{st.a}</text>
              </g>
            );
          })}
        {!zones &&
          shots.map((s, i) =>
            s.made ? (
              <circle key={s.id} cx={s.x} cy={s.y} r={0.75} fill="#ecdc93" stroke="#5b4f1c" strokeWidth={0.12} style={{ animation: `fade .4s ${Math.min(i * 12, 900)}ms both` }} />
            ) : (
              <g key={s.id} transform={`translate(${s.x} ${s.y})`} stroke="rgba(243,240,228,0.45)" strokeWidth={0.22} style={{ animation: `fade .4s ${Math.min(i * 12, 900)}ms both` }}>
                <line x1={-0.55} y1={-0.55} x2={0.55} y2={0.55} />
                <line x1={-0.55} y1={0.55} x2={0.55} y2={-0.55} />
              </g>
            ),
          )}
      </Court>
    </div>
  );
}
const ZONE_LABEL_POS: [string, number, number][] = [
  ['At the rim', 25, 6.2],
  ['Left block', 21.2, 10.4],
  ['Right block', 28.8, 10.4],
  ['Free-throw line', 25, 15.8],
  ['Left baseline', 12.5, 4.5],
  ['Right baseline', 37.5, 4.5],
  ['Left elbow', 12.5, 14.5],
  ['Right elbow', 37.5, 14.5],
  ['Top of key', 25, 21.8],
  ['Left corner 3', 2.8, 4],
  ['Right corner 3', 47.2, 4],
  ['Left wing 3', 6.5, 21],
  ['Right wing 3', 43.5, 21],
  ['Top 3', 25, 29],
];

/** Progress ring. */
export function Ring({ pct, size = 320, stroke = 10, children }: { pct: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id="ringG" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f4e7a8" />
            <stop offset="1" stopColor="#8e7d33" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#ringG)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, pct)))} style={{ transition: 'stroke-dashoffset 1s linear', filter: 'drop-shadow(0 0 10px rgba(197,179,88,.5))' }} />
      </svg>
      <div style={{ position: 'relative', textAlign: 'center' }}>{children}</div>
    </div>
  );
}
