import { useEquipment } from '@/store/plantStore';
import { Card, PageHeader } from '@/components/common/ui';
import { StatusBadge } from '@/components/status/StatusBadge';
import { DriveControls, PumpControls } from '@/components/faceplates/Faceplates';
import { DepartmentAlarms, MeasurementGrid, MiniTrend, TwoCol } from '@/features/DepartmentKit';
import { M101, M201 } from '@sim/plant/config';

function Header({ id, title, spec }: { id: string; title: string; spec: string }) {
  const eq = useEquipment(id);
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <div className="text-base font-semibold">
          {id} · {title}
        </div>
        <div className="text-xs text-muted">{spec}</div>
      </div>
      <StatusBadge state={eq?.state} />
    </div>
  );
}

export default function MotorsPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Motor Control & Electric Drives" subtitle="Reduced-order induction motor models: Kloss torque curve, shaft inertia, I²t thermal overload relay." />
      <Card>
        <Header id="M-101" title="Conveyor drive motor via VFD-101" spec={`${M101.ratedKw} kW · ${M101.ratedVoltage} V · ${M101.ratedCurrent} A · ${M101.poles}-pole · ${M101.ratedRpm} rpm · remote / auto`} />
        <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
          <MeasurementGrid
            min={140}
            tags={[
              'M101_SPEED',
              'M101_SYNC',
              'VFD101_FOUT',
              'M101_VOLTAGE',
              { tag: 'M101_CURRENT', warnAbove: M101.ratedCurrent, alarmAbove: M101.ratedCurrent * M101.overloadPickupPu },
              'M101_TORQUE',
              'M101_PIN',
              'M101_PMECH',
              'M101_PF',
              { tag: 'M101_LOAD', warnAbove: 100 },
              'M101_TEMP',
              { tag: 'M101_THERMAL', warnAbove: 85, alarmAbove: 100 },
              { tag: 'M101_VIB', warnAbove: 4.5, alarmAbove: 7.1 },
            ]}
          />
          <div className="rounded-md border border-line bg-panel-2 p-3">
            <DriveControls />
          </div>
        </div>
      </Card>
      <TwoCol>
        <MiniTrend title="M-101 current and speed" tags={['M101_CURRENT', 'M101_SPEED']} />
        <MiniTrend title="M-101 thermal state and load" tags={['M101_THERMAL', 'M101_LOAD']} />
      </TwoCol>
      <Card>
        <Header id="M-201" title="Transfer pump motor, direct-on-line" spec={`${M201.ratedKw} kW · ${M201.ratedVoltage} V · ${M201.ratedCurrent} A · ${M201.poles}-pole · ${M201.ratedRpm} rpm`} />
        <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
          <MeasurementGrid
            min={140}
            tags={['M201_SPEED', { tag: 'M201_CURRENT', warnAbove: M201.ratedCurrent }, 'M201_PIN', 'M201_PF', 'M201_TEMP', { tag: 'M201_THERMAL', warnAbove: 85, alarmAbove: 100 }, { tag: 'M201_VIB', alarmAbove: 7.1 }]}
          />
          <div className="rounded-md border border-line bg-panel-2 p-3">
            <PumpControls />
            <p className="mt-3 text-[11px] text-faint">A DOL start draws about 4 to 5 times rated current for a few seconds. Watch the current trend.</p>
          </div>
        </div>
      </Card>
      <DepartmentAlarms dept="motors" />
    </div>
  );
}
