import { forwardRef, useId, type ReactNode, type PointerEvent } from 'react';

export const VB = {
  half: { x: -3, y: -5, w: 56, h: 54 },
  full: { x: -3, y: -5, w: 56, h: 104 },
};

/** Convert a pointer event to court feet coordinates. */
export function toCourt(svg: SVGSVGElement, e: { clientX: number; clientY: number }) {
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const m = svg.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const p = pt.matrixTransform(m.inverse());
  return { x: p.x, y: p.y };
}

interface Props {
  kind?: 'half' | 'full';
  children?: ReactNode;
  className?: string;
  logo?: boolean;
  wood?: boolean;
  onPointerDown?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (e: PointerEvent<SVGSVGElement>) => void;
  onClick?: (e: React.MouseEvent<SVGSVGElement>) => void;
  style?: React.CSSProperties;
}

function EndMarkings({ uid }: { uid: string }) {
  const hashes = [7, 8, 11, 14];
  return (
    <g>
      <rect x={19} y={0} width={12} height={19} fill="rgba(197,179,88,0.07)" />
      <rect x={19} y={0} width={12} height={19} />
      {hashes.map((h) => (
        <g key={h}>
          <line x1={19} y1={h} x2={18.3} y2={h} />
          <line x1={31} y1={h} x2={31.7} y2={h} />
        </g>
      ))}
      {/* free-throw circle: solid away from basket, dashed inside the lane */}
      <path d="M19 19 A6 6 0 0 0 31 19" />
      <path d="M19 19 A6 6 0 0 1 31 19" strokeDasharray="1 0.9" opacity={0.6} />
      {/* three-point line */}
      <path d="M5.25 0 L5.25 5.25 A19.75 19.75 0 0 0 44.75 5.25 L44.75 0" />
      {/* restricted area, backboard, rim */}
      <path d="M21 4 L21 5.25 A4 4 0 0 0 29 5.25 L29 4" opacity={0.5} />
      <line x1={22} y1={4} x2={28} y2={4} strokeWidth={0.4} stroke="#f3f0e4" />
      <circle cx={25} cy={5.25} r={0.75} stroke="#e8823a" strokeWidth={0.22} />
      <line x1={25} y1={4} x2={25} y2={4.5} stroke="#f3f0e4" strokeWidth={0.2} />
    </g>
  );
}

export const Court = forwardRef<SVGSVGElement, Props>(function Court(
  { kind = 'half', children, className = '', logo = true, wood = true, onPointerDown, onPointerMove, onPointerUp, onClick, style },
  ref,
) {
  const u = useId().replace(/:/g, '');
  const vb = VB[kind];
  const len = kind === 'half' ? 47 : 94;
  return (
    <svg
      ref={ref}
      className={`court-svg ${className}`}
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onClick={onClick}
      style={style}
    >
      <defs>
        <linearGradient id={`wood${u}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2b2116" />
          <stop offset="0.5" stopColor="#1f180f" />
          <stop offset="1" stopColor="#15100a" />
        </linearGradient>
        <pattern id={`planks${u}`} width="2.4" height="40" patternUnits="userSpaceOnUse">
          <rect width="2.4" height="40" fill="transparent" />
          <line x1="2.4" y1="0" x2="2.4" y2="40" stroke="rgba(0,0,0,0.35)" strokeWidth="0.06" />
          <line x1="0" y1="13" x2="2.4" y2="13" stroke="rgba(0,0,0,0.25)" strokeWidth="0.05" />
          <rect x="0.3" width="1.2" height="40" fill="rgba(255,220,160,0.018)" />
        </pattern>
        <radialGradient id={`spot${u}`} cx="0.5" cy="0.25" r="0.8">
          <stop offset="0" stopColor="rgba(255,230,170,0.16)" />
          <stop offset="1" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
        <clipPath id={`cc${u}`}>
          <circle cx={25} cy={47} r={5.8} />
        </clipPath>
        <clipPath id={`half${u}`}>
          <rect x={-3} y={-5} width={56} height={kind === 'half' ? 52 : 104} />
        </clipPath>
      </defs>
      {wood ? (
        <>
          <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill={`url(#wood${u})`} />
          <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill={`url(#planks${u})`} />
          <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill={`url(#spot${u})`} />
        </>
      ) : (
        <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="#0c0c0e" />
      )}
      <g fill="none" stroke="#c5b358" strokeWidth={0.2} opacity={0.9} clipPath={`url(#half${u})`}>
        <rect x={0} y={0} width={50} height={len} strokeWidth={0.3} />
        <EndMarkings uid={u} />
        {kind === 'full' && (
          <g transform="translate(0 94) scale(1 -1)">
            <EndMarkings uid={u} />
          </g>
        )}
        <line x1={0} y1={47} x2={50} y2={47} />
        <circle cx={25} cy={47} r={6} />
        <circle cx={25} cy={47} r={2} opacity={0.5} />
      </g>
      {logo && (
        <g clipPath={`url(#half${u})`}>
          <image href={import.meta.env.BASE_URL + 'raider-logo.png'} x={20.5} y={42.5} width={9} height={9} opacity={0.9} clipPath={`url(#cc${u})`} />
        </g>
      )}
      {children}
    </svg>
  );
});
