import { useMemo, useState } from 'react';
import { usePlant } from '@/store/plantStore';
import { Card, PageHeader, Pill } from '@/components/common/ui';
import { StatusBadge, QualityBadge } from '@/components/status/StatusBadge';
import { TAG_DEFS } from '@sim/plant/tags';
import { fmtMeasurement, fmtNum } from '@/utils/format';
import { LevelControlFaceplate } from '@/components/faceplates/Faceplates';
import { MiniTrend } from '@/features/DepartmentKit';

/** Interlocks and permissives implemented in the engine (sim/engine/engine.ts). Shown here with live status. */
const INTERLOCKS: { id: string; text: string; acts: string; tag: string; active: (v: number | boolean) => boolean }[] = [
  { id: 'IL-201A', text: 'T-201 below 10 % blocks P-201 start (dry-run permissive)', acts: 'P-201 start', tag: 'LT201_LEVEL', active: (v) => Number(v) < 10 },
  { id: 'IL-201B', text: 'No suction for 3 s stops P-201 (dry-run protection)', acts: 'P-201 stop', tag: 'LT201_LEVEL', active: (v) => Number(v) < 1 },
  { id: 'IL-202', text: 'LSHH-202 (T-202 ≥ 95 %) stops P-201', acts: 'P-201 stop', tag: 'LSHH202', active: (v) => v === true },
  { id: 'IL-203', text: 'T-202 at or above 90 % blocks P-201 start', acts: 'P-201 start', tag: 'T202_LEVEL_TRUE', active: (v) => Number(v) >= 90 },
  { id: 'IL-101', text: 'MCC-01 de-energized blocks M-101 and M-201 start', acts: 'M-101, M-201 start', tag: 'CB01_CLOSED', active: (v) => v === false },
  { id: 'IL-102', text: 'Line E-stop latched blocks M-101 start', acts: 'M-101 start', tag: 'CV101_ESTOP', active: (v) => v === true },
  { id: 'IL-103', text: 'M-101 tripped: reset only below 60 % thermal state', acts: 'M-101 reset', tag: 'M101_TRIP', active: (v) => v === true },
  { id: 'IL-001', text: 'CB-01 close needs incoming supply and no bus fault', acts: 'CB-01 close', tag: 'GRID01_FREQ', active: (v) => Number(v) === 0 },
];

export default function InstrumentationPage() {
  const snap = usePlant((s) => s.snapshot);
  const [io, setIo] = useState<'all' | 'AI' | 'AO' | 'DI' | 'DO'>('all');
  const rows = useMemo(() => TAG_DEFS.filter((t) => io === 'all' || t.io === io), [io]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Instrumentation & Automation" subtitle="The virtual PLC runs inside the simulation engine: interlocks, permissives and control loops every 100 ms scan." />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Virtual PLC-01">
          <div className="flex flex-col gap-2 text-[13px]">
            <div className="flex items-center gap-2">
              <StatusBadge state={snap?.equipment['PLC-01']?.state} /> <span className="text-muted">Scan 100 ms · source SIMULATION</span>
            </div>
            <div className="text-muted">
              SCADA link: <b className={snap?.plcOnline ? 'text-run' : 'text-comms'}>{snap?.plcOnline ? 'Online' : 'Communication lost'}</b>
            </div>
            <div className="text-muted">Tags published: {TAG_DEFS.length}</div>
          </div>
        </Card>
        <Card title="Control loop LIC-202">
          <div className="mb-3 text-xs text-muted">
            PV LT-202 <b className="font-mono text-ink">{fmtMeasurement(snap?.values.LT202_LEVEL)} %</b> · SP <b className="font-mono text-ink">{fmtMeasurement(snap?.values.LIC202_SP)} %</b> · OUT{' '}
            <b className="font-mono text-ink">{fmtMeasurement(snap?.values.LIC202_OUT)} %</b> → XV-201
          </div>
          <LevelControlFaceplate />
        </Card>
        <MiniTrend title="LIC-202: PV, SP and output" tags={['LT202_LEVEL', 'LIC202_SP', 'LIC202_OUT']} />
      </div>
      <Card title="Interlocks and permissives">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="px-2 py-1.5 font-medium">ID</th>
                <th className="font-medium">Condition</th>
                <th className="font-medium">Acts on</th>
                <th className="font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {INTERLOCKS.map((il) => {
                const v = snap?.values[il.tag]?.value;
                const on = v !== undefined && il.active(v);
                return (
                  <tr key={il.id} className="border-t border-line-soft">
                    <td className="px-2 py-1.5 font-mono">{il.id}</td>
                    <td>{il.text}</td>
                    <td className="text-muted">{il.acts}</td>
                    <td className="font-semibold" style={{ color: on ? 'var(--color-warn)' : 'var(--color-run)' }}>
                      {on ? '▲ ACTIVE' : '● Healthy'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card
        title="Signal / IO list"
        actions={(['all', 'AI', 'AO', 'DI', 'DO'] as const).map((k) => (
          <Pill key={k} active={io === k} onClick={() => setIo(k)}>
            {k === 'all' ? 'All' : k}
          </Pill>
        ))}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="px-2 py-1.5 font-medium">Tag</th>
                <th className="font-medium">IO</th>
                <th className="font-medium">Equipment</th>
                <th className="font-medium">Description</th>
                <th className="font-medium">Range</th>
                <th className="font-medium">Raw</th>
                <th className="font-medium">Scaled value</th>
                <th className="font-medium">Kind</th>
                <th className="font-medium">Quality</th>
                <th className="font-medium">Source</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const m = snap?.values[t.tag];
                const num = typeof m?.value === 'number' ? m.value : NaN;
                const raw = t.signal === 'analog' ? `${fmtNum(4 + (16 * (num - t.min)) / (t.max - t.min), 2)} mA` : m?.value ? '24 V' : '0 V';
                return (
                  <tr key={t.tag} className="border-t border-line-soft">
                    <td className="px-2 py-1 font-mono">{t.tag}</td>
                    <td>{t.io}</td>
                    <td className="font-mono">{t.equipmentId}</td>
                    <td>{t.description}</td>
                    <td className="font-mono text-muted">{t.signal === 'analog' ? `${t.min}–${t.max} ${t.unit}` : 'ON/OFF'}</td>
                    <td className="font-mono text-muted">{t.kind === 'measured' ? raw : ''}</td>
                    <td className="font-mono">
                      {fmtMeasurement(m)} {t.unit}
                    </td>
                    <td className="text-muted">{t.kind}</td>
                    <td>
                      <QualityBadge quality={m?.quality} />
                    </td>
                    <td className="text-muted">{m?.source ?? ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
