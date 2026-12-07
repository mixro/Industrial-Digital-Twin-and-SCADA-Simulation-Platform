import { Card, PageHeader } from '@/components/common/ui';
import { MimicCanvas, MimicLegend } from '@/components/process-mimic/MimicCanvas';
import { PlantMimic } from '@/components/process-mimic/PlantMimic';
import { BreakerControls } from '@/components/faceplates/Faceplates';
import { DepartmentAlarms, MeasurementGrid, MiniTrend, TwoCol } from '@/features/DepartmentKit';

export default function ElectricalPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Electrical Power & Distribution" subtitle="11 / 0.4 kV, 250 kVA transformer, 400 V 3-phase 50 Hz main bus. Balanced-load model, not a protection study." />
      <TwoCol>
        <Card title="Single-line diagram">
          <MimicCanvas view={[10, 20, 360, 420]} label="Electrical single-line diagram" height="420px">
            <PlantMimic />
          </MimicCanvas>
          <div className="mt-2">
            <MimicLegend />
          </div>
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="Main incomer CB-01">
            <BreakerControls />
          </Card>
          <Card title="Bus measurements">
            <MeasurementGrid
              tags={[
                { tag: 'BUS01_VLL', warnBelow: 360, alarmAbove: 440 },
                'BUS01_VLN',
                'BUS01_I',
                'BUS01_FREQ',
                'BUS01_P',
                'BUS01_Q',
                'BUS01_S',
                'BUS01_PF',
                'BUS01_ENERGY',
                { tag: 'TX01_LOAD', warnAbove: 90, alarmAbove: 100 },
                { tag: 'TX01_THERMAL', warnAbove: 90, alarmAbove: 100 },
                { tag: 'BUS01_UNBAL', alarmAbove: 3 },
              ]}
            />
          </Card>
        </div>
      </TwoCol>
      <TwoCol>
        <MiniTrend title="Bus voltage and active power" tags={['BUS01_VLL', 'BUS01_P']} />
        <MiniTrend title="Transformer loading and thermal state" tags={['TX01_LOAD', 'TX01_THERMAL']} />
      </TwoCol>
      <DepartmentAlarms dept="electrical" />
    </div>
  );
}
