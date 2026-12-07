import { useMemo, type ReactNode } from 'react';
import type { DepartmentId } from '@/types/contracts';
import { usePlant } from '@/store/plantStore';
import { Card } from '@/components/common/ui';
import { AlarmTable } from '@/components/alarms/AlarmTable';
import { TrendChart } from '@/components/charts/TrendChart';
import { useTrendSeries } from '@/hooks/useTrend';
import { MeasurementCard } from '@/components/measurement/MeasurementCard';

export function DepartmentAlarms({ dept }: { dept: DepartmentId }) {
  const alarms = usePlant((s) => s.snapshot?.alarms);
  const list = useMemo(() => (alarms ?? []).filter((a) => a.department === dept && a.state !== 'CLEARED_ACK'), [alarms, dept]);
  return (
    <Card title="Department alarms">
      <AlarmTable alarms={list} compact />
    </Card>
  );
}

export function MiniTrend({ title, tags, windowSec = 300 }: { title: string; tags: string[]; windowSec?: number }) {
  const key = tags.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stable = useMemo(() => tags, [key]);
  const { series, markers } = useTrendSeries(stable, windowSec);
  return (
    <Card title={title}>
      <TrendChart series={series} markers={markers} height={220} />
    </Card>
  );
}

export function MeasurementGrid({ tags, min = 150 }: { tags: (string | { tag: string; label?: string; warnAbove?: number; alarmAbove?: number; warnBelow?: number })[]; min?: number }) {
  return (
    <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))` }}>
      {tags.map((t) => (typeof t === 'string' ? <MeasurementCard key={t} tag={t} /> : <MeasurementCard key={t.tag} {...t} />))}
    </div>
  );
}

export function TwoCol({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 xl:grid-cols-2">{children}</div>;
}
