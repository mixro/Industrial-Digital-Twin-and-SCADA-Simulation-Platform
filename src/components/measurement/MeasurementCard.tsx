import { useIsStale, useMeasurement } from '@/store/plantStore';
import { fmtMeasurement, TAG_META } from '@/utils/format';
import { QualityBadge } from '@/components/status/StatusBadge';

interface Props {
  tag: string;
  label?: string;
  /** Optional alarm limits drawn as a bar. */
  warnAbove?: number;
  alarmAbove?: number;
  warnBelow?: number;
  compact?: boolean;
}

/** Live value with unit, quality, stale indication, range bar and value kind (measured / calculated / estimated). */
export function MeasurementCard({ tag, label, warnAbove, alarmAbove, warnBelow, compact }: Props) {
  const m = useMeasurement(tag);
  const stale = useIsStale();
  const meta = TAG_META[tag];
  const v = typeof m?.value === 'number' ? m.value : NaN;
  const bad = m && m.quality !== 'GOOD';
  const alarm = alarmAbove !== undefined && v > alarmAbove;
  const warn = !alarm && ((warnAbove !== undefined && v > warnAbove) || (warnBelow !== undefined && v < warnBelow));
  const color = bad || stale ? 'var(--color-comms)' : alarm ? 'var(--color-fault)' : warn ? 'var(--color-warn)' : 'var(--color-ink)';
  const pct = meta && Number.isFinite(v) ? Math.max(0, Math.min(100, ((v - meta.min) / (meta.max - meta.min)) * 100)) : 0;
  return (
    <div className={`rounded-md border bg-panel-2 ${compact ? 'p-2' : 'p-3'}`} style={{ borderColor: alarm ? 'var(--color-fault-line)' : warn ? 'var(--color-warn-line)' : 'var(--color-line)' }}>
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11px] leading-tight text-muted">{label ?? meta?.description ?? tag}</div>
        <QualityBadge quality={stale ? 'UNCERTAIN' : m?.quality} />
      </div>
      <div className={`tabular font-mono font-semibold ${compact ? 'text-base' : 'text-xl'} ${stale ? 'opacity-60' : ''}`} style={{ color }}>
        {alarm && <span aria-label="alarm">▲ </span>}
        {fmtMeasurement(m)} <span className="text-[11px] font-normal text-muted">{meta?.unit}</span>
      </div>
      {meta?.signal === 'analog' && !compact && (
        <div className="mt-1.5 h-1 rounded bg-line" aria-hidden="true">
          <div className="h-1 rounded" style={{ width: `${pct}%`, background: color }} />
        </div>
      )}
      {!compact && (
        <div className="mt-1 flex justify-between text-[10px] text-faint">
          <span>{tag}</span>
          <span>{meta?.kind !== 'measured' ? meta?.kind : ''}</span>
        </div>
      )}
    </div>
  );
}
