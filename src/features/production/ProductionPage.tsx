import { Card, PageHeader } from '@/components/common/ui';
import { MimicCanvas, MimicLegend } from '@/components/process-mimic/MimicCanvas';
import { PlantMimic } from '@/components/process-mimic/PlantMimic';
import { DriveControls, LineControls } from '@/components/faceplates/Faceplates';
import { DepartmentAlarms, MeasurementGrid, MiniTrend, TwoCol } from '@/features/DepartmentKit';

export default function ProductionPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Manufacturing & Material Handling" subtitle="Products move only when CV-101 moves. Counts come from PE-102 detections, rejects from DV-101 diversions." />
      <Card title="Line 1">
        <MimicCanvas view={[355, 14, 830, 210]} label="Production line mimic">
          <PlantMimic />
        </MimicCanvas>
        <div className="mt-2">
          <MimicLegend />
        </div>
      </Card>
      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <Card title="Production">
          <MeasurementGrid tags={['CV101_SPEED', 'CV101_RATE', 'CV101_PRODUCED', 'CV101_REJECTED', 'CV101_ONBELT', 'CV101_UTIL', 'CV101_DOWNTIME', 'M101_SPEED', 'M101_CURRENT', 'PE101', 'PE102']} />
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="Line controls">
            <LineControls />
          </Card>
          <Card title="Conveyor drive">
            <DriveControls />
          </Card>
        </div>
      </div>
      <TwoCol>
        <MiniTrend title="Production rate" tags={['CV101_RATE']} />
        <MiniTrend title="Belt speed and drive current" tags={['CV101_SPEED', 'M101_CURRENT']} />
      </TwoCol>
      <DepartmentAlarms dept="production" />
    </div>
  );
}
