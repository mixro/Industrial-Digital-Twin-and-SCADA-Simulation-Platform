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
  it('grid failure with ATS in MANUAL de-energizes the bus and drops both motors', () => {
    const e = new PlantEngine();
    expect(e.command(cmd('ATS-01', 'SET_MODE', 'MANUAL')).accepted).toBe(true);
    e.command(cmd('GRID-01', 'INJECT_FAULT', 'GRID_FAILURE', 'Simulation Engineer'));
    run(e, 60);
    expect(e.s.bus.energized).toBe(false);
    expect(e.s.gen.state).toBe('STANDBY');
    expect(['STOPPING', 'STOPPED', 'FAULTED', 'TRIPPED']).toContain(e.s.m101.state);
    expect(e.s.m201.state === 'RUNNING' || e.s.m201.state === 'STARTING').toBe(false);
    expect(alarm(e, 'BUS-01.DEENERGIZED')).toBeDefined();
    expect(e.command(cmd('P-201', 'START')).reason).toMatch(/not energized/);
  });

  it('standby generator picks up the bus and hands it back when the utility returns', () => {
    const e = new PlantEngine();
    e.command(cmd('GRID-01', 'INJECT_FAULT', 'GRID_FAILURE', 'Simulation Engineer'));
    run(e, 1);
    expect(e.s.bus.energized).toBe(false);
    expect(runUntil(e, () => e.s.ats.source === 'GENERATOR', 30)).toBe(true);
    expect(e.s.t).toBeGreaterThan(8); // start delay + crank + ramp + transfer delay
    expect(e.s.bus.energized).toBe(true);
    // Process motors stay stopped; utilities restart on their own.
    run(e, 15);
    expect(e.s.m101.state).toBe('STOPPED');
    expect(e.s.p401.state).toBe('RUNNING');
    expect(e.s.gen.loadPct).toBeGreaterThan(10);
    expect(e.s.gen.loadPct).toBeLessThan(100);
    expect(alarm(e, 'G-01.ON_LOAD')).toBeDefined();
    e.command(cmd('GRID-01', 'CLEAR_FAULT', 'GRID_FAILURE', 'Simulation Engineer'));
    expect(runUntil(e, () => e.s.ats.source === 'UTILITY', 30)).toBe(true);
    expect(e.s.gen.state).toBe('COOLDOWN');
    expect(runUntil(e, () => e.s.gen.state === 'STANDBY', 60)).toBe(true);
  });

  it('opening CB-01 does not start the generator (the utility is still healthy)', () => {
    const e = new PlantEngine();
    expect(e.command(cmd('CB-01', 'OPEN')).accepted).toBe(true);
    run(e, 30);
    expect(e.s.bus.energized).toBe(false);
    expect(e.s.gen.state).toBe('STANDBY');
    expect(e.s.ats.source).toBe('UTILITY');
  });

  it('a generator that fails to start leaves the plant dark and raises an alarm', () => {
    const e = new PlantEngine();
    e.command(cmd('G-01', 'INJECT_FAULT', 'GENERATOR_FAIL_TO_START', 'Simulation Engineer'));
    e.command(cmd('GRID-01', 'INJECT_FAULT', 'GRID_FAILURE', 'Simulation Engineer'));
    expect(runUntil(e, () => e.s.gen.state === 'FAILED', 40)).toBe(true);
    expect(e.s.bus.energized).toBe(false);
    expect(alarm(e, 'G-01.FAILED')).toBeDefined();
    expect(e.command(cmd('G-01', 'RESET')).accepted).toBe(false);
  });
});

