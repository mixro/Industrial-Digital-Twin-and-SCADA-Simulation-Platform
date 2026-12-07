import { describe, expect, it } from 'vitest';
import { PlantEngine, DT } from '../engine/engine';
import { HIST_TAGS, Historian, type HistBucket, type HistTier } from '../engine/historian';

describe('historian', () => {
  it('aggregates one sample per simulated second into 10 s and 2 min buckets', () => {
    const e = new PlantEngine();
    const h = new Historian();
    const out: { tier: HistTier; b: HistBucket }[] = [];
    for (let i = 0; i < 2500; i++) {
      e.step(DT);
      h.sample(e.s, (tier, b) => out.push({ tier, b }));
    }
    const ten = out.filter((o) => o.tier === '10s').map((o) => o.b);
    const two = out.filter((o) => o.tier === '2m').map((o) => o.b);
    expect(ten.length).toBeGreaterThanOrEqual(24);
    expect(two.length).toBe(2);
    expect(ten[1].t - ten[0].t).toBe(10);
    expect(ten[1].n).toBe(10);
    expect(two[0].n).toBe(120); // t = 0..119
    const k = HIST_TAGS.indexOf('PT401_PRESS');
    for (const b of ten) {
      expect(b.min[k]).toBeLessThanOrEqual(b.avg[k] + 1e-4);
      expect(b.avg[k]).toBeLessThanOrEqual(b.max[k] + 1e-4);
    }
  });

  it('records nothing while PLC communication is lost', () => {
    const e = new PlantEngine();
    const h = new Historian();
    let n = 0;
    e.setFault('PLC-01', 'COMMS_LOSS', true, 'test');
    for (let i = 0; i < 300; i++) {
      e.step(DT);
      h.sample(e.s, () => n++);
    }
    expect(n).toBe(0);
  });
});
