import { useEffect, useRef, type ReactNode } from 'react';
import { useEquipment, useMeasurement, usePlant } from '@/store/plantStore';
import { stateVisual } from '@/utils/stateVisual';
import { fmtMeasurement } from '@/utils/format';
import { useFlowDash, useSpin } from '@/hooks/useAnimation';
import { reducedMotion, subscribeFrame } from './ticker';
import { CV101 } from '@sim/plant/config';

/**
 * SVG equipment symbols. They animate only from normalized state published by the engine
 * (EquipmentStatus.anim) and never compute physics themselves (requirements 5.4).
 */

const INK = '#e6edf3';
const MUTED = '#9fb0c0';
const SELECT = '#22d3ee';

/** Selectable, keyboard-accessible wrapper with a focus/selection outline and label. */
export function Node({
  id,
  x,
  y,
  w,
  h,
  label,
  sublabel,
  labelPos = 'below',
  children,
  dimmed,
  highlighted,
}: {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  sublabel?: ReactNode;
  labelPos?: 'below' | 'right' | 'above' | 'none';
  children: ReactNode;
  dimmed?: boolean;
  highlighted?: boolean;
}) {
  const selected = usePlant((s) => s.selected === id);
  const select = usePlant((s) => s.select);
  const lx = labelPos === 'right' ? w + 8 : w / 2;
  const ly = labelPos === 'below' ? h + 14 : labelPos === 'above' ? -16 : h / 2 - 2;
  const anchor = labelPos === 'right' ? 'start' : 'middle';
  return (
    <g
      transform={`translate(${x} ${y})`}
      role="button"
      tabIndex={0}
      aria-label={`${id}${label ? ' ' + label : ''}`}
      aria-pressed={selected}
      onClick={(e) => {
        e.stopPropagation();
        select(id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          select(id);
        }
      }}
      style={{ cursor: 'pointer', opacity: dimmed ? 0.3 : 1, outline: 'none' }}
    >
      {(selected || highlighted) && (
        <rect x={-6} y={-6} width={w + 12} height={h + 12} rx={8} fill="none" stroke={selected ? SELECT : '#a78bfa'} strokeWidth={2} strokeDasharray={selected ? undefined : '4 3'} />
      )}
      {children}
      {labelPos !== 'none' && (
        <text x={lx} y={ly} textAnchor={anchor} fontSize={11} fill={INK} fontFamily="Inter" fontWeight={600} data-label>
          {id}
          {sublabel !== undefined && (
            <tspan x={lx} dy={13} fontSize={10.5} fill={MUTED} fontWeight={400}>
              {sublabel}
            </tspan>
          )}
        </text>
      )}
    </g>
  );
}

function Hatch({ id }: { id: string }) {
  return (
    <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="6" stroke="#ef4444" strokeWidth="2" />
    </pattern>
  );
}

export function MimicDefs() {
  return (
    <defs>
      <Hatch id="hatch-fault" />
      <marker id="flow-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M0 0L10 5L0 10z" fill="#60a5fa" />
      </marker>
    </defs>
  );
}

