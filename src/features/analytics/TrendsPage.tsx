import { useEffect, useMemo, useState } from 'react';
import { usePlant } from '@/store/plantStore';
import { Button, Card, PageHeader, Pill, inputClass } from '@/components/common/ui';
import { TrendChart } from '@/components/charts/TrendChart';
import { useTrendSeries } from '@/hooks/useTrend';
import { useHistorianSeries, type HistRange } from '@/hooks/useHistorian';
import { TAG_DEFS } from '@sim/plant/tags';
import { HIST_TAGS } from '@sim/engine/historian';
import { listRuns, runKey, type TrendRun } from '@/services/persistence/trendDb';
import { downloadText, fmtDuration, fmtSimTime } from '@/utils/format';

const PRESETS: { name: string; tags: string[] }[] = [
  { name: 'Motor M-101', tags: ['M101_CURRENT', 'M101_SPEED', 'M101_TORQUE', 'M101_TEMP'] },
  { name: 'Plant power', tags: ['BUS01_VLL', 'BUS01_I', 'BUS01_P', 'BUS01_ENERGY'] },
  { name: 'Tank and flow', tags: ['LT202_LEVEL', 'FT201_FLOW'] },
  { name: 'Process temperature', tags: ['TT301_TEMP', 'TIC301_SP', 'TCV301_POS'] },
  { name: 'Production', tags: ['CV101_RATE', 'CV101_DOWNTIME'] },
  { name: 'Compressor', tags: ['PT401_PRESS', 'C401_KW'] },
  { name: 'Generator', tags: ['G01_KW', 'G01_FUEL'] },
];

type RangeId = '300' | '900' | '3600' | '24h' | '7d' | 'custom';
const RANGES: { id: RangeId; label: string }[] = [
  { id: '300', label: 'Last 5 min' },
  { id: '900', label: 'Last 15 min' },
  { id: '3600', label: 'Last 1 h' },
  { id: '24h', label: 'Last 24 h' },
  { id: '7d', label: 'Last 7 days' },
  { id: 'custom', label: 'Custom' },
];
const ANALOG = TAG_DEFS.filter((t) => t.signal === 'analog');
const BY_EQ = ANALOG.reduce<Record<string, typeof ANALOG>>((acc, t) => ((acc[t.equipmentId] ??= []).push(t), acc), {});
const unitOf = (t: string) => TAG_DEFS.find((d) => d.tag === t)?.unit ?? '';

