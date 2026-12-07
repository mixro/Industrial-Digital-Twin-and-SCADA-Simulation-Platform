import { TAG_DEFS, TAG_READERS } from '../plant/tags';
import type { PlantState } from './state';

/**
 * Browser-side historian: aggregates analog tags over fixed simulated-time buckets (min / avg / max).
 * Runs inside the simulation worker so it sees every simulated second, whatever the playback speed.
 * Two tiers: 10 s buckets (kept for 24 h) and 2 min buckets (kept for 7 days).
 */
export const HIST_TAGS = TAG_DEFS.filter((t) => t.signal === 'analog').map((t) => t.tag);

export type HistTier = '10s' | '2m';
export const TIERS: { tier: HistTier; width: number; keep: number }[] = [
  { tier: '10s', width: 10, keep: 24 * 3600 },
  { tier: '2m', width: 120, keep: 7 * 24 * 3600 },
];

export interface HistBucket {
  /** Bucket start, simulated seconds since the run started. */
  t: number;
  /** Samples in the bucket (one per simulated second while PLC comms are up). */
  n: number;
  min: Float32Array;
  avg: Float32Array;
  max: Float32Array;
}

class Aggregator {
  private start = -1;
  private n = 0;
  private sum: Float64Array;
  private min: Float32Array;
  private max: Float32Array;
  readonly width: number;

  constructor(width: number) {
    this.width = width;
    const k = HIST_TAGS.length;
    this.sum = new Float64Array(k);
    this.min = new Float32Array(k);
    this.max = new Float32Array(k);
  }

  /** Add one sample; returns the previous bucket when this sample starts a new one. */
  add(t: number, v: Float64Array): HistBucket | null {
    const b = Math.floor(t / this.width) * this.width;
    let done: HistBucket | null = null;
    if (b !== this.start) {
      done = this.flush();
      this.start = b;
    }
    if (this.n === 0) {
      this.sum.set(v);
      this.min.set(v);
      this.max.set(v);
    } else {
      for (let i = 0; i < v.length; i++) {
        this.sum[i] += v[i];
        if (v[i] < this.min[i]) this.min[i] = v[i];
        if (v[i] > this.max[i]) this.max[i] = v[i];
      }
    }
    this.n++;
    return done;
  }

  flush(): HistBucket | null {
    if (this.start < 0 || this.n === 0) return null;
    const avg = new Float32Array(this.sum.length);
    for (let i = 0; i < avg.length; i++) avg[i] = this.sum[i] / this.n;
    const out = { t: this.start, n: this.n, min: this.min.slice(), avg, max: this.max.slice() };
    this.n = 0;
    return out;
  }
}

export class Historian {
  private aggs = TIERS.map((t) => ({ tier: t.tier, agg: new Aggregator(t.width) }));
  private lastSecond = -1;
  private readonly buf = new Float64Array(HIST_TAGS.length);
  private readonly readers = HIST_TAGS.map((t) => TAG_READERS[t]);

  /** Call after every engine step. Samples once per simulated second. */
  sample(s: PlantState, emit: (tier: HistTier, b: HistBucket) => void) {
    const sec = Math.floor(s.t + 1e-6);
    if (sec === this.lastSecond) return;
    this.lastSecond = sec;
    if (!s.plcOnline) return; // the SCADA historian sees nothing while comms are down
    for (let i = 0; i < this.readers.length; i++) {
      const v = Number(this.readers[i](s));
      this.buf[i] = Number.isFinite(v) ? v : 0;
    }
    for (const { tier, agg } of this.aggs) {
      const b = agg.add(sec, this.buf);
      if (b) emit(tier, b);
    }
  }

  reset() {
    this.aggs = TIERS.map((t) => ({ tier: t.tier, agg: new Aggregator(t.width) }));
    this.lastSecond = -1;
  }
}
