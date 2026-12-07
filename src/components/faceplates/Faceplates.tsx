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
