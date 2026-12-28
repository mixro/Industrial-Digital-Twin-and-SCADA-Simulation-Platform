import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, Menu, Moon, PanelLeftClose, PanelLeftOpen, Pause, Play, Sun, X } from 'lucide-react';
import type { Role } from '@/types/contracts';
import { usePermissions, usePlant } from '@/store/plantStore';
import { NAV_GROUPS, type NavGroup } from '@/app/router/routes';
import { fmtSimTime } from '@/utils/format';
import { InspectorDrawer } from '@/components/equipment/InspectorDrawer';
import { SPEEDS } from '@sim/engine/engine';
import { AppLogo } from '@/components/brand/AppLogo';
import { setThemePref, useTheme } from '@/app/theme';
import { LearnCoach, LearnTracker } from '@/features/learn/LearnCoach';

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

const desktopQuery = window.matchMedia('(min-width: 1024px)');
/** True at the lg breakpoint and up, where the side menu is a column instead of a drawer. */
const useIsDesktop = () =>
  useSyncExternalStore(
    (cb) => {
      desktopQuery.addEventListener('change', cb);
      return () => desktopQuery.removeEventListener('change', cb);
    },
    () => desktopQuery.matches,
  );

function ThemeToggle() {
  const theme = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      onClick={() => setThemePref(next)}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      className="rounded-md border border-line-2 bg-raised p-1.5 text-ink hover:bg-raised-hover"
    >
      {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
    </button>
  );
}

