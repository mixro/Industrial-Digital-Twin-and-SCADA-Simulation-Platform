import { describe, expect, it } from 'vitest';
import { PlantEngine, DT } from '../engine/engine';
import type { Command, CommandType, Role } from '../../src/types/contracts';

const users: Record<Role, { name: string; role: Role }> = {
  Viewer: { name: 'viewer', role: 'Viewer' },
  Operator: { name: 'op', role: 'Operator' },
  'Simulation Engineer': { name: 'eng', role: 'Simulation Engineer' },
  Administrator: { name: 'admin', role: 'Administrator' },
};

let n = 0;
const cmd = (target: string, type: CommandType, value?: Command['value'], role: Role = 'Operator'): Command => ({
  id: `c${++n}`,
  target,
  type,
  value,
  user: users[role],
});

const run = (e: PlantEngine, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) e.step(DT);
};
const runUntil = (e: PlantEngine, pred: () => boolean, maxSeconds: number) => {
  for (let i = 0; i < Math.round(maxSeconds / DT); i++) {
    if (pred()) return true;
    e.step(DT);
  }
  return pred();
};
const alarm = (e: PlantEngine, key: string) => e.s.alarms.alarms.find((a) => a.key === key);

describe('baseline', () => {
  it('starts in normal production', () => {
    const e = new PlantEngine();
    expect(e.s.m101.state).toBe('RUNNING');
    expect(e.s.bus.energized).toBe(true);
    const produced = e.s.conveyor.produced;
    run(e, 60);
    expect(e.s.conveyor.produced).toBeGreaterThan(produced + 10);
  });

  it('is deterministic for the same seed', () => {
    const a = new PlantEngine(4217);
    const b = new PlantEngine(4217);
    run(a, 120);
    run(b, 120);
    expect(a.snapshot()).toEqual(b.snapshot());
  });
});

describe('demo: motor overload and recovery', () => {
  it('pre-alarms, trips, stops production, then recovers after ack, cooling and reset', () => {
    const e = new PlantEngine();
    expect(e.command(cmd('M-101', 'INJECT_FAULT', 'MOTOR_OVERLOAD', 'Simulation Engineer')).accepted).toBe(true);

    expect(runUntil(e, () => alarm(e, 'M-101.THERMAL_HIGH') !== undefined, 180)).toBe(true);
    expect(runUntil(e, () => e.s.m101.state === 'TRIPPED', 180)).toBe(true);
    const trip = alarm(e, 'M-101.OVERLOAD_TRIP');
    expect(trip?.state).toBe('ACTIVE_UNACK');

    // Belt coasts to a stop and nothing more is counted.
    run(e, 30);
    expect(e.s.m101.rpm).toBeLessThan(5);
    const count = e.s.conveyor.produced;
    run(e, 30);
    expect(e.s.conveyor.produced).toBe(count);

    // Reset is refused while the thermal model is still hot.
    expect(e.command(cmd('M-101', 'RESET')).accepted).toBe(false);
    expect(e.command(cmd('M-101', 'START')).accepted).toBe(false);

    expect(e.command(cmd('ALARMS', 'ACK_ALARM', trip!.id)).accepted).toBe(true);
    expect(e.command(cmd('M-101', 'CLEAR_FAULT', 'MOTOR_OVERLOAD', 'Simulation Engineer')).accepted).toBe(true);

    expect(runUntil(e, () => e.s.m101.thermalPct < 60, 3600)).toBe(true);
    expect(e.command(cmd('M-101', 'RESET')).accepted).toBe(true);
    expect(e.command(cmd('M-101', 'START')).accepted).toBe(true);
    expect(runUntil(e, () => e.s.m101.state === 'RUNNING', 30)).toBe(true);

    const before = e.s.conveyor.produced;
    run(e, 60);
    expect(e.s.conveyor.produced).toBeGreaterThan(before + 10);
  });
});

describe('electrical', () => {
  it('grid failure de-energizes the bus and drops both motors', () => {
    const e = new PlantEngine();
    e.command(cmd('GRID-01', 'INJECT_FAULT', 'GRID_FAILURE', 'Simulation Engineer'));
    run(e, 60);
    expect(e.s.bus.energized).toBe(false);
    expect(['STOPPING', 'STOPPED', 'FAULTED', 'TRIPPED']).toContain(e.s.m101.state);
    expect(e.s.m201.state === 'RUNNING' || e.s.m201.state === 'STARTING').toBe(false);
    expect(alarm(e, 'BUS-01.DEENERGIZED')).toBeDefined();
    expect(e.command(cmd('P-201', 'START')).reason).toMatch(/not energized/);
  });
});

