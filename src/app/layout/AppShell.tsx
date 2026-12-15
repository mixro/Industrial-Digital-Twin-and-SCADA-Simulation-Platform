import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Pause, Play, X } from 'lucide-react';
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
    <header className="z-30 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-[#10161e] px-3 py-2 sm:gap-x-5 sm:px-4 sm:py-2.5">
      <div className="flex items-center gap-2">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" strokeWidth="2" aria-hidden="true">
          <path d="M3 21h18M5 21V9l5 3V9l5 3V5h4v16" />
        </svg>
        <span className="text-[14px] font-bold sm:text-[15px]">Northfield Smart Plant</span>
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
      <div className="hidden flex-1 sm:block" />
      <button
        type="button"
        onClick={() => navigate('/alarms')}
        className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-semibold sm:px-3 ${unack ? 'border-fault bg-[#3a1616]' : 'border-line-2 bg-raised'}`}
        aria-label={`${active} active alarms, ${unack} unacknowledged. Open alarms page`}
      >
        <span className={critical ? 'alarm-blink' : ''} aria-hidden="true">
          ▲
        </span>
        <span className="hidden sm:inline">
          {active} active · {unack} unacked
        </span>
        <span className="tabular sm:hidden" aria-hidden="true">
          {active} · {unack}
        </span>
      </button>
      <label className="flex items-center gap-1.5 text-xs text-muted">
        <span className="hidden sm:inline">{user.name}</span>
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
    <div className="pointer-events-none fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-50 lg:bottom-4 flex w-[min(420px,calc(100vw-2rem))] flex-col gap-2" role="status" aria-live="polite">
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

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] ${isActive ? 'bg-[#1a2633] font-semibold text-white' : 'text-[#b7c3cf] hover:bg-[#141d27]'}`;

/** Side menu: a fixed column on large screens, a slide-in drawer opened from the bottom bar's More button on smaller ones. */
function SideNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/60 transition-opacity lg:hidden ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />
      <nav
        id="side-menu"
        aria-label="Departments"
        className={`no-scrollbar fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto overscroll-contain border-r border-line bg-[#0e141b] p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-2xl transition-[transform,visibility] duration-200 lg:visible lg:static lg:z-auto lg:w-56 lg:max-w-none lg:translate-x-0 lg:shadow-none ${open ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}
      >
        <div className="mb-1 flex items-center justify-between px-2.5 py-1.5 lg:hidden">
          <span className="text-[11px] font-semibold tracking-widest text-faint">MENU</span>
          <button type="button" aria-label="Close menu" onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-[#141d27] hover:text-ink">
            <X size={18} />
          </button>
        </div>
        <ul className="flex flex-col gap-1">
          {NAV.map(({ path, label, icon: Icon }) => (
            <li key={path}>
              <NavLink to={path} end={path === '/'} className={navLinkClass}>
                <Icon size={16} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

/** Mobile-only bottom bar: page icons scroll sideways (scrollbar hidden), More stays pinned on the right and toggles the side menu. */
function BottomNav({ menuOpen, onToggleMenu }: { menuOpen: boolean; onToggleMenu: () => void }) {
  const { pathname } = useLocation();
  const listRef = useRef<HTMLUListElement>(null);
  const unack = usePlant((s) => (s.snapshot?.alarms ?? []).filter((a) => a.state === 'ACTIVE_UNACK' || a.state === 'CLEARED_UNACK').length);

  // Keep the current page's icon in view when the route changes.
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('a[aria-current="page"]');
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [pathname]);

  return (
    <nav aria-label="Quick navigation" className="relative z-[45] flex shrink-0 items-stretch border-t border-line bg-[#0e141b] pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul ref={listRef} className="no-scrollbar flex min-w-0 flex-1 snap-x overflow-x-auto overscroll-x-contain scroll-px-2 px-1">
        {NAV.map(({ path, label, short, icon: Icon }) => (
          <li key={path} className="shrink-0 snap-start">
            <NavLink
              to={path}
              end={path === '/'}
              aria-label={label}
              className={({ isActive }) =>
                `relative flex h-16 w-[4.5rem] flex-col items-center justify-center gap-1 px-1 text-[10.5px] leading-tight ${isActive ? 'font-semibold text-white' : 'text-[#93a3b3]'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`absolute inset-x-3 top-0 h-0.5 rounded-b ${isActive ? 'bg-select' : 'bg-transparent'}`} aria-hidden="true" />
                  <span className={`relative rounded-full px-3 py-1 ${isActive ? 'bg-[#1a2633]' : ''}`}>
                    <Icon size={20} aria-hidden="true" />
                    {path === '/alarms' && unack > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-fault px-1 text-center text-[9px] font-bold leading-4 text-white" aria-hidden="true">
                        {unack > 99 ? '99+' : unack}
                      </span>
                    )}
                  </span>
                  <span className="w-full truncate text-center" aria-hidden="true">
                    {short ?? label}
                  </span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onToggleMenu}
        aria-label={menuOpen ? 'Close menu' : 'More'}
        aria-expanded={menuOpen}
        aria-controls="side-menu"
        className={`relative flex h-16 w-[4.5rem] shrink-0 flex-col items-center justify-center gap-1 border-l border-line text-[10.5px] leading-tight shadow-[-12px_0_12px_-4px_#0e141b] ${menuOpen ? 'font-semibold text-white' : 'text-[#93a3b3]'}`}
      >
        <span className={`rounded-full px-3 py-1 ${menuOpen ? 'bg-[#1a2633]' : ''}`}>{menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}</span>
        <span aria-hidden="true">More</span>
      </button>
    </nav>
  );
}

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();

  // Close the mobile menu after navigating, and on Escape.
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-panel focus:p-2">
        Skip to content
      </a>
      <TopBar />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <SideNav open={menuOpen} onClose={() => setMenuOpen(false)} />
        <main id="main" className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 lg:p-5">
          <Outlet />
        </main>
        <InspectorDrawer />
      </div>
      <BottomNav menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((o) => !o)} />
      <Toasts />
    </div>
  );
}
