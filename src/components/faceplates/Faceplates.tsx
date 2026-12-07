import { useEquipment, useMeasurement, usePermissions, usePlant } from '@/store/plantStore';
import { CommandButton } from '@/components/common/CommandButton';
import { SetpointInput, Button } from '@/components/common/ui';
import { StatusBadge } from '@/components/status/StatusBadge';
import { VFD101 } from '@sim/plant/config';

/** Start / stop / reset and frequency reference for the conveyor drive (VFD-101 + M-101). */
export function DriveControls() {
  const perm = usePermissions();
  const m = useEquipment('M-101');
  const fref = useMeasurement('VFD101_FREF');
  const send = usePlant((s) => s.send);
  const st = m?.state;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <CommandButton target="M-101" type="START" tone="go" disabled={!perm.operate || st === 'RUNNING' || st === 'STARTING'}>
          Start
        </CommandButton>
        <CommandButton target="M-101" type="STOP" tone="stop" disabled={!perm.operate || !(st === 'RUNNING' || st === 'STARTING')}>
          Stop
        </CommandButton>
        <CommandButton target="M-101" type="RESET" tone="warn" disabled={!perm.operate || !(st === 'TRIPPED' || st === 'FAULTED')}>
          Reset
        </CommandButton>
      </div>
      <SetpointInput
        label="VFD frequency reference"
        value={Number(fref?.value ?? 50)}
        min={VFD101.minFreq}
        max={VFD101.maxFreq}
        unit="Hz"
        disabled={!perm.operate}
        onApply={(v) => void send('VFD-101', 'SET_SPEED', v)}
      />
      <p className="text-[11px] leading-relaxed text-faint">
        Ramp {VFD101.accelTime} s to 50 Hz, stall prevention above {VFD101.currentLimitPu * 100} % rated current. Speed follows Ns = 120 f / P minus slip.
      </p>
    </div>
  );
}

export function PumpControls() {
  const perm = usePermissions();
  const m = useEquipment('M-201');
  const st = m?.state;
  return (
    <div className="flex flex-wrap gap-2">
      <CommandButton target="P-201" type="START" tone="go" disabled={!perm.operate || st === 'RUNNING' || st === 'STARTING'}>
        Start pump
      </CommandButton>
      <CommandButton target="P-201" type="STOP" tone="stop" disabled={!perm.operate || !(st === 'RUNNING' || st === 'STARTING')}>
        Stop pump
      </CommandButton>
      <CommandButton target="M-201" type="RESET" tone="warn" disabled={!perm.operate || st !== 'TRIPPED'}>
        Reset
      </CommandButton>
    </div>
  );
}

export function BreakerControls() {
  const perm = usePermissions();
  const cb = useEquipment('CB-01');
  const st = cb?.state;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <StatusBadge state={st} breaker />
      </div>
      <div className="flex flex-wrap gap-2">
        <CommandButton
          target="CB-01"
          type="OPEN"
          tone="danger"
          disabled={!perm.operate || st !== 'CLOSED'}
          confirm={{ title: 'Open main breaker CB-01?', body: 'This de-energizes the main bus. Every motor, pump and the production line will stop.' }}
        >
          Open breaker
        </CommandButton>
        <CommandButton
          target="CB-01"
          type="CLOSE"
          tone="go"
          disabled={!perm.operate || st !== 'OPEN'}
          confirm={{ title: 'Close main breaker CB-01?', body: 'This re-energizes the main bus. Motors stay stopped until they are started again.' }}
        >
          Close breaker
        </CommandButton>
        <CommandButton target="CB-01" type="RESET" tone="warn" disabled={!perm.operate || st !== 'TRIPPED'}>
          Reset trip
        </CommandButton>
      </div>
    </div>
  );
}

