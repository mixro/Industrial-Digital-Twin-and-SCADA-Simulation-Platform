import { Link } from 'react-router-dom';
import type { DepartmentId } from '@/types/contracts';
import { usePlant } from '@/store/plantStore';
import { Card, PageHeader } from '@/components/common/ui';
import { AlarmTable, EventTimeline } from '@/components/alarms/AlarmTable';
import { MimicCanvas } from '@/components/process-mimic/MimicCanvas';
import { PlantMimic, PLANT_VIEW } from '@/components/process-mimic/PlantMimic';
import { DEPT_LABEL, DEPT_PATH } from '@/app/router/routes';
import { fmtNum } from '@/utils/format';
import { stateVisual } from '@/utils/stateVisual';
import { EQUIPMENT } from '@sim/plant/config';

function Kpi({ label, value, unit, sub, tone }: { label: string; value: string; unit?: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-line bg-panel px-4 py-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="tabular mt-1 font-mono text-2xl font-semibold" style={{ color: tone ?? '#e6edf3' }}>
        {value} {unit && <span className="text-xs font-normal text-muted">{unit}</span>}
      </div>
      {sub && <div className="mt-0.5 text-[11px] text-faint">{sub}</div>}
    </div>
  );
}

const DEPTS: DepartmentId[] = ['electrical', 'motors', 'fluid', 'production', 'thermal', 'utilities', 'instrumentation'];

function DepartmentCard({ dept }: { dept: DepartmentId }) {
  const snap = usePlant((s) => s.snapshot);
  const ids = EQUIPMENT.filter((e) => e.department === dept).map((e) => e.id);
  const kinds = ids.map((id) => stateVisual(snap?.equipment[id]?.state).kind);
  const alarms = (snap?.alarms ?? []).filter((a) => a.department === dept && a.state.startsWith('ACTIVE'));
  const modelled = ids.length > 0;
  const status = !modelled ? 'Phase 5' : kinds.includes('fault') || alarms.some((a) => a.priority === 'Critical' || a.priority === 'High') ? 'Fault' : kinds.includes('warning') || alarms.length ? 'Warning' : kinds.includes('unknown') ? 'Unknown' : 'Normal';
  const color = { Fault: '#ef4444', Warning: '#f59e0b', Normal: '#22c55e', Unknown: '#d946ef', 'Phase 5': '#8b97a6' }[status];
  const glyph = { Fault: '✕', Warning: '▲', Normal: '●', Unknown: '?', 'Phase 5': '○' }[status];
  return (
    <Link to={DEPT_PATH[dept]} className="flex flex-col gap-1 rounded-lg border border-line bg-panel px-4 py-3 hover:border-line-2">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-semibold">{DEPT_LABEL[dept]}</span>
        <span className="text-[11px] font-bold" style={{ color }}>
          {glyph} {status}
        </span>
      </div>
      <div className="text-xs text-muted">{modelled ? `${ids.length} items · ${alarms.length} active alarms` : 'Model arrives in Phase 5'}</div>
    </Link>
  );
}

export default function OverviewPage() {
  const snap = usePlant((s) => s.snapshot);
  const k = snap?.kpis;
  const alarms = (snap?.alarms ?? []).filter((a) => a.state !== 'CLEARED_ACK');
  const busOk = snap?.equipment['BUS-01']?.energized;
  const plantStatus = !snap ? 'Connecting' : !busOk ? 'Power lost' : (k?.faulted ?? 0) > 0 ? 'Running with faults' : 'Running';
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Plant Overview"
        subtitle={
          <>
            Plant status: <b style={{ color: plantStatus === 'Running' ? '#22c55e' : '#ef4444' }}>{plantStatus}</b> · Operating mode SIMULATION
          </>
        }
      />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
        <Kpi label="Plant demand" value={fmtNum(k?.demandKw ?? NaN, 1)} unit="kW" sub={`PF ${fmtNum(Number(snap?.values.BUS01_PF?.value ?? NaN), 2)} · ${fmtNum(Number(snap?.values.BUS01_S?.value ?? NaN), 0)} kVA`} />
        <Kpi label="Energy since start" value={fmtNum(k?.energyKwh ?? NaN, 1)} unit="kWh" sub="Integrated from kW" />
        <Kpi label="Production rate" value={fmtNum(k?.productionRate ?? NaN, 0)} unit="u/h" sub="PE-102 counts, last 60 s" tone={k && k.productionRate === 0 ? '#f59e0b' : undefined} />
        <Kpi label="Good units produced" value={fmtNum(k?.produced ?? NaN, 0)} sub={`${k?.rejected ?? 0} rejected by DV-101`} />
        <Kpi label="Equipment running" value={`${k?.running ?? 0} / ${k?.equipmentTotal ?? 0}`} sub={`${k?.stopped ?? 0} stopped · ${k?.faulted ?? 0} faulted · ${k?.unavailable ?? 0} unavailable`} tone={k?.faulted ? '#f59e0b' : undefined} />
        <Kpi label="Active alarms" value={String(alarms.filter((a) => a.state.startsWith('ACTIVE')).length)} sub={`${alarms.filter((a) => a.state.endsWith('UNACK')).length} unacknowledged`} tone={alarms.length ? '#ff8a3d' : '#22c55e'} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card title="Plant process map" actions={<Link to="/twin" className="text-xs text-link hover:underline">Open digital twin →</Link>}>
          <MimicCanvas view={PLANT_VIEW} label="Plant process map">
            <PlantMimic />
          </MimicCanvas>
        </Card>
        <Card title="Recent events" actions={<Link to="/alarms" className="text-xs text-link hover:underline">All events →</Link>}>
          <EventTimeline events={snap?.events ?? []} limit={14} />
        </Card>
      </div>
      <Card title="Active alarms" actions={<Link to="/alarms" className="text-xs text-link hover:underline">Alarm page →</Link>}>
        <AlarmTable alarms={alarms.slice(0, 6)} compact />
      </Card>
      <div>
        <h2 className="mb-2 text-[15px] font-semibold">Departments</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-3">
          {DEPTS.map((d) => (
            <DepartmentCard key={d} dept={d} />
          ))}
        </div>
      </div>
    </div>
  );
}
