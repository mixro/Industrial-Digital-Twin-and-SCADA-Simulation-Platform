import { useEffect, useMemo, useState } from 'react';
import type { FaultType } from '@/types/contracts';
import { usePermissions, usePlant } from '@/store/plantStore';
import { Button, Card, ConfirmDialog, EmptyState, PageHeader, Pill } from '@/components/common/ui';
import { MeasurementCard } from '@/components/measurement/MeasurementCard';
import { TrendChart, seriesColor } from '@/components/charts/TrendChart';
import { useTrendSeries } from '@/hooks/useTrend';
import { INJECTABLE_FAULTS, SCENARIOS, SCENARIO_BY_ID } from '@sim/scenarios/scenarios';
import { SPEEDS } from '@sim/engine/engine';
import { loadRuns, type ScenarioRun } from '@/services/persistence/historyDb';
import { downloadText, fmtNum, fmtSimTime, TAG_META } from '@/utils/format';
import { DEPT_LABEL } from '@/app/router/routes';

function reportHtml(run: ScenarioRun): string {
  const def = SCENARIO_BY_ID[run.scenarioId];
  const rows = (run.samples.filter((_, i) => i % 4 === 0) ?? [])
    .map((s) => `<tr><td>${s.t.toFixed(1)}</td>${def.watch.map((t) => `<td>${fmtNum(s.v[t], TAG_META[t]?.precision ?? 1)}</td>`).join('')}</tr>`)
    .join('');
  const esc = (x: string) => x.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] as string);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Simulation report: ${esc(def.name)}</title>
