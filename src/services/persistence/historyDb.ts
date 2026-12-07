import { openDB, type IDBPDatabase } from 'idb';
import type { Alarm, PlantEvent } from '@/types/contracts';

/**
 * IndexedDB history: alarms, events and scenario runs survive a page reload.
 * Each browser session gets a sessionId so earlier sessions can be told apart.
 */
export interface StoredEvent extends PlantEvent {
  sessionId: string;
  key: string;
}
export interface StoredAlarm extends Alarm {
  sessionId: string;
  key2: string;
}
export interface ScenarioRun {
  id: string;
  scenarioId: string;
  scenarioName: string;
  startedWall: number;
  speed: number;
  status: string;
  samples: { t: number; v: Record<string, number> }[];
  alarms: Alarm[];
  events: PlantEvent[];
}

const DB_NAME = 'scada-twin-history';
let dbp: Promise<IDBPDatabase> | null = null;

export const SESSION_ID = `S-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}`;

function db() {
  if (typeof indexedDB === 'undefined') return null;
  dbp ??= openDB(DB_NAME, 1, {
    upgrade(d) {
      d.createObjectStore('events', { keyPath: 'key' });
      d.createObjectStore('alarms', { keyPath: 'key2' });
      d.createObjectStore('runs', { keyPath: 'id' });
    },
  });
  return dbp;
}

export async function saveEvents(events: PlantEvent[]) {
  const d = await db();
  if (!d || !events.length) return;
  const tx = d.transaction('events', 'readwrite');
  for (const e of events) await tx.store.put({ ...e, sessionId: SESSION_ID, key: `${SESSION_ID}:${e.id}` });
  await tx.done;
}

export async function saveAlarms(alarms: Alarm[]) {
  const d = await db();
  if (!d || !alarms.length) return;
  const tx = d.transaction('alarms', 'readwrite');
  for (const a of alarms) await tx.store.put({ ...a, sessionId: SESSION_ID, key2: `${SESSION_ID}:${a.id}` });
  await tx.done;
}

export async function loadHistory(): Promise<{ events: StoredEvent[]; alarms: StoredAlarm[] }> {
  const d = await db();
  if (!d) return { events: [], alarms: [] };
  const [events, alarms] = await Promise.all([d.getAll('events'), d.getAll('alarms')]);
  return { events: events as StoredEvent[], alarms: alarms as StoredAlarm[] };
}

export async function saveRun(run: ScenarioRun) {
  const d = await db();
  if (d) await d.put('runs', run);
}

export async function loadRuns(): Promise<ScenarioRun[]> {
  const d = await db();
  if (!d) return [];
  return ((await d.getAll('runs')) as ScenarioRun[]).sort((a, b) => b.startedWall - a.startedWall);
}

export async function clearHistory() {
  const d = await db();
  if (!d) return;
  await Promise.all([d.clear('events'), d.clear('alarms'), d.clear('runs')]);
}
