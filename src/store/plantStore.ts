import { create } from 'zustand';
import type { Command, CommandResult, CommandType, Measurement, PlantSnapshot, Role, UserContext } from '@/types/contracts';
import type { ControlResult, PlantDataSource, SimControl } from '@/services/data-source/PlantDataSource';
import { saveAlarms, saveEvents, saveRun, type ScenarioRun } from '@/services/persistence/historyDb';
import { SCENARIO_BY_ID } from '@sim/scenarios/scenarios';
import { TAG_DEFS } from '@sim/plant/tags';
import { useRegistry } from './registryStore';
import { recordBucket } from '@/services/persistence/trendDb';

export type ConnectionStatus = 'connecting' | 'connected' | 'stale' | 'disconnected';

export interface Toast {
  id: number;
  kind: 'ok' | 'error' | 'info';
  text: string;
}

const HISTORY_POINTS = 3600; // 1 h at 1 sample per simulated second
const NUMERIC_TAGS = TAG_DEFS.map((t) => t.tag);

export interface History {
  t: number[];
  series: Record<string, number[]>;
}

interface PlantStore {
  source: PlantDataSource | null;
  snapshot: PlantSnapshot | null;
  status: ConnectionStatus;
  lastUpdateWall: number;
  user: UserContext;
  history: History;
  toasts: Toast[];
  selected: string | null;
  activeRun: ScenarioRun | null;
  runsVersion: number;
  /** Historian run number of the live simulation (increases on every reset). */
  run: number;

  init(source: PlantDataSource): void;
  send(target: string, type: CommandType, value?: Command['value']): Promise<CommandResult>;
  control(c: SimControl): Promise<ControlResult>;
  toast(kind: Toast['kind'], text: string): void;
  dismiss(id: number): void;
  setRole(role: Role): void;
  setName(name: string): void;
  select(id: string | null): void;
}

const loadUser = (): UserContext => {
  try {
    const raw = localStorage.getItem('scada.user');
    if (raw) return JSON.parse(raw) as UserContext;
  } catch {
    /* ignore */
  }
  return { name: 'operator1', role: 'Operator' };
};

let toastSeq = 0;
let cmdSeq = 0;
let lastSampleT = -1;
const seenEvents = new Set<string>();
const seenAlarmStates = new Map<string, string>();

export const usePlant = create<PlantStore>((set, get) => ({
  source: null,
  snapshot: null,
  status: 'connecting',
  lastUpdateWall: 0,
  user: loadUser(),
  history: { t: [], series: {} },
  toasts: [],
  selected: null,
  activeRun: null,
  runsVersion: 0,
  run: 0,

  init(source) {
    if (get().source) return;
    set({ source });
    source.connect(
      (snap) => onSnapshot(snap),
      (run, tier, bucket) => {
        recordBucket(run, tier, bucket);
        if (run !== get().run) set({ run });
      },
    );
    source.configure({ alarmLimits: useRegistry.getState().alarmLimits });
    setInterval(() => {
      const { lastUpdateWall, snapshot, status } = get();
      const age = Date.now() - lastUpdateWall;
      if (status === 'connected' && age > 2000 && !snapshot?.paused) set({ status: 'stale' });
      if (age > 8000 && status !== 'disconnected') set({ status: 'disconnected' });
    }, 500);
  },

  async send(target, type, value) {
    const { source, user } = get();
    const cmd: Command = { id: `CMD-${Date.now()}-${++cmdSeq}`, target, type, value, user };
    if (!source) return { commandId: cmd.id, accepted: false, reason: 'not connected', simTime: 0 };
    const r = await source.sendCommand(cmd);
    if (type !== 'ACK_ALARM') {
      get().toast(r.accepted ? 'ok' : 'error', r.accepted ? `${type.replaceAll('_', ' ')} ${target} accepted` : `${type.replaceAll('_', ' ')} ${target} rejected: ${r.reason}`);
    } else if (!r.accepted) get().toast('error', `Acknowledge rejected: ${r.reason}`);
    return r;
  },

  async control(c) {
    const { source, user } = get();
    if (!source) return { accepted: false, reason: 'not connected' };
    const r = await source.control(c, user);
    if (!r.accepted) get().toast('error', `Simulation ${c.kind.replaceAll('_', ' ').toLowerCase()} rejected: ${r.reason}`);
    return r;
  },

  toast(kind, text) {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text }] }));
    setTimeout(() => get().dismiss(id), kind === 'error' ? 7000 : 4000);
  },
  dismiss(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
  setRole(role) {
    const user = { ...get().user, role };
    localStorage.setItem('scada.user', JSON.stringify(user));
    set({ user });
  },
  setName(name) {
    const user = { ...get().user, name: name.trim() || 'operator1' };
    localStorage.setItem('scada.user', JSON.stringify(user));
    set({ user });
  },
  select(id) {
    set({ selected: id });
  },
}));