<style>body{font-family:Inter,system-ui,sans-serif;margin:32px;color:#111}table{border-collapse:collapse;font-size:12px}td,th{border:1px solid #ccc;padding:3px 6px;text-align:right}th{background:#f3f3f3}h1{margin-bottom:0}.muted{color:#666}</style></head><body>
<h1>Simulation report: ${esc(def.name)}</h1>
<p class="muted">Source: SIMULATION. Simulated data, not plant data. Run ${esc(run.id)} · ${new Date(run.startedWall).toLocaleString()} · speed ${run.speed}x · status ${run.status}</p>
<h2>Scenario</h2><p>${esc(def.description)}</p><p><b>Expected behaviour:</b> ${esc(def.expected)}</p><p><b>Affected equipment:</b> ${def.affected.join(', ')}</p>
<h2>Alarms raised (${run.alarms.length})</h2><table><tr><th>Raised</th><th>Priority</th><th>Equipment</th><th>Alarm</th><th>State</th></tr>${run.alarms
    .map((a) => `<tr><td>${fmtSimTime(a.raisedAt)}</td><td>${a.priority}</td><td>${a.equipmentId}</td><td style="text-align:left">${esc(a.name)}</td><td>${a.state}</td></tr>`)
    .join('')}</table>
<h2>Event sequence</h2><table><tr><th>Time</th><th>Type</th><th>Message</th></tr>${run.events
    .slice()
    .reverse()
    .map((e) => `<tr><td>${fmtSimTime(e.simTime)}</td><td>${e.type}</td><td style="text-align:left">${esc(e.message)}</td></tr>`)
    .join('')}</table>
<h2>Measurements (every 2 s of scenario time)</h2><table><tr><th>t (s)</th>${def.watch.map((t) => `<th>${t} (${TAG_META[t]?.unit ?? ''})</th>`).join('')}</tr>${rows}</table>
<p class="muted">Models are reduced-order engineering approximations for training. They are not a protection or design study.</p></body></html>`;
}

export default function SimulationLabPage() {
  const snap = usePlant((s) => s.snapshot);
  const control = usePlant((s) => s.control);
  const send = usePlant((s) => s.send);
  const runsVersion = usePlant((s) => s.runsVersion);
  const perm = usePermissions();
  const [pick, setPick] = useState(SCENARIOS[2].id);
  const [confirm, setConfirm] = useState(false);
  const [faultTarget, setFaultTarget] = useState('M-101');
  const [fault, setFault] = useState<FaultType>('MOTOR_OVERLOAD');
  const [runs, setRuns] = useState<ScenarioRun[]>([]);
  const [compare, setCompare] = useState<string[]>([]);
  const [compareTag, setCompareTag] = useState<string>('');
  const def = SCENARIO_BY_ID[pick];
  const sc = snap?.scenario;
  const running = sc?.status === 'RUNNING';

  useEffect(() => {
    void loadRuns().then(setRuns);
  }, [runsVersion]);

  const watch = useMemo(() => (def.watch.length ? def.watch : ['M101_SPEED']), [def]);
  const live = useTrendSeries(watch.slice(0, 2), 180);
  const activeFaults = Object.entries(snap?.equipment ?? {}).flatMap(([id, e]) => e.activeFaults.map((f) => ({ id, f })));

  const compareRuns = runs.filter((r) => compare.includes(r.id));
  const cTag = compareTag || (compareRuns[0] ? SCENARIO_BY_ID[compareRuns[0].scenarioId].watch[0] : '');
  const compareSeries = compareRuns.map((r, i) => ({
    name: `${r.scenarioName} ${new Date(r.startedWall).toLocaleTimeString()}`,
    unit: TAG_META[cTag]?.unit || '-',
    color: seriesColor(i),
    data: r.samples.filter((s) => Number.isFinite(s.v[cTag])).map((s) => [s.t, s.v[cTag]] as [number, number]),
  }));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Simulation Laboratory" subtitle="Inject faults, run predefined scenarios, compare runs and export reports. Requires the Simulation Engineer role.">
        <span className="text-xs text-muted">Speed</span>
        {SPEEDS.map((s) => (
          <Pill key={s} active={snap?.speed === s} disabled={!perm.engineer} onClick={() => void control({ kind: 'SET_SPEED', speed: s })}>
            {s}x
          </Pill>
        ))}
        <Button tone="warn" disabled={!perm.engineer} onClick={() => setConfirm(true)}>
          Reset to baseline
        </Button>
      </PageHeader>
      <ConfirmDialog
        open={confirm}
        title="Reset the plant to its baseline?"
        body="All equipment returns to normal production, faults are cleared and the simulation clock restarts. Live trends restart; stored alarm, event and run history is kept."
        confirmLabel="Reset simulation"
        onConfirm={() => {
          setConfirm(false);
          void control({ kind: 'RESET' });
        }}
        onCancel={() => setConfirm(false)}
      />
      {!perm.engineer && <div className="rounded-md border border-warn bg-[#2a2110] px-3 py-2 text-[13px]">Your role can view the lab but cannot run scenarios or inject faults. Switch role in the header to Simulation Engineer.</div>}
      <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
        <Card title="Predefined scenarios">
          <ul className="flex flex-col gap-1.5">
            {SCENARIOS.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setPick(s.id)}
                  aria-pressed={pick === s.id}
                  className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-[13px] ${pick === s.id ? 'border-select bg-[#0f2a30]' : 'border-line bg-panel-2 hover:border-line-2'}`}
                >
                  <span>
                    {i + 1}. {s.name}
                  </span>
                  <span className="text-[10px] text-faint">{s.steps.length ? DEPT_LABEL[s.department] : 'Phase 5'}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <div className="flex flex-col gap-4">
          <Card
            title={def.name}
            actions={
              <>
                <Button tone="danger" disabled={!perm.engineer || running || !def.steps.length} onClick={() => void control({ kind: 'START_SCENARIO', scenarioId: def.id })}>
                  Start scenario
                </Button>
                <Button disabled={!perm.engineer || !sc} onClick={() => void control({ kind: 'STOP_SCENARIO' })}>
                  Stop and clear faults
                </Button>
              </>
            }
          >
            <p className="text-[13px] text-muted">{def.description}</p>
            <p className="mt-1 text-[13px]">
              <b>Expected:</b> {def.expected}
            </p>
            <p className="mt-1 text-xs text-muted">
              Affected equipment: <span className="font-mono text-ink">{def.affected.join(', ') || '—'}</span> · window {def.duration} s simulated · seed 4217
            </p>
            {sc && (
              <div className="mt-3">
                <div className="flex justify-between text-xs text-muted">
                  <span>
                    {SCENARIO_BY_ID[sc.scenarioId].name}: <b className="text-ink">{sc.status}</b>
                  </span>
                  <span className="font-mono">
                    {sc.elapsed.toFixed(0)} / {sc.duration} s
                  </span>
                </div>
                <div className="mt-1 h-2 rounded bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={sc.duration} aria-valuenow={Math.round(sc.elapsed)}>
                  <div className="h-2 rounded bg-accent" style={{ width: `${Math.min(100, (sc.elapsed / Math.max(1, sc.duration)) * 100)}%` }} />
                </div>
              </div>
            )}
          </Card>
          <div className="grid gap-2.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
            {watch.map((t) => (
              <MeasurementCard key={t} tag={t} />
            ))}
          </div>
          <Card title="Live: before, during and after the fault (last 3 min)">
            <TrendChart series={live.series} markers={live.markers} height={240} />
          </Card>
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Manual fault injection">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Equipment
              <select
                value={faultTarget}
                onChange={(e) => {
                  setFaultTarget(e.target.value);
                  setFault(INJECTABLE_FAULTS[e.target.value][0]);
                }}
                className="rounded-md border border-line-2 bg-panel-2 px-2 py-1.5 text-[13px] text-ink"
              >
                {Object.keys(INJECTABLE_FAULTS).map((id) => (
                  <option key={id}>{id}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              Fault
              <select value={fault} onChange={(e) => setFault(e.target.value as FaultType)} className="rounded-md border border-line-2 bg-panel-2 px-2 py-1.5 text-[13px] text-ink">
                {INJECTABLE_FAULTS[faultTarget].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <Button tone="danger" disabled={!perm.engineer} onClick={() => void send(faultTarget, 'INJECT_FAULT', fault)}>
              Inject
            </Button>
          </div>
          <div className="mt-3 text-xs">
            <div className="mb-1 font-semibold">Active faults</div>
            {activeFaults.length ? (
              <ul className="flex flex-col gap-1">
                {activeFaults.map(({ id, f }) => (
                  <li key={id + f} className="flex items-center justify-between rounded border border-[#5a2020] bg-[#2a1212] px-2 py-1">
                    <span className="font-mono">
                      {id} · {f}
                    </span>
                    <Button size="sm" disabled={!perm.engineer} onClick={() => void send(id, 'CLEAR_FAULT', f)}>
                      Clear
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-muted">None</span>
            )}
          </div>
        </Card>
        <Card title="Scenario runs (stored in this browser)">
          {runs.length === 0 ? (
            <EmptyState>Run a scenario to record it. Pick two runs to compare them on one time axis.</EmptyState>
          ) : (
            <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
              {runs.map((r) => (
                <li key={r.id + r.startedWall} className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-panel-2 px-2 py-1.5 text-xs">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={compare.includes(r.id)}
                      onChange={(e) => setCompare(e.target.checked ? [...compare, r.id].slice(-3) : compare.filter((x) => x !== r.id))}
                    />
                    <span>
                      <b>{r.scenarioName}</b> · {new Date(r.startedWall).toLocaleString()} · {r.speed}x · {r.status} · {r.alarms.length} alarms
                    </span>
                  </label>
                  <Button size="sm" onClick={() => downloadText(`report-${r.scenarioId}-${r.startedWall}.html`, reportHtml(r), 'text/html')}>
                    Export report
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {compareRuns.length > 0 && (
        <Card
          title="Run comparison (time since scenario start)"
          actions={
            <select value={cTag} onChange={(e) => setCompareTag(e.target.value)} aria-label="Measurement to compare" className="rounded-md border border-line-2 bg-panel-2 px-2 py-1 text-xs text-ink">
              {[...new Set(compareRuns.flatMap((r) => SCENARIO_BY_ID[r.scenarioId].watch))].map((t) => (
                <option key={t} value={t}>
                  {TAG_META[t]?.description ?? t}
                </option>
              ))}
            </select>
          }
        >
          <TrendChart series={compareSeries} height={260} xLabel="elapsed" />
        </Card>
      )}
    </div>
  );
}