function TopBar({ menuShown, desktop, onToggleMenu }: { menuShown: boolean; desktop: boolean; onToggleMenu: () => void }) {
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
    <header className="z-30 flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-2 border-b border-line bg-chrome pb-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))] sm:gap-x-5 sm:pb-2.5 sm:pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))] sm:pt-[max(0.625rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleMenu}
          aria-label={menuShown ? 'Hide side menu' : 'Show side menu'}
          title={menuShown ? 'Hide side menu' : 'Show side menu'}
          aria-expanded={menuShown}
          aria-controls="side-menu"
          className="-ml-1 rounded-md p-1.5 text-muted hover:bg-hover hover:text-ink"
        >
          {desktop ? menuShown ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} /> : <Menu size={18} />}
        </button>
        <AppLogo size={26} className="shrink-0 drop-shadow-sm" />
        <span className="text-[14px] font-bold tracking-tight sm:text-[15px]">Northfield Smart Plant</span>
      </div>
      <span className="rounded-md border border-accent px-2 py-0.5 text-[11px] font-bold tracking-widest text-badge" title="All values come from the software simulation engine">
        SIMULATION
      </span>
      <div className="tabular font-mono text-[13px] text-ink-2" aria-label="Simulation clock">
        {snap ? fmtSimTime(snap.simTime) : '--:--:--'}
        <span className="hidden sm:inline"> · {snap?.speed ?? 1}x</span>
      </div>
      <ConnectionBadge />
      {snap && !snap.plcOnline && <span className="rounded border border-comms px-2 py-0.5 text-[11px] font-bold text-comms">PLC COMMS LOST</span>}
      <div className="flex items-center gap-1">
        <ThemeToggle />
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
        className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-semibold sm:px-3 ${unack ? 'border-fault bg-danger-bg' : 'border-line-2 bg-raised'}`}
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
    <div className="pointer-events-none absolute bottom-4 right-4 flex w-[min(420px,calc(100vw-2rem))] flex-col gap-2" role="status" aria-live="polite">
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
  `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] ${isActive ? 'bg-active font-semibold text-ink' : 'text-nav-ink hover:bg-hover'}`;

const GROUPS_KEY = 'scada.sideMenuClosedGroups';
const loadClosedGroups = (): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(GROUPS_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

/** One titled group of the side menu. A closed group still shows the page you are on; the icon rail always shows every icon. */
function SideNavGroup({ group, rail, closed, onToggle }: { group: NavGroup; rail: boolean; closed: boolean; onToggle: () => void }) {
  const { pathname } = useLocation();
  const isCurrent = (path: string) => (path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`));
  return (
    <div className={rail ? 'lg:border-t lg:border-line lg:pt-2 lg:first:border-t-0 lg:first:pt-0' : ''}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!closed}
        aria-controls={`nav-group-${group.id}`}
        className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint hover:text-ink ${rail ? 'lg:hidden' : ''}`}
      >
        {group.label}
        <ChevronDown size={14} aria-hidden="true" className={`transition-transform ${closed ? '-rotate-90' : ''}`} />
      </button>
      <ul id={`nav-group-${group.id}`} aria-label={group.label} className="flex flex-col gap-0.5">
        {group.items.map(({ path, label, icon: Icon }) => (
          <li key={path} className={closed && !isCurrent(path) ? (rail ? 'hidden lg:block' : 'hidden') : ''}>
            <NavLink to={path} end={path === '/'} className={navLinkClass} title={rail ? label : undefined}>
              <Icon size={16} aria-hidden="true" className="shrink-0" />
              <span className={`truncate ${rail ? 'lg:sr-only' : ''}`}>{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Side menu: a column on large screens (the top bar button folds it to an icon rail),
 * a slide-in drawer on smaller ones (opened from the top bar or the bottom bar's More button).
 */
function SideNav({ open, collapsed, onClose }: { open: boolean; collapsed: boolean; onClose: () => void }) {
  const [closedGroups, setClosedGroups] = useState(loadClosedGroups);
  const toggleGroup = (id: string) => {
    const next = closedGroups.includes(id) ? closedGroups.filter((g) => g !== id) : [...closedGroups, id];
    localStorage.setItem(GROUPS_KEY, JSON.stringify(next));
    setClosedGroups(next);
  };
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
        className={`no-scrollbar fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto overscroll-contain border-r border-line bg-sidebar p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] pt-[max(0.5rem,env(safe-area-inset-top))] shadow-2xl transition-[transform,visibility,width] duration-200 lg:visible lg:static lg:z-auto lg:max-w-none lg:translate-x-0 lg:p-2 lg:shadow-none ${collapsed ? 'lg:w-[3.75rem]' : 'lg:w-56'} ${open ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}
      >
        <div className="mb-1 flex items-center justify-between px-2.5 py-1.5 lg:hidden">
          <span className="text-[11px] font-semibold tracking-widest text-faint">MENU</span>
          <button type="button" aria-label="Close menu" onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-ink">
            <X size={18} />
          </button>
        </div>
        <div className="flex flex-col gap-2">
          {NAV_GROUPS.map((g) => (
            <SideNavGroup key={g.id} group={g} rail={collapsed} closed={closedGroups.includes(g.id)} onToggle={() => toggleGroup(g.id)} />
          ))}
        </div>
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
    <nav aria-label="Quick navigation" className="relative z-[45] flex shrink-0 items-stretch border-t border-line bg-sidebar pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] lg:hidden">
      <ul ref={listRef} className="no-scrollbar flex min-w-0 flex-1 snap-x overflow-x-auto overscroll-x-contain scroll-px-2 px-1">
        {NAV_GROUPS.flatMap((g, gi) => g.items.map((item, i) => ({ ...item, startsGroup: gi > 0 && i === 0 }))).map(({ path, label, short, icon: Icon, startsGroup }) => (
          <li key={path} className={`shrink-0 snap-start ${startsGroup ? 'border-l border-line' : ''}`}>
            <NavLink
              to={path}
              end={path === '/'}
              aria-label={label}
              className={({ isActive }) =>
                `relative flex h-16 w-[4.5rem] flex-col items-center justify-center gap-1 px-1 text-[10.5px] leading-tight ${isActive ? 'font-semibold text-ink' : 'text-nav-muted'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`absolute inset-x-3 top-0 h-0.5 rounded-b ${isActive ? 'bg-select' : 'bg-transparent'}`} aria-hidden="true" />
                  <span className={`relative rounded-full px-3 py-1 ${isActive ? 'bg-active' : ''}`}>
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
        className={`relative flex h-16 w-[4.5rem] shrink-0 flex-col items-center justify-center gap-1 border-l border-line text-[10.5px] leading-tight shadow-[-12px_0_12px_-4px_var(--color-sidebar)] ${menuOpen ? 'font-semibold text-ink' : 'text-nav-muted'}`}
      >
        <span className={`rounded-full px-3 py-1 ${menuOpen ? 'bg-active' : ''}`}>{menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}</span>
        <span aria-hidden="true">More</span>
      </button>
    </nav>
  );
}

const COLLAPSE_KEY = 'scada.sideMenuCollapsed';

export function AppShell() {
  // Phones/tablets: drawer open or closed. Desktop: full menu or folded icon rail (remembered).
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const desktop = useIsDesktop();
  const toggleFromTopBar = () => {
    if (desktop) {
      setCollapsed((c) => {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
        return !c;
      });
    } else setMenuOpen((o) => !o);
  };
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
      <TopBar menuShown={desktop ? !collapsed : menuOpen} desktop={desktop} onToggleMenu={toggleFromTopBar} />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <SideNav open={menuOpen} collapsed={collapsed} onClose={() => setMenuOpen(false)} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <main id="main" className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 lg:p-5">
            <Outlet />
          </main>
          {/* Zero-height anchor: messages sit above the lesson guide and the bottom bar, never on top of them. */}
          <div className="relative z-30 h-0">
            <Toasts />
          </div>
          <LearnCoach desktop={desktop} />
        </div>
        <InspectorDrawer />
      </div>
      <BottomNav menuOpen={menuOpen} onToggleMenu={() => setMenuOpen((o) => !o)} />
      <LearnTracker />
    </div>
  );
}