export function MotorSymbol({ id, x, y, sub, dimmed, highlighted }: { id: string; x: number; y: number; sub?: ReactNode; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment(id);
  const v = stateVisual(eq?.state);
  const fan = useRef<SVGGElement>(null);
  useSpin(fan, eq?.anim?.speed ?? 0, 2.5);
  const fault = v.kind === 'fault';
  return (
    <Node id={id} x={x} y={y} w={56} h={48} sublabel={sub ?? `${v.glyph} ${v.label}`} dimmed={dimmed} highlighted={highlighted}>
      <rect width={56} height={48} rx={8} fill="#16202b" stroke={v.color} strokeWidth={2} strokeDasharray={v.kind === 'unknown' ? '4 3' : undefined} />
      {fault && <rect width={56} height={48} rx={8} fill="url(#hatch-fault)" opacity={0.35} />}
      <text x={8} y={14} fontSize={10} fill={MUTED} fontFamily="Inter">
        M
      </text>
      <g transform="translate(28 26)">
        <circle r={15} fill="none" stroke="#2b3a4b" />
        <g ref={fan}>
          <path d="M0 -13 L4 0 L0 13 L-4 0 Z M-13 0 L0 -4 L13 0 L0 4 Z" fill={v.color} />
        </g>
      </g>
    </Node>
  );
}

export function PumpSymbol({ id, x, y, dimmed, highlighted }: { id: string; x: number; y: number; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment(id);
  const v = stateVisual(eq?.state);
  const imp = useRef<SVGGElement>(null);
  useSpin(imp, eq?.anim?.speed ?? 0, 3);
  return (
    <Node id={id} x={x} y={y} w={52} h={52} sublabel={`${v.glyph} ${v.label}`} dimmed={dimmed} highlighted={highlighted}>
      <circle cx={26} cy={26} r={24} fill="#16202b" stroke={v.color} strokeWidth={2} />
      {v.kind === 'fault' && <circle cx={26} cy={26} r={24} fill="url(#hatch-fault)" opacity={0.35} />}
      <path d="M26 2 H50 V14" fill="none" stroke={v.color} strokeWidth={2} />
      <g transform="translate(26 26)">
        <g ref={imp}>
          <path d="M0 -14 V14 M-14 0 H14 M-10 -10 L10 10 M-10 10 L10 -10" stroke={v.color} strokeWidth={2} />
        </g>
      </g>
    </Node>
  );
}

export function ValveSymbol({ id, x, y, positionTag, dimmed, highlighted }: { id: string; x: number; y: number; positionTag?: string; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment(id);
  const pos = eq?.anim?.position ?? 0;
  const m = useMeasurement(positionTag ?? '');
  const color = pos > 0.01 ? '#22c55e' : '#8b97a6';
  return (
    <Node id={id} x={x} y={y} w={32} h={22} labelPos="below" sublabel={positionTag ? `${fmtMeasurement(m)} %${eq?.mode ? ' ' + eq.mode : ''}` : eq?.state} dimmed={dimmed} highlighted={highlighted}>
      <polygon points="0,0 32,22 32,0 0,22" fill="#16202b" stroke={color} strokeWidth={2} />
      <rect x={10} y={-8} width={12} height={5} fill={color} opacity={0.4 + 0.6 * pos} />
      <line x1={16} y1={-3} x2={16} y2={11} stroke={color} strokeWidth={2} />
    </Node>
  );
}

export function TankSymbol({ id, x, y, w = 80, h = 120, levelTag, dimmed, highlighted }: { id: string; x: number; y: number; w?: number; h?: number; levelTag: string; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment(id);
  const level = Math.max(0, Math.min(1, eq?.anim?.level ?? 0));
  const m = useMeasurement(levelTag);
  const v = stateVisual(eq?.state);
  const fillH = (h - 4) * level;
  return (
    <Node id={id} x={x} y={y} w={w} h={h} sublabel={`${fmtMeasurement(m)} %${m && m.quality !== 'GOOD' ? ' ' + m.quality : ''}`} dimmed={dimmed} highlighted={highlighted}>
      <rect width={w} height={h} rx={6} fill="#0f151c" stroke={v.kind === 'warning' ? '#f59e0b' : '#5b6b7c'} strokeWidth={2} />
      <rect x={2} y={h - 2 - fillH} width={w - 4} height={fillH} fill="#1d4ed8" opacity={0.75} style={{ transition: 'y 0.25s linear, height 0.25s linear' }} />
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1={w - 10} x2={w} y1={h - h * f} y2={h - h * f} stroke="#5b6b7c" />
      ))}
    </Node>
  );
}

/** Pipe with directional moving dashes when flow exists. */
export function PipeFlow({ d, flowNorm, dimmed }: { d: string; flowNorm: number; dimmed?: boolean }) {
  const ref = useRef<SVGPathElement>(null);
  useFlowDash(ref, flowNorm, 60);
  return (
    <g opacity={dimmed ? 0.3 : 1}>
      <path d={d} fill="none" stroke="#3a4a5c" strokeWidth={8} strokeLinejoin="round" />
      <path ref={ref} d={d} fill="none" stroke={flowNorm > 0.01 ? '#60a5fa' : 'transparent'} strokeWidth={3} strokeDasharray="8 10" strokeLinejoin="round" />
    </g>
  );
}

/** Electrical link: thick solid yellow when energized, thin dashed grey when not. */
export function PowerLine({ d, energized, dimmed, width = 3 }: { d: string; energized: boolean; dimmed?: boolean; width?: number }) {
  return <path d={d} fill="none" opacity={dimmed ? 0.3 : 1} stroke={energized ? '#facc15' : '#5b6b7c'} strokeWidth={energized ? width : Math.max(1.5, width - 1.5)} strokeDasharray={energized ? undefined : '6 5'} />;
}

export function BreakerSymbol({ id, x, y, dimmed, highlighted }: { id: string; x: number; y: number; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment(id);
  const st = eq?.state ?? 'OPEN';
  const color = st === 'CLOSED' ? '#ef4444' : st === 'TRIPPED' ? '#f59e0b' : '#22c55e';
  // IEC convention used in many control rooms: red = closed (live), green = open.
  return (
    <Node id={id} x={x} y={y} w={26} h={26} labelPos="right" sublabel={st} dimmed={dimmed} highlighted={highlighted}>
      <rect width={26} height={26} fill={st === 'CLOSED' ? color : '#16202b'} stroke={color} strokeWidth={2} />
      {st === 'TRIPPED' && <path d="M5 5 L21 21 M21 5 L5 21" stroke={color} strokeWidth={2} />}
      {st === 'OPEN' && <path d="M13 3 V23" stroke={color} strokeWidth={2} strokeDasharray="3 3" />}
    </Node>
  );
}

export function TransformerSymbol({ id, x, y, dimmed, highlighted }: { id: string; x: number; y: number; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment(id);
  const m = useMeasurement('TX01_LOAD');
  const color = eq?.energized ? '#facc15' : '#5b6b7c';
  const loadColor = Number(m?.value) > 100 ? '#ef4444' : Number(m?.value) > 90 ? '#f59e0b' : '#9fb0c0';
  return (
    <Node id={id} x={x} y={y} w={36} h={52} labelPos="right" sublabel={<tspan fill={loadColor}>{fmtMeasurement(m)} % load</tspan>} dimmed={dimmed} highlighted={highlighted}>
      <circle cx={18} cy={16} r={14} fill="none" stroke={color} strokeWidth={2} />
      <circle cx={18} cy={36} r={14} fill="none" stroke={color} strokeWidth={2} />
    </Node>
  );
}

export function GridSymbol({ id, x, y, dimmed, highlighted }: { id: string; x: number; y: number; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment(id);
  const color = eq?.energized ? '#facc15' : '#ef4444';
  return (
    <Node id={id} x={x} y={y} w={40} h={40} labelPos="right" sublabel={eq?.state === 'FAILED' ? 'FAILED' : '11 kV'} dimmed={dimmed} highlighted={highlighted}>
      <circle cx={20} cy={20} r={18} fill="#16202b" stroke={color} strokeWidth={2} />
      <path d="M8 20 q6 -10 12 0 t12 0" fill="none" stroke={color} strokeWidth={2} />
    </Node>
  );
}

export function BoxSymbol({ id, x, y, w, h, title, dimmed, highlighted, sub }: { id: string; x: number; y: number; w: number; h: number; title: string; dimmed?: boolean; highlighted?: boolean; sub?: ReactNode }) {
  const eq = useEquipment(id);
  const v = stateVisual(eq?.state);
  return (
    <Node id={id} x={x} y={y} w={w} h={h} labelPos="none" dimmed={dimmed} highlighted={highlighted}>
      <rect width={w} height={h} rx={6} fill="#16202b" stroke={v.color} strokeWidth={2} strokeDasharray={v.kind === 'unknown' ? '4 3' : undefined} />
      {v.kind === 'fault' && <rect width={w} height={h} rx={6} fill="url(#hatch-fault)" opacity={0.3} />}
      <text x={w / 2} y={h / 2 - 3} textAnchor="middle" fontSize={11} fontWeight={600} fill={INK} fontFamily="Inter">
        {id} {title}
      </text>
      <text x={w / 2} y={h / 2 + 11} textAnchor="middle" fontSize={10.5} fill={v.color} fontFamily="Inter">
        {sub ?? `${v.glyph} ${v.label}`}
      </text>
    </Node>
  );
}

export function SensorTag({ id, x, y, tag, dimmed }: { id: string; x: number; y: number; tag: string; dimmed?: boolean }) {
  const m = useMeasurement(tag);
  const bad = m && m.quality !== 'GOOD';
  return (
    <Node id={id} x={x} y={y} w={30} h={30} labelPos="right" sublabel={`${fmtMeasurement(m)}${m?.unit ? ' ' + m.unit : ''}`} dimmed={dimmed}>
      <circle cx={15} cy={15} r={14} fill="#16202b" stroke={bad ? '#d946ef' : '#7cc4ff'} strokeWidth={1.5} strokeDasharray={bad ? '3 2' : undefined} />
      <text x={15} y={19} textAnchor="middle" fontSize={9} fill={INK} fontFamily="Inter">
        {id.split('-')[0]}
      </text>
    </Node>
  );
}

/** Conveyor belt with products. Products are interpolated between 5 Hz snapshots in the shared rAF loop. */
export function ConveyorSymbol({ x, y, width, dimmed, highlighted }: { x: number; y: number; width: number; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment('CV-101');
  const v = stateVisual(eq?.state);
  const products = usePlant((s) => s.snapshot?.products);
  const speedMs = Number(usePlant((s) => s.snapshot?.values.CV101_SPEED?.value ?? 0));
  const simSpeed = usePlant((s) => (s.snapshot?.paused ? 0 : (s.snapshot?.speed ?? 1)));
  const pe101 = useEquipment('PE-101');
  const pe102 = useEquipment('PE-102');
  const group = useRef<SVGGElement>(null);
  const belt = useRef<SVGLineElement>(null);
  const live = useRef({ wall: performance.now(), v: 0, k: 1 });
  live.current = { wall: performance.now(), v: speedMs, k: simSpeed };
  const scale = (width - 20) / CV101.length;

  useEffect(() => {
    let dash = 0;
    return subscribeFrame((dt, now) => {
      const g = group.current;
      if (!g) return;
      const { wall, v: vel, k } = live.current;
      const extra = reducedMotion() ? 0 : (vel * k * Math.min(0.4, (now - wall) / 1000));
      for (const el of Array.from(g.children) as SVGRectElement[]) {
        const x0 = Number(el.dataset.x);
        el.setAttribute('x', String(10 + Math.min(CV101.length, x0 + extra) * scale - 9));
      }
      if (belt.current && !reducedMotion()) {
        dash = (dash - vel * k * scale * dt) % 1000;
        belt.current.setAttribute('stroke-dashoffset', dash.toFixed(1));
      }
    });
  }, [scale]);

  return (
    <g transform={`translate(${x} ${y})`} opacity={dimmed ? 0.3 : 1}>
      <Node id="CV-101" x={0} y={0} w={width} h={30} labelPos="none" highlighted={highlighted}>
        <rect width={width} height={30} rx={15} fill="#16202b" stroke={v.color} strokeWidth={2} strokeDasharray={v.kind === 'unknown' ? '4 3' : undefined} />
        {v.kind === 'fault' && <rect width={width} height={30} rx={15} fill="url(#hatch-fault)" opacity={0.3} />}
        <line ref={belt} x1={14} y1={15} x2={width - 14} y2={15} stroke="#3a4a5c" strokeWidth={2} strokeDasharray="10 8" />
        <circle cx={15} cy={15} r={9} fill="none" stroke="#5b6b7c" />
        <circle cx={width - 15} cy={15} r={9} fill="none" stroke="#5b6b7c" />
      </Node>
      <g ref={group} aria-hidden="true">
        {(products ?? []).map((p) => (
          <rect key={p.id} data-x={p.x} x={10 + p.x * scale - 9} y={-16} width={18} height={14} rx={2} fill={p.reject ? '#fb923c' : '#f5c542'} stroke={p.reject ? '#ef4444' : 'none'} />
        ))}
      </g>
      <PhotoEye id="PE-101" x={10 + CV101.inspectAt * scale} on={pe101?.state === 'ON'} />
      <PhotoEye id="PE-102" x={10 + CV101.countAt * scale} on={pe102?.state === 'ON'} fault={(pe102?.activeFaults.length ?? 0) > 0} />
      <Diverter x={10 + CV101.divertAt * scale} />
      <text x={4} y={50} fontSize={11} fill={INK} fontWeight={600} fontFamily="Inter">
        CV-101 <tspan fill={v.color} fontWeight={400}>{v.glyph} {v.label}</tspan> <tspan fill={MUTED} fontWeight={400}>{speedMs.toFixed(2)} m/s</tspan>
      </text>
    </g>
  );
}

function PhotoEye({ id, x, on, fault }: { id: string; x: number; on: boolean; fault?: boolean }) {
  const color = fault ? '#d946ef' : on ? '#22c55e' : '#5b6b7c';
  return (
    <Node id={id} x={x - 7} y={-46} w={14} h={14} labelPos="none">
      <circle cx={7} cy={7} r={6} fill={on ? color : '#16202b'} stroke={color} strokeWidth={1.5} />
      <line x1={7} y1={13} x2={7} y2={44} stroke={color} strokeDasharray="2 3" />
      <text x={7} y={-4} textAnchor="middle" fontSize={9.5} fill={MUTED} fontFamily="Inter">
        {id} {on ? 'ON' : 'OFF'}
      </text>
    </Node>
  );
}

function Diverter({ x }: { x: number }) {
  const eq = useEquipment('DV-101');
  const v = stateVisual(eq?.state);
  return (
    <Node id="DV-101" x={x - 8} y={30} w={16} h={14} labelPos="none">
      <path d="M0 0 L16 0 L8 14 Z" fill="#16202b" stroke={v.color} strokeWidth={1.5} />
      <text x={8} y={26} textAnchor="middle" fontSize={9.5} fill={MUTED} fontFamily="Inter">
        DV-101 {eq?.state}
      </text>
    </Node>
  );
}

/** Temperature colour ramp for the vessel contents: blue (cold) → amber (hot) → red (high-high). */
function tempColor(t: number): string {
  if (t >= 80) return '#dc2626';
  if (t >= 70) return '#f59e0b';
  if (t >= 45) return '#c2410c';
  return '#1d4ed8';
}

/** Jacketed process vessel. The fill colour follows temperature; the outer jacket shows cooling flow. */
export function VesselSymbol({ id, x, y, w = 90, h = 130, tempTag, dimmed, highlighted }: { id: string; x: number; y: number; w?: number; h?: number; tempTag: string; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment(id);
  const m = useMeasurement(tempTag);
  const v = stateVisual(eq?.state);
  const t = Number(m?.value ?? 0);
  const stroke = v.kind === 'fault' ? '#ef4444' : v.kind === 'warning' ? '#f59e0b' : '#5b6b7c';
  return (
    <Node id={id} x={x} y={y} w={w} h={h} sublabel={`${fmtMeasurement(m)} °C${m && m.quality !== 'GOOD' ? ' ' + m.quality : ''} · ${v.label}`} dimmed={dimmed} highlighted={highlighted}>
      <rect x={-7} y={18} width={w + 14} height={h - 18} rx={12} fill="none" stroke="#3a4a5c" strokeWidth={4} strokeDasharray="2 3" />
      <rect width={w} height={h} rx={10} fill="#0f151c" stroke={stroke} strokeWidth={2} />
      <rect x={3} y={14} width={w - 6} height={h - 17} rx={8} fill={tempColor(t)} opacity={0.55} style={{ transition: 'fill 0.5s linear' }} />
      {v.kind === 'fault' && <rect width={w} height={h} rx={10} fill="url(#hatch-fault)" opacity={0.3} />}
    </Node>
  );
}

/** Diesel generator: circle with a G and a spinning rotor mark while the engine runs. */
export function GeneratorSymbol({ id, x, y, dimmed, highlighted }: { id: string; x: number; y: number; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment(id);
  const v = stateVisual(eq?.state);
  const kw = useMeasurement('G01_KW');
  const rotor = useRef<SVGGElement>(null);
  useSpin(rotor, eq?.anim?.speed ?? 0, 1.5);
  const color = eq?.energized ? '#facc15' : v.color;
  return (
    <Node id={id} x={x} y={y} w={48} h={48} labelPos="right" sublabel={`${v.glyph} ${v.label}${eq?.energized ? ` · ${fmtMeasurement(kw)} kW` : ''}`} dimmed={dimmed} highlighted={highlighted}>
      <circle cx={24} cy={24} r={22} fill="#16202b" stroke={color} strokeWidth={2} />
      {v.kind === 'fault' && <circle cx={24} cy={24} r={22} fill="url(#hatch-fault)" opacity={0.35} />}
      <g transform="translate(24 24)">
        <g ref={rotor}>
          <path d="M0 -18 V-12 M0 12 V18" stroke={color} strokeWidth={2} />
        </g>
      </g>
      <text x={24} y={29} textAnchor="middle" fontSize={15} fontWeight={700} fill={INK} fontFamily="Inter">
        G
      </text>
    </Node>
  );
}

/** Induced-draught cooling tower with a fan that spins while running. */
export function TowerSymbol({ id, x, y, dimmed, highlighted }: { id: string; x: number; y: number; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment(id);
  const v = stateVisual(eq?.state);
  const fan = useRef<SVGGElement>(null);
  useSpin(fan, eq?.anim?.speed ?? 0, 2);
  return (
    <Node id={id} x={x} y={y} w={80} h={70} sublabel={`fan ${v.glyph} ${v.label}`} dimmed={dimmed} highlighted={highlighted}>
      <path d="M10 70 L18 14 H62 L70 70 Z" fill="#16202b" stroke={v.kind === 'fault' ? '#ef4444' : '#5b6b7c'} strokeWidth={2} />
      <g transform="translate(40 10)">
        <ellipse rx={20} ry={5} fill="#0f151c" stroke={v.color} strokeWidth={1.5} />
        <g ref={fan}>
          <path d="M-16 0 H16 M0 -4 V4" stroke={v.color} strokeWidth={2} />
        </g>
      </g>
      {[30, 42, 54].map((yy) => (
        <path key={yy} d={`M${16 + (yy - 14) * 0.14} ${yy} H${64 - (yy - 14) * 0.14}`} stroke="#3a4a5c" strokeDasharray="3 3" />
      ))}
    </Node>
  );
}

/** Vertical air receiver showing pressure. */
export function ReceiverSymbol({ id, x, y, dimmed, highlighted }: { id: string; x: number; y: number; dimmed?: boolean; highlighted?: boolean }) {
  const eq = useEquipment(id);
  const m = useMeasurement('PT401_PRESS');
  const v = stateVisual(eq?.state);
  const level = Math.max(0, Math.min(1, eq?.anim?.level ?? 0));
  return (
    <Node id={id} x={x} y={y} w={44} h={80} sublabel={`${fmtMeasurement(m)} bar g`} dimmed={dimmed} highlighted={highlighted}>
      <rect width={44} height={80} rx={22} fill="#0f151c" stroke={v.kind === 'warning' ? '#f59e0b' : '#5b6b7c'} strokeWidth={2} />
      <rect x={18} y={80 - 4 - 72 * level} width={8} height={72 * level} rx={3} fill="#7cc4ff" opacity={0.7} style={{ transition: 'y 0.25s linear, height 0.25s linear' }} />
    </Node>
  );
}