describe('thermal process', () => {
  it('holds TK-301 at its setpoint', () => {
    const e = new PlantEngine();
    run(e, 300);
    expect(e.s.tk301.tempC).toBeCloseTo(60, 0);
    expect(e.s.tcv301.pos).toBeGreaterThan(10); // the process is exothermic, so the loop is cooling
    expect(e.s.h301.pct).toBe(0);
  });

  it('demo: cooling failure raises the temperature until TSHH-301 stops the agitator', () => {
    const e = new PlantEngine();
    expect(e.control({ kind: 'START_SCENARIO', scenarioId: 'cooling-failure' }, users['Simulation Engineer']).accepted).toBe(true);
    run(e, 30);
    expect(e.s.p401.state).toBe('TRIPPED');
    expect(alarm(e, 'P-401.NO_FLOW')).toBeDefined();
    expect(runUntil(e, () => alarm(e, 'TK-301.TEMP_HIGH') !== undefined, 900)).toBe(true);
    expect(e.s.tcv301.pos).toBeGreaterThan(95); // controller asks for full cooling
    expect(runUntil(e, () => e.s.tk301.tshh, 900)).toBe(true);
    run(e, 10);
    expect(e.s.ag301.state).toBe('STOPPED');
    expect(e.s.h301.pct).toBe(0);
    // Restart is refused while hot and without cooling water.
    expect(e.command(cmd('AG-301', 'START')).accepted).toBe(false);
    const peak = e.s.tk301.tempC;
    run(e, 120);
    expect(e.s.tk301.tempC).toBeLessThan(peak + 0.5);
  });

  it('heats with H-301 when the process is stopped, and holds output on a bad sensor', () => {
    const e = new PlantEngine();
    e.command(cmd('AG-301', 'STOP'));
    run(e, 600);
    expect(e.s.h301.pct).toBeGreaterThan(0);
    expect(e.s.tk301.tempC).toBeCloseTo(60, 0);
    const out = e.s.tic301.pid.output;
    e.command(cmd('TT-301', 'INJECT_FAULT', 'SENSOR_FAIL_HIGH', 'Simulation Engineer'));
    run(e, 30);
    expect(e.s.tt301.quality).toBe('BAD');
    expect(e.s.tic301.pid.output).toBeCloseTo(out, 5);
    expect(e.command(cmd('TIC-301', 'SET_MODE', 'MANUAL')).accepted).toBe(true);
    expect(e.command(cmd('TIC-301', 'SET_MODE', 'AUTO')).accepted).toBe(false);
  });
});

describe('utilities', () => {
  it('the compressor cycles between load and unload pressures', () => {
    const e = new PlantEngine();
    let min = 99;
    let max = 0;
    for (let i = 0; i < 4000; i++) {
      e.step(DT);
      min = Math.min(min, e.s.air.pressBarG);
      max = Math.max(max, e.s.air.pressBarG);
    }
    expect(min).toBeGreaterThan(6.3);
    expect(max).toBeLessThan(7.7);
    expect(max - min).toBeGreaterThan(0.8);
  });

  it('losing instrument air stops reject sorting at DV-101', () => {
    const e = new PlantEngine();
    e.command(cmd('C-401', 'INJECT_FAULT', 'COMPRESSOR_FAILURE', 'Simulation Engineer'));
    expect(runUntil(e, () => e.s.air.pressBarG < 4, 900)).toBe(true);
    run(e, 5);
    expect(alarm(e, 'R-401.LOW_LOW_PRESSURE')).toBeDefined();
    const rejected = e.s.conveyor.rejected;
    run(e, 300);
    expect(e.s.conveyor.rejected).toBe(rejected);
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

describe('alarm limits', () => {
  it('only an Administrator can change a limit, within ±50 %, and it takes effect', () => {
    const e = new PlantEngine();
    expect(e.command(cmd('TK-301.TEMP_HIGH', 'SET_ALARM_LIMIT', 58, 'Simulation Engineer')).accepted).toBe(false);
    expect(e.command(cmd('TK-301.TEMP_HIGH', 'SET_ALARM_LIMIT', 200, 'Administrator')).reason).toMatch(/limit must be/);
    expect(e.command(cmd('TK-301.TEMP_HIGH_HIGH', 'SET_ALARM_LIMIT', 50, 'Administrator')).reason).toMatch(/no adjustable/);
    expect(e.command(cmd('TK-301.TEMP_HIGH', 'SET_ALARM_LIMIT', 58, 'Administrator')).accepted).toBe(true);
    run(e, 10);
    expect(alarm(e, 'TK-301.TEMP_HIGH')).toBeDefined(); // vessel runs at 60 °C
    expect(e.snapshot().alarmLimits['TK-301.TEMP_HIGH']).toBe(58);
    expect(e.command(cmd('TK-301.TEMP_HIGH', 'SET_ALARM_LIMIT', undefined, 'Administrator')).accepted).toBe(true);
    expect(e.snapshot().alarmLimits).toEqual({});
  });

  it('loads saved limits and drops invalid ones', () => {
    const e = new PlantEngine();
    e.loadAlarmLimits({ 'R-401.LOW_PRESSURE': 6, 'R-401.LOW_LOW_PRESSURE': 99, 'NOPE.X': 1 });
    expect(e.snapshot().alarmLimits).toEqual({ 'R-401.LOW_PRESSURE': 6 });
  });
});
