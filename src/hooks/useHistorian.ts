import { useEffect, useMemo, useState } from 'react';
import type { HistBucket, HistTier } from '@sim/engine/historian';
import { queryBuckets, type TrendRun } from '@/services/persistence/trendDb';
import { TAG_META } from '@/utils/format';
import { seriesColor, type Series } from '@/components/charts/TrendChart';

export interface HistRange {
  run: TrendRun | { run: string; tags: string[] };
  tier: HistTier;
  t0: number;
  t1: number;
  /** Re-query every few seconds (live tail of the current run). */
  live: boolean;
}

/** Long-range trend series (bucket averages) from the browser historian. */
export function useHistorianSeries(tags: string[], range: HistRange | null) {
  const [buckets, setBuckets] = useState<HistBucket[]>([]);
  const [loading, setLoading] = useState(false);
  const key = range ? `${range.run.run}|${range.tier}|${range.t0}|${range.t1}|${range.live}` : '';
  useEffect(() => {
    if (!range) return;
    let alive = true;
    const load = () => {
      setLoading(true);
      void queryBuckets(range.run.run, range.tier, range.t0, range.t1).then((b) => {
        if (!alive) return;
        setBuckets(b);
        setLoading(false);
      });
    };
    load();
    const id = range.live ? setInterval(load, 5000) : null;
    return () => {
      alive = false;
      if (id) clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const series: Series[] = useMemo(() => {
    if (!range) return [];
    const idx = (tag: string) => range.run.tags.indexOf(tag);
    return tags.map((tag, i) => {
      const k = idx(tag);
      const meta = TAG_META[tag];
      return {
        name: meta?.description ?? tag,
        unit: meta?.unit || '-',
        color: seriesColor(i),
        data: k < 0 ? [] : buckets.map((b) => [b.t, b.avg[k]] as [number, number]),
      };
    });
  }, [buckets, tags, range]);

  return { series, buckets, loading };
}
