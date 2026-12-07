import { openDB, type IDBPDatabase } from 'idb';
import type { HistBucket, HistTier } from '@sim/engine/historian';
import { HIST_TAGS } from '@sim/engine/historian';
import { SESSION_ID } from './historyDb';

/**
 * Trend historian storage (IndexedDB). One "run" is a simulation from start or reset to the next reset.
 * Buckets are written in batches; old runs are pruned to the retention setting.
 */
export interface TrendRun {
  run: string;
  session: string;
  startedWall: number;
  tags: string[];
  lastT: number;
}
interface StoredBucket extends HistBucket {
  run: string;
  tier: HistTier;
}

const RETENTION_KEY = 'scada.trendRuns';
export const RETENTION_OPTIONS = [1, 3, 5, 10];
export const getRetention = () => {
  const v = Number(typeof localStorage !== 'undefined' ? localStorage.getItem(RETENTION_KEY) : NaN);
  return RETENTION_OPTIONS.includes(v) ? v : 3;
};
export const setRetention = (n: number) => {
  localStorage.setItem(RETENTION_KEY, String(n));
  void pruneRuns();
};

let dbp: Promise<IDBPDatabase> | null = null;
function db() {
  if (typeof indexedDB === 'undefined') return null;
  dbp ??= openDB('scada-twin-trends', 1, {
    upgrade(d) {
      d.createObjectStore('buckets', { keyPath: ['run', 'tier', 't'] });
      d.createObjectStore('runs', { keyPath: 'run' });
    },
  });
  return dbp;
}

export const runKey = (run: number) => `${SESSION_ID}#${run}`;

let pending: StoredBucket[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
const knownRuns = new Map<string, TrendRun>();

export function recordBucket(run: number, tier: HistTier, b: HistBucket) {
  const key = runKey(run);
  if (!knownRuns.has(key)) {
    const r: TrendRun = { run: key, session: SESSION_ID, startedWall: Date.now(), tags: HIST_TAGS, lastT: 0 };
    knownRuns.set(key, r);
    void db()?.then((d) => d.put('runs', r)).then(() => pruneRuns());
  }
  const r = knownRuns.get(key)!;
  r.lastT = Math.max(r.lastT, b.t);
  pending.push({ ...b, run: key, tier });
  timer ??= setTimeout(flush, 2000);
}

async function flush() {
  timer = null;
  const batch = pending;
  pending = [];
  const d = await db();
  if (!d || !batch.length) return;
  const tx = d.transaction(['buckets', 'runs'], 'readwrite');
  for (const b of batch) void tx.objectStore('buckets').put(b);
  for (const run of new Set(batch.map((b) => b.run))) void tx.objectStore('runs').put(knownRuns.get(run));
  await tx.done;
}

/** Buckets of one tier between t0 and t1 (simulated seconds), including ones not yet written. */
export async function queryBuckets(run: string, tier: HistTier, t0: number, t1: number): Promise<HistBucket[]> {
  const d = await db();
  const stored = d ? ((await d.getAll('buckets', IDBKeyRange.bound([run, tier, t0], [run, tier, t1]))) as StoredBucket[]) : [];
  const unsaved = pending.filter((b) => b.run === run && b.tier === tier && b.t >= t0 && b.t <= t1);
  return [...stored, ...unsaved].sort((a, b) => a.t - b.t);
}

export async function listRuns(): Promise<TrendRun[]> {
  const d = await db();
  if (!d) return [];
  return ((await d.getAll('runs')) as TrendRun[]).sort((a, b) => b.startedWall - a.startedWall);
}

export async function pruneRuns(keep = getRetention()) {
  const d = await db();
  if (!d) return;
  const runs = await listRuns();
  for (const r of runs.slice(keep)) {
    await d.delete('buckets', IDBKeyRange.bound([r.run, '', -Infinity], [r.run, '￿', Infinity]));
    await d.delete('runs', r.run);
    knownRuns.delete(r.run);
  }
}

export async function clearTrends() {
  const d = await db();
  if (!d) return;
  await Promise.all([d.clear('buckets'), d.clear('runs')]);
  knownRuns.clear();
}
