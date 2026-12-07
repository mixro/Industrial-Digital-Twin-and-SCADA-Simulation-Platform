import { Card, PageHeader } from '@/components/common/ui';
import { MimicCanvas, MimicLegend } from '@/components/process-mimic/MimicCanvas';
import { PlantMimic } from '@/components/process-mimic/PlantMimic';
import { AuxDriveControls, TemperatureControlFaceplate } from '@/components/faceplates/Faceplates';
import { DepartmentAlarms, MeasurementGrid, MiniTrend, TwoCol } from '@/features/DepartmentKit';
import { useMeasurement } from '@/store/plantStore';
import { fmtMeasurement } from '@/utils/format';

/** Heat balance of TK-301 as a small stacked readout: what goes in, what comes out. */
function HeatBalance() {
  const rows: [string, string, string][] = [
    ['Heater H-301', 'H301_POWER', '+'],
    ['Process heat (AG-301 running)', 'TK301_QPROC', '+'],
    ['Jacket cooling', 'TK301_QCOOL', '−'],
    ['Loss to ambient', 'TK301_QLOSS', '−'],
  ];
  return (
    <div className="flex flex-col gap-1 text-xs">
      {rows.map(([label, tag, sign]) => (
        <HeatRow key={tag} label={label} tag={tag} sign={sign} />
      ))}
      <div className="mt-1 border-t border-line pt-1">
        <HeatRow label="Net rate of change" tag="TK301_RATE" sign="" />
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-faint">C · dT/dt = Q heater + Q process − Q cooling − Q loss, C = 600 kJ/K (reduced for training).</p>
    </div>
  );
}

function HeatRow({ label, tag, sign }: { label: string; tag: string; sign: string }) {
  const m = useMeasurement(tag);
  return (
    <div className="flex justify-between">
      <span className="text-muted">
        {sign} {label}
      </span>
      <span className="font-mono">
        {fmtMeasurement(m)} {m?.unit}
      </span>
    </div>
  );
}

export default function ThermalPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Thermal & Process Control"
        subtitle="TK-301 is a jacketed vessel held at its setpoint by TIC-301. The running process releases heat, so in normal operation the loop cools; the heater only works when the process is stopped."
      />
      <Card title="Thermal process mimic">
        <MimicCanvas view={[355, 625, 830, 300]} label="Thermal process mimic">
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
              { tag: 'TT301_TEMP', warnAbove: 70, alarmAbove: 80 },
              'TK301_TEMP_TRUE',
              'TIC301_SP',
              'TIC301_OUT',
              'TCV301_POS',
              'H301_POWER',
              'TK301_RATE',
              'TK301_QCOOL',
              'FT401_FLOW',
              { tag: 'TT401_SUPPLY', warnAbove: 32 },
            ]}
          />
        </Card>
        <Card title="Temperature control TIC-301">
          <TemperatureControlFaceplate />
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="Agitator AG-301">
            <AuxDriveControls id="AG-301" />
            <ul className="mt-3 list-disc pl-4 text-[11px] leading-relaxed text-faint">
              <li>Start permissive: TK-301 below 70 °C and cooling water flowing.</li>
              <li>TSHH-301 at 80 °C stops the agitator and locks out the heater until the vessel is below 70 °C.</li>
            </ul>
          </Card>
          <Card title="Heat balance">
            <HeatBalance />
          </Card>
        </div>
      </div>
      <TwoCol>
        <MiniTrend title="Temperature and setpoint" tags={['TT301_TEMP', 'TIC301_SP', 'TK301_TEMP_TRUE']} />
        <MiniTrend title="Controller output, valve and heater" tags={['TIC301_OUT', 'TCV301_POS', 'H301_PCT']} />
      </TwoCol>
      <DepartmentAlarms dept="thermal" />
    </div>
  );
}
