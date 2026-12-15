import { stateVisual } from '@/utils/stateVisual';

export function StatusBadge({ state, breaker, size = 'md' }: { state: string | undefined; breaker?: boolean; size?: 'sm' | 'md' }) {
  const v = stateVisual(state, { breaker });
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-bold tracking-wide ${size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'}`}
      style={{ color: v.css, borderColor: v.css }}
    >
      <span aria-hidden="true">{v.glyph}</span>
      {v.label}
    </span>
  );
}

export function QualityBadge({ quality }: { quality: string | undefined }) {
  if (!quality || quality === 'GOOD') return <span className="text-[10px] text-faint">GOOD</span>;
  const color = quality === 'UNCERTAIN' ? 'var(--color-warn)' : 'var(--color-comms)';
  return (
    <span className="rounded border px-1 text-[10px] font-bold" style={{ color, borderColor: color }}>
      {quality}
    </span>
  );
}
