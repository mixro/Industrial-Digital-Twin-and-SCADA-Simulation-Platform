import { useMemo } from 'react';
import { usePlant } from '@/store/plantStore';
import { TAG_META } from '@/utils/format';
import { seriesColor, type Marker, type Series } from '@/components/charts/TrendChart';
import { PRIORITY_COLOR } from '@/utils/stateVisual';

/** Build chart series for tags from the bounded in-browser history, limited to the last `windowSec`. */
export function useTrendSeries(tags: string[], windowSec = 300): { series: Series[]; markers: Marker[] } {
  const history = usePlant((s) => s.history);
  const alarms = usePlant((s) => s.snapshot?.alarms);
  return useMemo(() => {
    const t = history.t;
    const end = t.at(-1) ?? 0;
    let start = 0;
    while (start < t.length && t[start] < end - windowSec) start++;
    const series = tags.map((tag, i) => {
      const vals = history.series[tag] ?? [];
      const offset = t.length - vals.length;
      const data: [number, number][] = [];
      for (let k = Math.max(start, offset); k < t.length; k++) {
        const v = vals[k - offset];
        if (Number.isFinite(v)) data.push([t[k], v]);
      }
      const meta = TAG_META[tag];
      return { name: meta?.description ?? tag, unit: meta?.unit || '-', color: seriesColor(i), data };
    });
    const markers: Marker[] = (alarms ?? [])
      .filter((a) => a.raisedAt >= (t[start] ?? 0))
      .slice(0, 12)
      .map((a) => ({ t: a.raisedAt, label: a.name, color: PRIORITY_COLOR[a.priority] }));
    return { series, markers };
  }, [history, alarms, tags, windowSec]);
}
