import { useEffect, useState } from 'react';
import type { Role } from '@/types/contracts';
import { usePlant } from '@/store/plantStore';
import { Button, Card, ConfirmDialog, PageHeader } from '@/components/common/ui';
import { clearHistory, SESSION_ID } from '@/services/persistence/historyDb';
import { clearTrends, getRetention, RETENTION_OPTIONS, setRetention } from '@/services/persistence/trendDb';
import { PERMISSIONS } from '@sim/commands/permissions';
import { ALARM_DEFS } from '@sim/alarms/definitions';
import { DT } from '@sim/engine/engine';
import { setThemePref, useThemePref, type ThemePref } from '@/app/theme';

const THEMES: [ThemePref, string][] = [
  ['system', 'Match device'],
  ['dark', 'Dark (control room)'],
  ['light', 'Light'],
];

const ROLES: Role[] = ['Viewer', 'Operator', 'Simulation Engineer', 'Administrator'];

export default function SettingsPage() {
  const user = usePlant((s) => s.user);
  const setRole = usePlant((s) => s.setRole);
  const setName = usePlant((s) => s.setName);
  const status = usePlant((s) => s.status);
  const toast = usePlant((s) => s.toast);
  const [name, setDraft] = useState(user.name);
  const [reduce, setReduce] = useState(() => localStorage.getItem('scada.reduceMotion') === '1');
  const [asking, setAsking] = useState(false);
  const [keepRuns, setKeepRuns] = useState(getRetention);
  const themePref = useThemePref();

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduce);
    localStorage.setItem('scada.reduceMotion', reduce ? '1' : '0');
  }, [reduce]);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="System Settings" subtitle="Local settings for this browser. In this frontend-only build there is no server-side user store." />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="User and role">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setName(name);
              toast('ok', 'User name saved');
            }}
          >
            <label className="flex flex-col gap-1 text-xs text-muted">
              User name (recorded on every command)
              <input value={name} onChange={(e) => setDraft(e.target.value)} className="rounded-md border border-line-2 bg-panel-2 px-2 py-1.5 text-[13px] text-ink" />
            </label>
            <Button type="submit" size="sm">
              Save
            </Button>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            {ROLES.map((r) => (
              <Button key={r} size="sm" tone={user.role === r ? 'select' : 'default'} onClick={() => setRole(r)}>
                {r}
              </Button>
            ))}
          </div>
          <table className="mt-3 w-full text-xs">
            <tbody>
              {ROLES.map((r) => (
                <tr key={r} className="border-t border-line-soft">
                  <td className="py-1 pr-2 font-semibold">{r}</td>
                  <td className="text-muted">{PERMISSIONS[r].length ? PERMISSIONS[r].join(', ').replaceAll('_', ' ').toLowerCase() : 'view only'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-faint">Permissions are enforced inside the simulation engine. A production deployment must enforce them on a server.</p>
        </Card>
        <Card title="Display and accessibility">
          <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Theme">
            <span className="text-[13px]">Theme</span>
            {THEMES.map(([v, label]) => (
              <Button key={v} size="sm" tone={themePref === v ? 'select' : 'default'} aria-pressed={themePref === v} onClick={() => setThemePref(v)}>
                {label}
              </Button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={reduce} onChange={(e) => setReduce(e.target.checked)} />
            Reduce motion (stop rotation, flow and product animation; the OS setting is also respected)
          </label>
          <div className="mt-3 text-xs text-muted">Units: SI (V, A, kW, m³/h, bar, °C, rpm). Theme: dark control room or light, also switchable from the top bar.</div>
        </Card>
        <Card title="Simulation and services">
          <dl className="grid grid-cols-[180px_1fr] gap-y-1 text-xs">
            <dt className="text-muted">Data source</dt>
            <dd>SIMULATION (Web Worker engine)</dd>
            <dt className="text-muted">Engine status</dt>
            <dd>{status}</dd>
            <dt className="text-muted">Fixed step</dt>
            <dd>{DT * 1000} ms (10 Hz), snapshot publish 5 Hz</dd>
            <dt className="text-muted">Seed</dt>
            <dd>4217 (deterministic)</dd>
            <dt className="text-muted">Configured alarms</dt>
            <dd>{ALARM_DEFS.length}</dd>
            <dt className="text-muted">Live monitoring / live control</dt>
            <dd>Not available. Disabled by design in this release.</dd>
          </dl>
        </Card>
        <Card title="Data retention">
          <p className="text-xs text-muted">
            Alarm, event and scenario-run history is stored in this browser (IndexedDB). Current session {SESSION_ID}. Live trends keep the last hour in memory; the trend historian keeps 10 s averages for 24 h and 2 min averages for 7 days of simulated time per run.
          </p>
          <label className="mt-3 flex items-center gap-2 text-xs">
            <span className="text-muted">Keep historian data for the last</span>
            <select
              className="rounded-md border border-line-2 bg-panel-2 px-2 py-1 text-xs"
              value={keepRuns}
              onChange={(e) => {
                const n = Number(e.target.value);
                setKeepRuns(n);
                setRetention(n);
              }}
            >
              {RETENTION_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span className="text-muted">simulation runs</span>
          </label>
          <Button className="mt-3" tone="danger" size="sm" onClick={() => setAsking(true)}>
            Clear stored history
          </Button>
          <ConfirmDialog
            open={asking}
            title="Clear stored history?"
            body="Deletes all stored alarms, events, scenario runs and historian trends from this browser. This cannot be undone."
            confirmLabel="Clear history"
            onCancel={() => setAsking(false)}
            onConfirm={() => {
              setAsking(false);
              void Promise.all([clearHistory(), clearTrends()]).then(() => toast('ok', 'Stored history cleared'));
            }}
          />
        </Card>
      </div>
    </div>
  );
}
