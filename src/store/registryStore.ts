import { create } from 'zustand';
import type { DepartmentId, EquipmentDef, EquipmentType, RatedValue } from '@/types/contracts';
import { EQUIPMENT } from '@sim/plant/config';

/**
 * Equipment registry configuration kept in this browser (requirements page 13).
 *
 * The simulated plant is defined in sim/plant/config.ts. Here an Administrator can change the
 * registry description of that equipment (names, locations, ratings, connections, notes) and add
 * registry-only equipment that is documented but not simulated. Alarm limits are saved here as
 * well and pushed to the engine, which validates them.
 */
export interface EquipmentEdit {
  name?: string;
  location?: string;
  description?: string;
  ratings?: Record<string, RatedValue>;
  dependsOn?: string[];
  notes?: string;
}

export interface RegistryEntry extends EquipmentDef {
  /** True for equipment that the simulation engine models. */
  modelled: boolean;
  edited: boolean;
  notes: string;
}

interface Saved {
  version: 1;
  edits: Record<string, EquipmentEdit>;
  added: (EquipmentDef & { notes?: string })[];
  alarmLimits: Record<string, number>;
}

const KEY = 'scada.registry.v1';
const BASE_IDS = new Set(EQUIPMENT.map((e) => e.id));
export const ID_PATTERN = /^[A-Z]{1,4}-\d{2,4}[A-Z]?$/;

export const EQUIPMENT_TYPES: EquipmentType[] = [
  'grid',
  'transformer',
  'breaker',
  'busbar',
  'mcc',
  'motor',
  'vfd',
  'pump',
  'tank',
  'valve',
  'conveyor',
  'sensor',
  'diverter',
  'controller',
  'load',
  'vessel',
  'heater',
  'agitator',
  'generator',
  'ats',
  'compressor',
  'receiver',
  'cooling_tower',
  'fan',
];

function load(): Saved {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) {
      const s = JSON.parse(raw) as Saved;
      if (s.version === 1) return { version: 1, edits: s.edits ?? {}, added: s.added ?? [], alarmLimits: s.alarmLimits ?? {} };
    }
  } catch {
    /* corrupt entry: start clean */
  }
  return { version: 1, edits: {}, added: [], alarmLimits: {} };
}

function persist(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked: keep in memory */
  }
}

export function mergeRegistry(saved: Pick<Saved, 'edits' | 'added'>): RegistryEntry[] {
  const base: RegistryEntry[] = EQUIPMENT.map((e) => {
    const ed = saved.edits[e.id];
    return {
      ...e,
      ...(ed ? { name: ed.name ?? e.name, location: ed.location ?? e.location, description: ed.description ?? e.description, ratings: ed.ratings ?? e.ratings, dependsOn: ed.dependsOn ?? e.dependsOn } : {}),
      modelled: true,
      edited: !!ed,
      notes: ed?.notes ?? '',
    };
  });
  const added: RegistryEntry[] = saved.added.map((a) => ({ ...a, modelled: false, edited: true, notes: a.notes ?? '' }));
  return [...base, ...added];
}

/** Returns a reason when following dependsOn from `id` would come back to `id`. */
export function findCycle(id: string, dependsOn: string[], all: RegistryEntry[]): string | null {
  const byId = new Map(all.map((e) => [e.id, e]));
  const seen = new Set<string>();
  const walk = (x: string, path: string[]): string | null => {
    if (x === id) return [...path, x].join(' → ');
    if (seen.has(x)) return null;
    seen.add(x);
    for (const d of byId.get(x)?.dependsOn ?? []) {
      const r = walk(d, [...path, x]);
      if (r) return r;
    }
    return null;
  };
  for (const d of dependsOn) {
    const r = walk(d, [id]);
    if (r) return r;
  }
  return null;
}

export interface NewEquipment {
  id: string;
  name: string;
  type: EquipmentType;
  department: DepartmentId;
  location: string;
  description: string;
  dependsOn: string[];
  ratings: Record<string, RatedValue>;
  notes: string;
}

