import { Card, PageHeader } from '@/components/common/ui';
import { MimicCanvas, MimicLegend } from '@/components/process-mimic/MimicCanvas';
import { PlantMimic } from '@/components/process-mimic/PlantMimic';
import { LevelControlFaceplate, PumpControls } from '@/components/faceplates/Faceplates';
import { DepartmentAlarms, MeasurementGrid, MiniTrend, TwoCol } from '@/features/DepartmentKit';

export default function FluidPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Water, Pumping & Fluid Systems" subtitle="P-201 transfers water from T-201 to T-202. Flow is the intersection of the pump curve and the system curve." />
      <Card title="Water transfer mimic">
        <MimicCanvas view={[355, 240, 830, 380]} label="Water transfer mimic">
          <PlantMimic />
        </MimicCanvas>
        <div className="mt-2">
          <MimicLegend />
        </div>
      </Card>
      <div className="grid gap-4 xl:grid-cols-[1fr_340px_340px]">
        <Card title="Measurements">
          <MeasurementGrid
            tags={[
              { tag: 'LT201_LEVEL', warnBelow: 15 },
              { tag: 'LT202_LEVEL', warnAbove: 85 },
              'T202_LEVEL_TRUE',
              { tag: 'FT201_FLOW', warnBelow: 3 },
              'FT202_FLOW',
              { tag: 'PT201_PRESS', alarmAbove: 3.0 },
              'P201_HEAD',
              'P201_POWER',
              'M201_SPEED',
              'M201_CURRENT',
              'XV201_POS',
              'LIC202_OUT',
            ]}
          />
        </Card>
        <Card title="Pump P-201">
          <PumpControls />
          <ul className="mt-3 list-disc pl-4 text-[11px] leading-relaxed text-faint">
            <li>Start permissive: T-201 ≥ 10 % (dry-run protection), T-202 &lt; 90 %, MCC energized.</li>
            <li>Trips: no suction for 3 s, LSHH-202 at 95 %.</li>
          </ul>
        </Card>
        <Card title="Level control LIC-202">
          <LevelControlFaceplate />
        </Card>
      </div>
      <TwoCol>
        <MiniTrend title="Tank levels" tags={['LT201_LEVEL', 'LT202_LEVEL', 'T202_LEVEL_TRUE']} />
        <MiniTrend title="Flow and discharge pressure" tags={['FT201_FLOW', 'PT201_PRESS']} />
      </TwoCol>
      <DepartmentAlarms dept="fluid" />
    </div>
  );
}
