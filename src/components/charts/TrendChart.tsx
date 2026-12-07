import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { fmtSimTime } from '@/utils/format';

echarts.use([LineChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, MarkLineComponent, CanvasRenderer]);

export interface Series {
  name: string;
  unit: string;
  color: string;
  data: [number, number][];
}

export interface Marker {
  t: number;
  label: string;
  color: string;
}

const PALETTE = ['#7cc4ff', '#22c55e', '#f59e0b', '#e879f9', '#f87171', '#a3e635', '#38bdf8', '#fb923c'];
export const seriesColor = (i: number) => PALETTE[i % PALETTE.length];

/**
 * Time-series chart (Apache ECharts). One y-axis per distinct unit (max 2 shown), shared time axis,
 * alarm/event markers as vertical lines, optional limit lines.
 */
export function TrendChart({
  series,
  markers = [],
  limits = [],
  height = 260,
  zoom = false,
  xLabel = 'sim',
}: {
  series: Series[];
  markers?: Marker[];
  limits?: { value: number; label: string; unit: string }[];
  height?: number;
  zoom?: boolean;
  xLabel?: 'sim' | 'elapsed';
}) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!el.current) return;
    const c = echarts.init(el.current, undefined, { renderer: 'canvas' });
    chart.current = c;
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      c.dispose();
    };
  }, []);

  useEffect(() => {
    const c = chart.current;
    if (!c) return;
    const units = [...new Set(series.map((s) => s.unit))].slice(0, 2);
    const fmtX = (v: number) => (xLabel === 'sim' ? fmtSimTime(v) : `${v.toFixed(0)} s`);
    c.setOption(
      {
        animation: false,
        backgroundColor: 'transparent',
        textStyle: { fontFamily: 'Inter', color: '#9fb0c0' },
        grid: { left: 56, right: units.length > 1 ? 56 : 20, top: 34, bottom: zoom ? 56 : 28 },
        legend: { top: 0, textStyle: { color: '#c9d4df', fontSize: 11 }, itemHeight: 8 },
        tooltip: {
          trigger: 'axis',
          backgroundColor: '#121821',
          borderColor: '#2b3a4b',
          textStyle: { color: '#e6edf3', fontSize: 12 },
          valueFormatter: (v: unknown) => (typeof v === 'number' ? v.toFixed(2) : String(v)),
          axisPointer: { label: { formatter: (p: { value: unknown }) => fmtX(Number(p.value)) } },
        },
        xAxis: {
          type: 'value',
          scale: true,
          axisLabel: { formatter: fmtX, color: '#7d8d9d', fontSize: 10 },
          splitLine: { lineStyle: { color: '#1a2430' } },
          axisLine: { lineStyle: { color: '#2b3a4b' } },
        },
        yAxis: units.map((u, i) => ({
          type: 'value',
          name: u,
          nameTextStyle: { color: '#9fb0c0', fontSize: 10 },
          position: i === 0 ? 'left' : 'right',
          scale: true,
          axisLabel: { color: '#7d8d9d', fontSize: 10 },
          splitLine: { show: i === 0, lineStyle: { color: '#1a2430' } },
        })),
        dataZoom: zoom ? [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 8, borderColor: '#2b3a4b', textStyle: { color: '#7d8d9d' } }] : [],
        series: series.map((s, i) => ({
          name: `${s.name} (${s.unit})`,
          type: 'line',
          showSymbol: false,
          sampling: 'lttb',
          yAxisIndex: Math.max(0, units.indexOf(s.unit)),
          lineStyle: { width: 1.6, color: s.color },
          itemStyle: { color: s.color },
          data: s.data,
          markLine:
            i === 0
              ? {
                  symbol: 'none',
                  silent: true,
                  label: { color: '#c9d4df', fontSize: 10, formatter: '{b}' },
                  data: [
                    ...markers.map((m) => ({ xAxis: m.t, name: m.label, lineStyle: { color: m.color, type: 'dashed', width: 1 } })),
                    ...limits.filter((l) => l.unit === s.unit).map((l) => ({ yAxis: l.value, name: l.label, lineStyle: { color: '#ef4444', type: 'dotted' } })),
                  ],
                }
              : undefined,
        })),
      },
      { notMerge: true },
    );
  }, [series, markers, limits, zoom, xLabel]);

  return (
    <div className="relative" style={{ height }}>
      <div ref={el} className="absolute inset-0" role="img" aria-label={`Trend chart: ${series.map((s) => s.name).join(', ')}`} />
      {series.every((s) => s.data.length === 0) && (
        <div className="absolute inset-0 flex items-center justify-center text-[13px] text-muted">Collecting data…</div>
      )}
    </div>
  );
}
