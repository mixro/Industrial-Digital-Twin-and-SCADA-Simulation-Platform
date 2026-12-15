import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { fmtSimTime } from '@/utils/format';
import { useTheme, type Theme } from '@/app/theme';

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

/** Darker versions of the palette and alarm colours so lines stay readable on white. */
const ON_LIGHT: Record<string, string> = {
  '#7cc4ff': '#0284c7',
  '#22c55e': '#16a34a',
  '#f59e0b': '#d97706',
  '#e879f9': '#c026d3',
  '#f87171': '#dc2626',
  '#a3e635': '#65a30d',
  '#38bdf8': '#0891b2',
  '#fb923c': '#ea580c',
  '#ff5c5c': '#d92626',
  '#ff8a3d': '#d9540b',
  '#f5c542': '#a16207',
};

/** Chart chrome colours per theme (ECharts draws on canvas, so it cannot read CSS variables). */
const CHROME: Record<Theme, Record<'text' | 'legend' | 'tipBg' | 'tipLine' | 'tipText' | 'axis' | 'grid' | 'axisLine', string>> = {
  dark: { text: '#9fb0c0', legend: '#c9d4df', tipBg: '#121821', tipLine: '#2b3a4b', tipText: '#e6edf3', axis: '#7d8d9d', grid: '#1a2430', axisLine: '#2b3a4b' },
  light: { text: '#4b5a6a', legend: '#243240', tipBg: '#ffffff', tipLine: '#c3cdd8', tipText: '#0f1a24', axis: '#66768a', grid: '#e6ebf1', axisLine: '#c3cdd8' },
};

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
  const theme = useTheme();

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
    const k = CHROME[theme];
    const ink = (c: string) => (theme === 'light' ? (ON_LIGHT[c.toLowerCase()] ?? c) : c);
    const units = [...new Set(series.map((s) => s.unit))].slice(0, 2);
    const fmtX = (v: number) => (xLabel === 'sim' ? fmtSimTime(v) : `${v.toFixed(0)} s`);
    c.setOption(
      {
        animation: false,
        backgroundColor: 'transparent',
        textStyle: { fontFamily: 'Inter', color: k.text },
        grid: { left: 56, right: units.length > 1 ? 56 : 20, top: 34, bottom: zoom ? 56 : 28 },
        legend: { top: 0, textStyle: { color: k.legend, fontSize: 11 }, itemHeight: 8 },
        tooltip: {
          trigger: 'axis',
          backgroundColor: k.tipBg,
          borderColor: k.tipLine,
          textStyle: { color: k.tipText, fontSize: 12 },
          valueFormatter: (v: unknown) => (typeof v === 'number' ? v.toFixed(2) : String(v)),
          axisPointer: { label: { formatter: (p: { value: unknown }) => fmtX(Number(p.value)) } },
        },
        xAxis: {
          type: 'value',
          scale: true,
          axisLabel: { formatter: fmtX, color: k.axis, fontSize: 10 },
          splitLine: { lineStyle: { color: k.grid } },
          axisLine: { lineStyle: { color: k.axisLine } },
        },
        yAxis: units.map((u, i) => ({
          type: 'value',
          name: u,
          nameTextStyle: { color: k.text, fontSize: 10 },
          position: i === 0 ? 'left' : 'right',
          scale: true,
          axisLabel: { color: k.axis, fontSize: 10 },
          splitLine: { show: i === 0, lineStyle: { color: k.grid } },
        })),
        dataZoom: zoom ? [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 8, borderColor: k.axisLine, textStyle: { color: k.axis } }] : [],
        series: series.map((s, i) => ({
          name: `${s.name} (${s.unit})`,
          type: 'line',
          showSymbol: false,
          sampling: 'lttb',
          yAxisIndex: Math.max(0, units.indexOf(s.unit)),
          lineStyle: { width: 1.6, color: ink(s.color) },
          itemStyle: { color: ink(s.color) },
          data: s.data,
          markLine:
            i === 0
              ? {
                  symbol: 'none',
                  silent: true,
                  label: { color: k.legend, fontSize: 10, formatter: '{b}' },
                  data: [
                    ...markers.map((m) => ({ xAxis: m.t, name: m.label, lineStyle: { color: ink(m.color), type: 'dashed', width: 1 } })),
                    ...limits.filter((l) => l.unit === s.unit).map((l) => ({ yAxis: l.value, name: l.label, lineStyle: { color: '#ef4444', type: 'dotted' } })),
                  ],
                }
              : undefined,
        })),
      },
      { notMerge: true },
    );
  }, [series, markers, limits, zoom, xLabel, theme]);

  return (
    <div className="relative" style={{ height }}>
      <div ref={el} className="absolute inset-0" role="img" aria-label={`Trend chart: ${series.map((s) => s.name).join(', ')}`} />
      {series.every((s) => s.data.length === 0) && (
        <div className="absolute inset-0 flex items-center justify-center text-[13px] text-muted">Collecting data…</div>
      )}
    </div>
  );
}