describe('permissions and interlocks', () => {
  it('rejects every Viewer command', () => {
    const e = new PlantEngine();
    const r = e.command(cmd('M-101', 'STOP', undefined, 'Viewer'));
    expect(r.accepted).toBe(false);
    expect(r.reason).toMatch(/Viewer/);
    expect(e.s.m101.state).toBe('RUNNING');
  });

  it('only lets engineers control the simulation', () => {
    const e = new PlantEngine();
    expect(e.control({ kind: 'PAUSE' }, users.Operator).accepted).toBe(false);
    expect(e.control({ kind: 'PAUSE' }, users['Simulation Engineer']).accepted).toBe(true);
  });

  it('refuses to start P-201 when T-201 is nearly empty', () => {
    const e = new PlantEngine();
    if (e.s.m201.state === 'RUNNING') {
      e.command(cmd('P-201', 'STOP'));
      runUntil(e, () => e.s.m201.state === 'STOPPED', 90);
    }
    e.s.tankA.levelM = 0.1; // 4 %
    const r = e.command(cmd('P-201', 'START'));
    expect(r.accepted).toBe(false);
    expect(r.reason).toMatch(/T-201/);
  });

  it('refuses to start P-201 when T-202 is high', () => {
    const e = new PlantEngine();
    if (e.s.m201.state === 'RUNNING') {
      e.command(cmd('P-201', 'STOP'));
      runUntil(e, () => e.s.m201.state === 'STOPPED', 90);
    }
    e.s.tankB.levelM = 2.3; // 92 %
    const r = e.command(cmd('P-201', 'START'));
    expect(r.accepted).toBe(false);
    expect(r.reason).toMatch(/T-202/);
  });

  it('rejects valve moves while LIC-202 is in AUTO', () => {
    const e = new PlantEngine();
    expect(e.s.lic202.mode).toBe('AUTO');
    expect(e.command(cmd('XV-201', 'SET_VALVE_POSITION', 30)).accepted).toBe(false);
    expect(e.command(cmd('LIC-202', 'SET_MODE', 'MANUAL')).accepted).toBe(true);
    expect(e.command(cmd('XV-201', 'SET_VALVE_POSITION', 30)).accepted).toBe(true);
    expect(e.s.xv201.pos).toBe(30);
  });

  it('validates setpoint ranges', () => {
    const e = new PlantEngine();
    expect(e.command(cmd('M-101', 'SET_SPEED', 80)).accepted).toBe(false);
    expect(e.command(cmd('LIC-202', 'SET_LEVEL_SETPOINT', 99)).accepted).toBe(false);
    expect(e.command(cmd('LIC-202', 'SET_LEVEL_SETPOINT', 60)).accepted).toBe(true);
  });

  it('rejects commands and freezes values when PLC comms are lost', () => {
    const e = new PlantEngine();
    e.command(cmd('PLC-01', 'INJECT_FAULT', 'COMMS_LOSS', 'Simulation Engineer'));
    run(e, 2);
    expect(e.s.plcOnline).toBe(false);
    const r = e.command(cmd('M-101', 'STOP'));
    expect(r.accepted).toBe(false);
    expect(r.reason).toMatch(/communication/);
    expect(alarm(e, 'PLC-01.COMMS')).toBeDefined();
    const snap = e.snapshot();
    expect(JSON.stringify(snap)).toMatch(/"BAD"/);
  });

  it('LSHH-202 stops P-201 when the level transmitter sticks low', () => {
    const e = new PlantEngine();
    e.command(cmd('T-202', 'INJECT_FAULT', 'SENSOR_STUCK', 'Simulation Engineer'));
    // Transmitter frozen; the operator opens the fill valve fully by hand and the tank fills.
    e.command(cmd('LIC-202', 'SET_MODE', 'MANUAL'));
    e.command(cmd('XV-201', 'SET_VALVE_POSITION', 100));
    e.s.tankB.levelM = 0.93 * 2.5;
    expect(e.s.m201.state).toBe('RUNNING');
    const stopped = runUntil(e, () => e.s.m201.state !== 'RUNNING' && e.s.m201.state !== 'STARTING', 900);
    expect(stopped).toBe(true);
    expect(e.s.lt202.value).toBeLessThan(90); // LT-202 never saw it
    expect(alarm(e, 'T-202.HIGH_HIGH')).toBeDefined();
    expect(e.s.events.some((ev) => /LSHH-202/.test(ev.message))).toBe(true);
  });
});
