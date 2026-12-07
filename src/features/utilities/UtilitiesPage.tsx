import { Card, PageHeader } from '@/components/common/ui';
import { MimicCanvas, MimicLegend } from '@/components/process-mimic/MimicCanvas';
import { PlantMimic } from '@/components/process-mimic/PlantMimic';
import { AuxDriveControls, GeneratorControls, UtilitySupplyControls } from '@/components/faceplates/Faceplates';
import { DepartmentAlarms, MeasurementGrid, MiniTrend, TwoCol } from '@/features/DepartmentKit';

export default function UtilitiesPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Utilities"
        subtitle="Standby power, compressed air and cooling water. Every other department depends on these: the diverter needs air, the vessel and compressor need cooling water, and the whole plant needs the bus."
      />
      <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
        <Card title="Standby supply">
          <MimicCanvas view={[20, 640, 320, 270]} label="Standby supply mimic">
            <PlantMimic />
          </MimicCanvas>
        </Card>
        <Card title="Cooling water and compressed air">
          <MimicCanvas view={[780, 625, 405, 295]} label="Utilities mimic">
            <PlantMimic />
          </MimicCanvas>
        </Card>
      </div>
      <MimicLegend />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Generator G-01 and ATS-01">
          <UtilitySupplyControls />
          <div className="my-3 border-t border-line" />
          <GeneratorControls />
          <div className="mt-3">
            <MeasurementGrid min={130} tags={['G01_KW', { tag: 'G01_LOAD', warnAbove: 100 }, 'G01_VLL', 'G01_FREQ', { tag: 'G01_FUEL', warnBelow: 20 }]} />
          </div>
        </Card>
        <Card title="Compressed air C-401 / R-401">
          <AuxDriveControls id="C-401" />
          <div className="mt-3">
            <MeasurementGrid min={130} tags={[{ tag: 'PT401_PRESS', warnBelow: 5.5 }, 'FT401_AIR', 'C401_KW']} />
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-faint">Loads below 6.5 bar g, unloads above 7.5 bar g. DV-101 cannot stroke below 4.0 bar g. Without cooling water the compressor trips on discharge temperature after about a minute loaded.</p>
        </Card>
        <Card title="Cooling water P-401 / CT-401">
          <div className="flex flex-col gap-2">
            <div className="text-xs text-muted">Pump P-401</div>
            <AuxDriveControls id="P-401" />
            <div className="text-xs text-muted">Tower fan CT-401</div>
            <AuxDriveControls id="CT-401" />
          </div>
          <div className="mt-3">
            <MeasurementGrid min={130} tags={[{ tag: 'FT401_FLOW', warnBelow: 10 }, { tag: 'TT401_SUPPLY', warnAbove: 32 }, 'TT402_RETURN', 'CW_DUTY']} />
          </div>
        </Card>
      </div>
      <TwoCol>
        <MiniTrend title="Air receiver pressure" tags={['PT401_PRESS']} />
        <MiniTrend title="Cooling water temperatures" tags={['TT401_SUPPLY', 'TT402_RETURN']} />
      </TwoCol>
      <DepartmentAlarms dept="utilities" />
    </div>
  );
}