export function LevelControlFaceplate() {
  const perm = usePermissions();
  const lic = useEquipment('LIC-202');
  const sp = useMeasurement('LIC202_SP');
  const pos = useMeasurement('XV201_POS');
  const send = usePlant((s) => s.send);
  const auto = lic?.mode === 'AUTO';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge state={lic?.state} />
        <CommandButton target="LIC-202" type="SET_MODE" value={auto ? 'MANUAL' : 'AUTO'} size="sm" disabled={!perm.operate}>
          Switch to {auto ? 'MANUAL' : 'AUTO'}
        </CommandButton>
      </div>
      <SetpointInput label="T-202 level setpoint" value={Number(sp?.value ?? 60)} min={20} max={85} unit="%" disabled={!perm.operate} onApply={(v) => void send('LIC-202', 'SET_LEVEL_SETPOINT', v)} />
      <SetpointInput
        label={`XV-201 position${auto ? ' (MANUAL only)' : ''}`}
        value={Number(pos?.value ?? 0)}
        min={0}
        max={100}
        unit="%"
        disabled={!perm.operate || auto}
        onApply={(v) => void send('XV-201', 'SET_VALVE_POSITION', v)}
      />
    </div>
  );
}

export function LineControls() {
  const perm = usePermissions();
  const cv = useEquipment('CV-101');
  const dv = useEquipment('DV-101');
  const send = usePlant((s) => s.send);
  const estop = cv?.state === 'E-STOP';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <CommandButton target="CV-101" type="START" tone="go" disabled={!perm.operate || estop}>
          Start line
        </CommandButton>
        <CommandButton target="CV-101" type="STOP" tone="stop" disabled={!perm.operate}>
          Stop line
        </CommandButton>
        <CommandButton target="CV-101" type="ESTOP" tone="danger" disabled={!perm.operate || estop}>
          E-stop
        </CommandButton>
        <CommandButton target="CV-101" type="RESET" tone="warn" disabled={!perm.operate || !estop}>
          Reset E-stop
        </CommandButton>
      </div>
      <div className="flex flex-wrap gap-2">
        <CommandButton target="DV-101" type="SET_SORTING" value={dv?.state !== 'SORTING'} size="sm" disabled={!perm.operate}>
          {dv?.state === 'SORTING' ? 'Disable sorting' : 'Enable sorting'}
        </CommandButton>
        <CommandButton
          target="CV-101"
          type="RESET_COUNTERS"
          size="sm"
          disabled={!perm.operate}
          confirm={{ title: 'Reset production counters?', body: 'Produced, rejected, utilization and downtime counters go back to zero.' }}
        >
          Reset counters
        </CommandButton>
      </div>
      {perm.engineer && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          Simulated extra mechanical load:
          {[0, 0.2, 0.4].map((v) => (
            <Button key={v} size="sm" onClick={() => void send('M-101', 'SET_LOAD', v)}>
              +{v * 100} %
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Start / stop / reset for a fixed-speed auxiliary drive (agitator, utility pump, compressor, fan). */
export function AuxDriveControls({ id, startLabel = 'Start', stopLabel = 'Stop' }: { id: string; startLabel?: string; stopLabel?: string }) {
  const perm = usePermissions();
  const st = useEquipment(id)?.state;
  const on = st === 'RUNNING' || st === 'STARTING';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge state={st} size="sm" />
      <CommandButton target={id} type="START" tone="go" size="sm" disabled={!perm.operate || on}>
        {startLabel}
      </CommandButton>
      <CommandButton target={id} type="STOP" tone="stop" size="sm" disabled={!perm.operate || !on}>
        {stopLabel}
      </CommandButton>
      <CommandButton target={id} type="RESET" tone="warn" size="sm" disabled={!perm.operate || !(st === 'TRIPPED' || st === 'FAULTED')}>
        Reset
      </CommandButton>
    </div>
  );
}

/** TIC-301 split-range temperature controller. */
export function TemperatureControlFaceplate() {
  const perm = usePermissions();
  const tic = useEquipment('TIC-301');
  const sp = useMeasurement('TIC301_SP');
  const out = useMeasurement('TIC301_OUT');
  const send = usePlant((s) => s.send);
  const auto = tic?.mode === 'AUTO';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge state={tic?.state} />
        <CommandButton target="TIC-301" type="SET_MODE" value={auto ? 'MANUAL' : 'AUTO'} size="sm" disabled={!perm.operate}>
          Switch to {auto ? 'MANUAL' : 'AUTO'}
        </CommandButton>
      </div>
      <SetpointInput label="TK-301 temperature setpoint" value={Number(sp?.value ?? 60)} min={30} max={75} unit="°C" disabled={!perm.operate} onApply={(v) => void send('TIC-301', 'SET_SETPOINT', v)} />
      <SetpointInput
        label={`Controller output${auto ? ' (MANUAL only)' : ''}`}
        value={Number(out?.value ?? 0)}
        min={0}
        max={100}
        unit="%"
        disabled={!perm.operate || auto}
        onApply={(v) => void send('TIC-301', 'SET_OUTPUT', v)}
      />
      <p className="text-[11px] leading-relaxed text-faint">Split range: 0–50 % opens TCV-301 (fully open at 0 %), 50–100 % drives heater H-301. PI, Kp 8 %/K, Ti 200 s.</p>
    </div>
  );
}

/** Standby generator and transfer switch. */
export function GeneratorControls() {
  const perm = usePermissions();
  const g = useEquipment('G-01');
  const ats = useEquipment('ATS-01');
  const fuel = useMeasurement('G01_FUEL');
  const send = usePlant((s) => s.send);
  const st = g?.state;
  const auto = ats?.mode === 'AUTO';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge state={st} />
        <CommandButton target="G-01" type="START" tone="go" size="sm" disabled={!perm.operate || st !== 'STANDBY'}>
          Test run
        </CommandButton>
        <CommandButton target="G-01" type="STOP" tone="stop" size="sm" disabled={!perm.operate || st === 'STANDBY' || st === 'FAILED' || st === 'COOLDOWN'}>
          Stop
        </CommandButton>
        <CommandButton target="G-01" type="RESET" tone="warn" size="sm" disabled={!perm.operate || st !== 'FAILED'}>
          Reset
        </CommandButton>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>
          ATS-01 <b className="text-ink">{ats?.state}</b> · mode {ats?.mode}
        </span>
        <CommandButton
          target="ATS-01"
          type="SET_MODE"
          value={auto ? 'MANUAL' : 'AUTO'}
          size="sm"
          disabled={!perm.operate}
          confirm={auto ? { title: 'Set ATS-01 to MANUAL?', body: 'The generator will no longer start by itself when the utility fails.' } : undefined}
        >
          Set {auto ? 'MANUAL' : 'AUTO'}
        </CommandButton>
      </div>
      <SetpointInput label="Log a fuel delivery (tank level after filling)" value={Math.round(Number(fuel?.value ?? 0))} min={0} max={100} unit="%" disabled={!perm.operate} onApply={(v) => void send('G-01', 'SET_OUTPUT', v)} />
      <p className="text-[11px] leading-relaxed text-faint">
        AUTO: start 2 s after the utility (11 kV, ahead of CB-01) fails. Opening or tripping CB-01 does not start G-01. Then 5 s crank (3 attempts), transfer 2 s after rated output, return to utility after 10 s of healthy supply, then 30 s cool-down.
      </p>
    </div>
  );
}

/** Simulates loss and return of the utility supply (GRID_FAILURE on GRID-01) to watch ATS-01 transfer. */
export function UtilitySupplyControls() {
  const perm = usePermissions();
  const grid = useEquipment('GRID-01');
  const failed = (grid?.activeFaults ?? []).includes('GRID_FAILURE');
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted">Utility supply (GRID-01)</span>
        <StatusBadge state={grid?.state} size="sm" />
        <CommandButton
          target="GRID-01"
          type="INJECT_FAULT"
          value="GRID_FAILURE"
          tone="danger"
          size="sm"
          disabled={!perm.engineer || failed}
          confirm={{ title: 'Cut the utility supply?', body: 'The 11 kV supply fails. With ATS-01 in AUTO, G-01 starts and takes over BUS-01 after about 13 s.' }}
        >
          Cut utility supply
        </CommandButton>
        <CommandButton target="GRID-01" type="CLEAR_FAULT" value="GRID_FAILURE" tone="go" size="sm" disabled={!perm.engineer || !failed}>
          Restore utility supply
        </CommandButton>
      </div>
      {!perm.engineer && <p className="text-[11px] text-faint">Simulation Engineer role needed to cut or restore the utility.</p>}
    </div>
  );
}