function onSnapshot(snap: PlantSnapshot) {
  const st = usePlant.getState();
  const prev = st.snapshot;
  let history = st.history;

  // A reset restarts the simulation clock: start a new history.
  if (prev && snap.simTime < prev.simTime - 1e-6) {
    history = { t: [], series: {} };
    lastSampleT = -1;
  }
  if (snap.simTime - lastSampleT >= 1 || lastSampleT < 0) {
    lastSampleT = snap.simTime;
    const t = history.t.concat(snap.simTime);
    const series: Record<string, number[]> = {};
    for (const tag of NUMERIC_TAGS) {
      const m = snap.values[tag];
      const v = m ? Number(m.value) : NaN;
      series[tag] = (history.series[tag] ?? []).concat(Number.isFinite(v) ? v : NaN);
      if (series[tag].length > HISTORY_POINTS) series[tag] = series[tag].slice(-HISTORY_POINTS);
    }
    history = { t: t.length > HISTORY_POINTS ? t.slice(-HISTORY_POINTS) : t, series };
  }

  // Persist new events and alarm state changes.
  const fresh = snap.events.filter((e) => {
    const k = `${e.id}@${e.simTime}`;
    if (seenEvents.has(k)) return false;
    seenEvents.add(k);
    return true;
  });
  if (fresh.length) void saveEvents(fresh);
  const changedAlarms = snap.alarms.filter((a) => {
    const k = `${a.id}@${a.raisedAt}`;
    if (seenAlarmStates.get(k) === a.state) return false;
    seenAlarmStates.set(k, a.state);
    return true;
  });
  if (changedAlarms.length) void saveAlarms(changedAlarms);

  // Scenario run recording (Simulation Lab comparison and reports).
  let activeRun = st.activeRun;
  const sc = snap.scenario;
  if (sc && sc.status === 'RUNNING' && (!activeRun || activeRun.status !== 'RUNNING' || activeRun.id !== `${sc.scenarioId}@${sc.startedAt}`)) {
    const def = SCENARIO_BY_ID[sc.scenarioId];
    activeRun = { id: `${sc.scenarioId}@${sc.startedAt}`, scenarioId: sc.scenarioId, scenarioName: def.name, startedWall: Date.now(), speed: snap.speed, status: 'RUNNING', samples: [], alarms: [], events: [] };
  }
  if (activeRun && activeRun.status === 'RUNNING') {
    const def = SCENARIO_BY_ID[activeRun.scenarioId];
    const elapsed = sc && `${sc.scenarioId}@${sc.startedAt}` === activeRun.id ? sc.elapsed : null;
    const lastT = activeRun.samples.at(-1)?.t ?? -1;
    if (elapsed !== null && elapsed - lastT >= 0.5) {
      const v: Record<string, number> = {};
      for (const tag of def.watch) v[tag] = Number(snap.values[tag]?.value ?? NaN);
      activeRun = { ...activeRun, samples: [...activeRun.samples, { t: elapsed, v }] };
    }
    if (elapsed === null || (sc && sc.status !== 'RUNNING')) {
      const startAt = sc ? sc.startedAt : 0;
      const finished: ScenarioRun = {
        ...activeRun,
        status: sc?.status ?? 'STOPPED',
        alarms: snap.alarms.filter((a) => a.raisedAt >= startAt),
        events: snap.events.filter((e) => e.simTime >= startAt).slice(0, 100),
      };
      void saveRun(finished).then(() => usePlant.setState((s) => ({ runsVersion: s.runsVersion + 1 })));
      activeRun = finished;
    }
  }

  usePlant.setState({ snapshot: snap, status: 'connected', lastUpdateWall: Date.now(), history, activeRun });
}

// ------------------------------------------------------------------ selectors

export const useSnapshot = () => usePlant((s) => s.snapshot);
export const useMeasurement = (tag: string): Measurement | undefined => usePlant((s) => s.snapshot?.values[tag]);
export const useEquipment = (id: string) => usePlant((s) => s.snapshot?.equipment[id]);
export const useUser = () => usePlant((s) => s.user);
export const useIsStale = () => usePlant((s) => s.status !== 'connected');

const PERMS: Record<Role, { operate: boolean; engineer: boolean; admin: boolean }> = {
  Viewer: { operate: false, engineer: false, admin: false },
  Operator: { operate: true, engineer: false, admin: false },
  'Simulation Engineer': { operate: true, engineer: true, admin: false },
  Administrator: { operate: true, engineer: true, admin: true },
};
/** UI hint only: the engine enforces permissions and rejects with a reason. */
export const usePermissions = () => PERMS[usePlant((s) => s.user.role)];