export default function TrendsPage() {
  const [tags, setTags] = useState<string[]>(PRESETS[0].tags);
  const [rangeId, setRangeId] = useState<RangeId>('300');
  const [filter, setFilter] = useState('');
  const [runs, setRuns] = useState<TrendRun[]>([]);
  const [runSel, setRunSel] = useState<string>('live');
  const [from, setFrom] = useState('0');
  const [to, setTo] = useState('2');
  const history = usePlant((s) => s.history);
  const liveRun = usePlant((s) => s.run);
  const simTime = usePlant((s) => s.snapshot?.simTime ?? 0);
  const speed = usePlant((s) => s.snapshot?.speed ?? 1);

  useEffect(() => {
    void listRuns().then(setRuns);
  }, [rangeId, liveRun]);

  const memory = rangeId === '300' || rangeId === '900' || rangeId === '3600';
  const windowSec = memory ? Number(rangeId) : 0;
  const stable = useMemo(() => tags, [tags]);
  const live = useTrendSeries(stable, windowSec || 300);

  // Long ranges come from the historian (bucket averages). Ranges are recomputed every 10 simulated minutes.
  const tick = Math.floor(simTime / 600);
  const histRange: HistRange | null = useMemo(() => {
    if (memory) return null;
    const liveKey = runKey(liveRun);
    const isLive = runSel === 'live' || runSel === liveKey;
    const run = isLive ? { run: liveKey, tags: HIST_TAGS } : (runs.find((r) => r.run === runSel) ?? { run: runSel, tags: HIST_TAGS });
    const end = isLive ? (tick + 1) * 600 : ('lastT' in run ? run.lastT + 120 : 0);
    if (rangeId === '24h') return { run, tier: '10s', t0: Math.max(0, end - 86400), t1: end, live: isLive };
    if (rangeId === '7d') return { run, tier: '2m', t0: Math.max(0, end - 7 * 86400), t1: end, live: isLive };
    const a = Math.max(0, Number(from) * 3600);
    const b = Math.max(a + 60, Number(to) * 3600);
    return { run, tier: b - a <= 86400 ? '10s' : '2m', t0: a, t1: b, live: isLive };
  }, [memory, rangeId, runSel, runs, liveRun, tick, from, to]);
  const hist = useHistorianSeries(stable, histRange);

  const series = memory ? live.series : hist.series;
  const markers = memory || runSel === 'live' ? live.markers : [];
  const toggle = (t: string) => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t].slice(-6)));

  const exportCsv = () => {
    const lines: string[] = [];
    if (memory) {
      lines.push(['sim_time_s', 'sim_clock', ...tags.map((t) => `${t} (${unitOf(t)})`)].join(','));
      const n = history.t.length;
      const end = history.t[n - 1] ?? 0;
      for (let i = 0; i < n; i++) {
        if (history.t[i] < end - windowSec) continue;
        const row = tags.map((t) => {
          const s = history.series[t] ?? [];
          const v = s[i - (n - s.length)];
          return Number.isFinite(v) ? String(v) : '';
        });
        lines.push([history.t[i].toFixed(1), fmtSimTime(history.t[i]), ...row].join(','));
      }
    } else if (histRange) {
      const cols = tags.flatMap((t) => [`${t}_min (${unitOf(t)})`, `${t}_avg (${unitOf(t)})`, `${t}_max (${unitOf(t)})`]);
      lines.push(['bucket_start_s', 'sim_clock', 'samples', ...cols].join(','));
      for (const b of hist.buckets) {
        const vals = tags.flatMap((t) => {
          const k = histRange.run.tags.indexOf(t);
          return k < 0 ? ['', '', ''] : [b.min[k], b.avg[k], b.max[k]].map((x) => x.toPrecision(6));
        });
        lines.push([b.t, fmtSimTime(b.t), b.n, ...vals].join(','));
      }
    }
    downloadText(`trend-${rangeId}-${tags.join('_')}.csv`, lines.join('\n'), 'text/csv');
  };

  const rangeNote = memory
    ? '1 sample per simulated second, kept in memory for the last hour.'
    : `${histRange?.tier === '10s' ? '10 s' : '2 min'} averages from the browser historian. CSV export includes min, average and max per bucket.`;
  const coverage = !memory && hist.buckets.length ? `${fmtSimTime(hist.buckets[0].t)} to ${fmtSimTime(hist.buckets.at(-1)!.t)}` : null;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Trends & Analytics" subtitle="Compare measurements on one time axis. Dashed vertical lines mark alarms. Drag the slider under the chart to zoom.">
        {RANGES.map((r) => (
          <Pill key={r.id} active={rangeId === r.id} onClick={() => setRangeId(r.id)}>
            {r.label}
          </Pill>
        ))}
        <Button size="sm" onClick={exportCsv}>
          Export CSV
        </Button>
      </PageHeader>
      {!memory && (
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="text-muted">Simulation run</span>
            <select className={inputClass} value={runSel} onChange={(e) => setRunSel(e.target.value)} aria-label="Simulation run">
              <option value="live">Current run (live)</option>
              {runs
                .filter((r) => r.run !== runKey(liveRun))
                .map((r) => (
                  <option key={r.run} value={r.run}>
                    {new Date(r.startedWall).toLocaleString()} · {fmtDuration(r.lastT)} simulated
                  </option>
                ))}
            </select>
          </label>
          {rangeId === 'custom' && (
            <>
              <label className="flex flex-col gap-1">
                <span className="text-muted">From (hours into the run)</span>
                <input className={`${inputClass} w-28`} type="number" min={0} step={0.25} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From hours" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-muted">To (hours into the run)</span>
                <input className={`${inputClass} w-28`} type="number" min={0} step={0.25} value={to} onChange={(e) => setTo(e.target.value)} aria-label="To hours" />
              </label>
              <span className="pb-1.5 text-faint">
                Sim clock {fmtSimTime(Number(from) * 3600)} to {fmtSimTime(Number(to) * 3600)}
              </span>
            </>
          )}
        </div>
      )}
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
          <p className="mt-2 text-[11px] text-faint">
            {rangeNote} {coverage && `Data shown: ${coverage}.`}{' '}
            {!memory && runSel === 'live' && simTime < (rangeId === '7d' ? 7 * 86400 : 86400) && `This run has ${fmtDuration(simTime)} of simulated time so far; at ${speed}x a full day takes ${fmtDuration(86400 / Math.max(speed, 0.5))}. Faster speeds (up to 360x) are in the header.`}
          </p>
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
