import { useMemo, useState } from 'react';
import { usePlant } from '@/store/plantStore';
import { Button, Card, PageHeader, Pill } from '@/components/common/ui';
import { TrendChart } from '@/components/charts/TrendChart';
import { useTrendSeries } from '@/hooks/useTrend';
import { TAG_DEFS } from '@sim/plant/tags';
import { downloadText, fmtSimTime } from '@/utils/format';

const PRESETS: { name: string; tags: string[] }[] = [
  { name: 'Motor M-101', tags: ['M101_CURRENT', 'M101_SPEED', 'M101_TORQUE', 'M101_TEMP'] },
  { name: 'Plant power', tags: ['BUS01_VLL', 'BUS01_I', 'BUS01_P', 'BUS01_ENERGY'] },
  { name: 'Tank and flow', tags: ['LT202_LEVEL', 'FT201_FLOW'] },
  { name: 'Production', tags: ['CV101_RATE', 'CV101_DOWNTIME'] },
  { name: 'Pump', tags: ['PT201_PRESS', 'M201_CURRENT'] },
];
const WINDOWS = [
  { label: 'Last 5 min', sec: 300 },
  { label: 'Last 15 min', sec: 900 },
  { label: 'Last 1 h', sec: 3600 },
];
const ANALOG = TAG_DEFS.filter((t) => t.signal === 'analog');
const BY_EQ = ANALOG.reduce<Record<string, typeof ANALOG>>((acc, t) => ((acc[t.equipmentId] ??= []).push(t), acc), {});

export default function TrendsPage() {
  const [tags, setTags] = useState<string[]>(PRESETS[0].tags);
  const [win, setWin] = useState(300);
  const [filter, setFilter] = useState('');
  const stable = useMemo(() => tags, [tags]);
  const { series, markers } = useTrendSeries(stable, win);
  const history = usePlant((s) => s.history);

  const toggle = (t: string) => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t].slice(-6)));
  const exportCsv = () => {
    const header = ['sim_time', 'sim_clock', ...tags.map((t) => `${t} (${TAG_DEFS.find((d) => d.tag === t)?.unit ?? ''})`)];
    const lines = [header.join(',')];
    const n = history.t.length;
    const end = history.t[n - 1] ?? 0;
    for (let i = 0; i < n; i++) {
      if (history.t[i] < end - win) continue;
      lines.push([history.t[i].toFixed(1), fmtSimTime(history.t[i]), ...tags.map((t) => {
        const s = history.series[t] ?? [];
        const v = s[i - (n - s.length)];
        return Number.isFinite(v) ? String(v) : '';
      })].join(','));
    }
    downloadText(`trend-${tags.join('_')}.csv`, lines.join('\n'), 'text/csv');
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Trends & Analytics" subtitle="1 sample per simulated second, up to 1 hour kept in the browser. Dashed vertical lines mark alarms; drag the slider to zoom into a custom range.">
        {WINDOWS.map((w) => (
          <Pill key={w.sec} active={win === w.sec} onClick={() => setWin(w.sec)}>
            {w.label}
          </Pill>
        ))}
        <Button size="sm" onClick={exportCsv}>
          Export CSV
        </Button>
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        <span className="self-center text-xs text-muted">Presets:</span>
        {PRESETS.map((p) => (
          <Pill key={p.name} active={p.tags.join() === tags.join()} onClick={() => setTags(p.tags)}>
            {p.name}
          </Pill>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
        <Card title={`${tags.length} measurement${tags.length === 1 ? '' : 's'} on one time axis`}>
          <TrendChart series={series} markers={markers} height={420} zoom />
          <p className="mt-2 text-[11px] text-faint">Up to two units get their own y-axis; more units share the left axis. 24 h and 7 day ranges need a backend historian (future).</p>
        </Card>
        <Card title="Measurements (max 6)">
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search tags"
            aria-label="Search tags"
            className="mb-2 w-full rounded-md border border-line-2 bg-panel-2 px-2 py-1.5 text-xs"
          />
          <div className="flex max-h-[420px] flex-col gap-2 overflow-y-auto pr-1">
            {Object.entries(BY_EQ).map(([eq, list]) => {
              const shown = list.filter((t) => !filter || `${t.tag} ${t.description}`.toLowerCase().includes(filter.toLowerCase()));
              if (!shown.length) return null;
              return (
                <fieldset key={eq}>
                  <legend className="mb-1 font-mono text-[11px] text-faint">{eq}</legend>
                  {shown.map((t) => (
                    <label key={t.tag} className="flex items-center gap-2 py-0.5 text-xs">
                      <input type="checkbox" checked={tags.includes(t.tag)} onChange={() => toggle(t.tag)} />
                      {t.description} <span className="text-faint">({t.unit || '-'})</span>
                    </label>
                  ))}
                </fieldset>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