/** Validation shared by the add and edit forms. Returns field → message. */
export function validateEquipment(e: Partial<NewEquipment> & { id: string }, all: RegistryEntry[], isNew: boolean): Record<string, string> {
  const errs: Record<string, string> = {};
  const id = e.id.trim();
  if (isNew) {
    if (!ID_PATTERN.test(id)) errs.id = 'Use a tag such as P-402: 1–4 capital letters, a dash and 2–4 digits.';
    else if (all.some((x) => x.id.toUpperCase() === id.toUpperCase())) errs.id = `${id} already exists. Equipment IDs must be unique.`;
  }
  if (e.name !== undefined && !e.name.trim()) errs.name = 'Name is required.';
  if (e.location !== undefined && !e.location.trim()) errs.location = 'Location is required.';
  const ids = new Set(all.map((x) => x.id));
  const unknown = (e.dependsOn ?? []).filter((d) => !ids.has(d));
  if (unknown.length) errs.dependsOn = `Unknown equipment: ${unknown.join(', ')}.`;
  else if ((e.dependsOn ?? []).includes(id)) errs.dependsOn = 'Equipment cannot depend on itself.';
  else {
    const cyc = findCycle(id, e.dependsOn ?? [], all);
    if (cyc) errs.dependsOn = `This creates a loop: ${cyc}.`;
  }
  for (const [k, r] of Object.entries(e.ratings ?? {})) {
    if (!/^[a-zA-Z][\w ]{0,30}$/.test(k)) errs.ratings = `Rating name "${k}" is not valid.`;
    else if (!Number.isFinite(r.value) || r.value < 0) errs.ratings = `Rating "${k}" needs a value of 0 or more.`;
  }
  return errs;
}

interface RegistryStore extends Saved {
  entries: RegistryEntry[];
  saveEdit(id: string, edit: EquipmentEdit): void;
  resetEdit(id: string): void;
  add(e: NewEquipment): void;
  remove(id: string): void;
  setAlarmLimit(key: string, value: number | null): void;
  importJson(text: string): string | null;
  exportJson(): string;
  resetAll(): void;
}

const initial = load();

export const useRegistry = create<RegistryStore>((set, get) => {
  const commit = (next: Saved) => {
    persist(next);
    set({ ...next, entries: mergeRegistry(next) });
  };
  const saved = (): Saved => {
    const { version, edits, added, alarmLimits } = get();
    return { version, edits, added, alarmLimits };
  };
  return {
    ...initial,
    entries: mergeRegistry(initial),
    saveEdit(id, edit) {
      const s = saved();
      if (BASE_IDS.has(id)) commit({ ...s, edits: { ...s.edits, [id]: edit } });
      else commit({ ...s, added: s.added.map((a) => (a.id === id ? { ...a, ...edit } : a)) });
    },
    resetEdit(id) {
      const s = saved();
      const edits = { ...s.edits };
      delete edits[id];
      commit({ ...s, edits });
    },
    add(e) {
      const s = saved();
      commit({ ...s, added: [...s.added, { ...e, id: e.id.trim(), modelSource: 'Registry only (not simulated)' }] });
    },
    remove(id) {
      const s = saved();
      if (BASE_IDS.has(id)) return;
      commit({ ...s, added: s.added.filter((a) => a.id !== id), edits: Object.fromEntries(Object.entries(s.edits).map(([k, v]) => [k, v.dependsOn ? { ...v, dependsOn: v.dependsOn.filter((d) => d !== id) } : v])) });
    },
    setAlarmLimit(key, value) {
      const s = saved();
      const alarmLimits = { ...s.alarmLimits };
      if (value === null) delete alarmLimits[key];
      else alarmLimits[key] = value;
      commit({ ...s, alarmLimits });
    },
    exportJson() {
      return JSON.stringify(saved(), null, 2);
    },
    importJson(text) {
      try {
        const s = JSON.parse(text) as Saved;
        if (s.version !== 1 || typeof s.edits !== 'object' || !Array.isArray(s.added)) return 'This file is not a registry export (version 1).';
        const ids = new Set<string>(BASE_IDS);
        for (const a of s.added) {
          if (!ID_PATTERN.test(a.id)) return `Invalid equipment ID ${a.id}.`;
          if (ids.has(a.id)) return `Duplicate equipment ID ${a.id}.`;
          ids.add(a.id);
        }
        commit({ version: 1, edits: s.edits, added: s.added, alarmLimits: s.alarmLimits ?? {} });
        return null;
      } catch {
        return 'The file is not valid JSON.';
      }
    },
    resetAll() {
      commit({ version: 1, edits: {}, added: [], alarmLimits: {} });
    },
  };
});

/** Current registry entries without subscribing (for non-React helpers). */
export const registryEntries = () => useRegistry.getState().entries;
