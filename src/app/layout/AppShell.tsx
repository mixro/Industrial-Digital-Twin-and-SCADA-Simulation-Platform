import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Pause, Play, X } from 'lucide-react';
import type { Role } from '@/types/contracts';
import { usePermissions, usePlant } from '@/store/plantStore';
import { NAV } from '@/app/router/routes';
import { fmtSimTime } from '@/utils/format';
import { InspectorDrawer } from '@/components/equipment/InspectorDrawer';
import { SPEEDS } from '@sim/engine/engine';

const ROLES: Role[] = ['Viewer', 'Operator', 'Simulation Engineer', 'Administrator'];

function ConnectionBadge() {
  const status = usePlant((s) => s.status);
  const last = usePlant((s) => s.lastUpdateWall);
  const paused = usePlant((s) => s.snapshot?.paused);
  const color = status === 'connected' ? '#22c55e' : status === 'stale' ? '#f59e0b' : '#d946ef';
  const label = status === 'connected' ? (paused ? 'Engine paused' : 'Engine connected') : status === 'stale' ? 'Data stale' : status === 'connecting' ? 'Connecting…' : 'Disconnected';
  return (
    <div className="flex items-center gap-1.5 text-xs text-muted" role="status" title={last ? `Last update ${new Date(last).toLocaleTimeString()}` : undefined}>
      <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden="true" />
      {label}
    </div>
  );
}

function TopBar() {
  const snap = usePlant((s) => s.snapshot);
  const user = usePlant((s) => s.user);
  const setRole = usePlant((s) => s.setRole);
  const control = usePlant((s) => s.control);
  const perm = usePermissions();
  const navigate = useNavigate();
  const alarms = snap?.alarms ?? [];
  const active = alarms.filter((a) => a.state === 'ACTIVE_UNACK' || a.state === 'ACTIVE_ACK').length;
  const unack = alarms.filter((a) => a.state === 'ACTIVE_UNACK' || a.state === 'CLEARED_UNACK').length;
  const critical = alarms.some((a) => a.priority === 'Critical' && a.state === 'ACTIVE_UNACK');
  return (
    <header className="z-30 flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-[#10161e] px-4 py-2.5">
      <div className="flex items-center gap-2">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" strokeWidth="2" aria-hidden="true">
          <path d="M3 21h18M5 21V9l5 3V9l5 3V5h4v16" />
        </svg>
        <span className="text-[15px] font-bold">Northfield Smart Plant</span>
      </div>
      <span className="rounded-md border border-accent px-2 py-0.5 text-[11px] font-bold tracking-widest text-[#9cc3ff]" title="All values come from the software simulation engine">
        SIMULATION
      </span>
      <div className="tabular font-mono text-[13px] text-[#c9d4df]" aria-label="Simulation clock">
        {snap ? fmtSimTime(snap.simTime) : '--:--:--'} · {snap?.speed ?? 1}x
      </div>
      <ConnectionBadge />
      {snap && !snap.plcOnline && <span className="rounded border border-comms px-2 py-0.5 text-[11px] font-bold text-comms">PLC COMMS LOST</span>}
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={snap?.paused ? 'Resume simulation' : 'Pause simulation'}
          disabled={!perm.engineer}
          title={perm.engineer ? undefined : 'Simulation Engineer role required'}
          onClick={() => void control(snap?.paused ? { kind: 'RESUME' } : { kind: 'PAUSE' })}
          className="rounded-md border border-line-2 bg-raised p-1.5"
        >
          {snap?.paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
        <label className="sr-only" htmlFor="sim-speed">
          Simulation speed
        </label>
        <select
          id="sim-speed"
          disabled={!perm.engineer}
          value={snap?.speed ?? 1}
          onChange={(e) => void control({ kind: 'SET_SPEED', speed: Number(e.target.value) })}
          className="rounded-md border border-line-2 bg-raised px-1.5 py-1 text-xs"
        >
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}x
            </option>
          ))}
        </select>
      </div>
      <div className="flex-1" />
      <button
        type="button"
        onClick={() => navigate('/alarms')}
        className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold ${unack ? 'border-fault bg-[#3a1616]' : 'border-line-2 bg-raised'}`}
        aria-label={`${active} active alarms, ${unack} unacknowledged. Open alarms page`}
      >
        <span className={critical ? 'alarm-blink' : ''} aria-hidden="true">
          ▲
        </span>
        {active} active · {unack} unacked
      </button>
      <label className="flex items-center gap-1.5 text-xs text-muted">
        <span>{user.name}</span>
        <select value={user.role} onChange={(e) => setRole(e.target.value as Role)} className="rounded-md border border-line-2 bg-raised px-2 py-1 text-xs text-ink" aria-label="Role">
          {ROLES.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
    </header>
  );
}

function Toasts() {
  const toasts = usePlant((s) => s.toasts);
  const dismiss = usePlant((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(420px,calc(100vw-2rem))] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-start gap-2 rounded-lg border bg-panel px-3 py-2.5 text-[13px] shadow-lg"
          style={{ borderColor: t.kind === 'error' ? '#ef4444' : t.kind === 'ok' ? '#22c55e' : '#3b82f6' }}
        >
          <span aria-hidden="true">{t.kind === 'error' ? '✕' : t.kind === 'ok' ? '✓' : 'i'}</span>
          <span className="flex-1">{t.text}</span>
          <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="text-muted hover:text-ink">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function AppShell() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-panel focus:p-2">
        Skip to content
      </a>
      <TopBar />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <nav aria-label="Departments" className="no-scrollbar shrink-0 border-b border-line bg-[#0e141b] p-2 lg:w-56 lg:overflow-y-auto lg:overscroll-contain lg:border-b-0 lg:border-r">
          <ul className="no-scrollbar flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {NAV.map(({ path, label, icon: Icon }) => (
              <li key={path} className="shrink-0">
                <NavLink
                  to={path}
                  end={path === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] ${isActive ? 'bg-[#1a2633] font-semibold text-white' : 'text-[#b7c3cf] hover:bg-[#141d27]'}`
                  }
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <main id="main" className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 lg:p-5">
          <Outlet />
        </main>
        <InspectorDrawer />
      </div>
      <Toasts />
    </div>
  );
}
