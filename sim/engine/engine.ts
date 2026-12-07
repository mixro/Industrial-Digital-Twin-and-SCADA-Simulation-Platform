import type {
  Command,
  CommandResult,
  EquipmentStatus,
  EventType,
  FaultType,
  Measurement,
  MotorState,
  PlantSnapshot,
  Quality,
  UserContext,
} from '../../src/types/contracts';
import * as C from '../plant/config';
import { TAG_DEFS, TAG_READERS } from '../plant/tags';
import { deriveMotor, stepMotor, syncSpeed, type MotorParams, type MotorStepOutput } from '../models/motor';
import { stepPump, pumpLoadTorque } from '../models/pump';
import { levelPct, stepTank } from '../models/tank';
import { stepConveyor, beltSpeed } from '../models/conveyor';
import { pqFromPf, solveBus, type LoadPQ } from '../models/electrical';
import { newPid, stepPid, trackPid } from '../control/pid';
import { nextMotorState, isMotorEnergizedState, type MotorTrigger } from '../state-machines/motorStateMachine';
import { acknowledgeAlarm, evaluateAlarms, newAlarmEngine, visibleAlarms } from '../alarms/alarmEngine';
import { ALARM_DEFS, alarmLimitRange } from '../alarms/definitions';
import { isAllowed, SIM_CONTROL_ROLES } from '../commands/permissions';
import { INJECTABLE_FAULTS, SCENARIO_BY_ID } from '../scenarios/scenarios';
import { mulberry32 } from './rng';
import { hasFault, type MotorRuntime, type PlantState } from './state';
import { baselineSubsystems, stepSupply, stepThermal, stepUtilities, subsystemCommand, subsystemEquipment, subsystemLoads, SUBSYSTEM_TARGETS } from './subsystems';

export const DT = 0.1; // s, fixed simulation step (10 Hz)
const CLOCK_BASE_MS = Date.UTC(2026, 0, 5, 6, 0, 0);

const D101 = deriveMotor(C.M101);
const D201 = deriveMotor(C.M201);

const ZERO_OUT: MotorStepOutput = { rpm: 0, torque: 0, current: 0, inputKw: 0, mechKw: 0, powerFactor: 0, thermalPct: 0, loadPct: 0 };

export type SimControl =
  | { kind: 'PAUSE' }
  | { kind: 'RESUME' }
  | { kind: 'SET_SPEED'; speed: number }
  | { kind: 'RESET' }
  | { kind: 'START_SCENARIO'; scenarioId: string }
  | { kind: 'STOP_SCENARIO' };

export const SPEEDS = [0.5, 1, 2, 5, 10, 20, 60, 120, 360];

function motorRuntime(state: MotorState, rpm: number, thermalPct: number): MotorRuntime {
  return { state, rpm, thermalPct, out: { ...ZERO_OUT, rpm }, vibration: 0 };
}

export function createBaselineState(seed = C.DEFAULT_SEED): PlantState {
  return {
    t: 0,
    seq: 0,
    seed,
    faults: {},
    grid: { available: true, voltagePu: 1, freq: C.NOMINAL_F },
    cb01: { state: 'CLOSED', uvTimer: 0 },
    bus: { kw: 0, kvar: 0, kva: 0, pf: 0, currentA: 0, voltageLL: C.NOMINAL_V, txLoadingPct: 0, energized: true, freq: C.NOMINAL_F, unbalancePct: 0.4 },
    tx: { thermalPct: 15 },
    loadBank: false,
    energyKwh: 0,
    vfd: { fRef: 50, fOut: 50 },
    m101: motorRuntime('RUNNING', 1470, 38),
    m201: motorRuntime('RUNNING', 2920, 30),
    extraLoadPu: 0,
    pump: { flow: 15, head: 29, dischargeBar: 2.8, hydraulicKw: 1.2, shaftKw: 1.9, dryTimer: 0, dryRunning: false },
    tankA: { levelM: 0.62 * C.TANK.height },
    tankB: { levelM: 0.6 * C.TANK.height, overflowing: false },
    ft202: 15,
    xv200: { open: false },
    xv201: { pos: 34 },
    lic202: { mode: 'AUTO', sp: 60, pid: newPid(34) },
    lt202: { value: 60, quality: 'GOOD', stuckAt: null },
    dryRunProtection: true,
    conveyor: {
      products: [],
      nextId: 1,
      pe101: false,
      pe102: false,
      sortingEnabled: true,
      estop: false,
      produced: 0,
      rejected: 0,
      inspected: 0,
      deliveredTimes: [],
      runTime: 0,
      downtime: 0,
      stallTimer: 0,
      lastCountAt: 0,
      lineRequested: true,
    },
    ...baselineSubsystems(),
    plcOnline: true,
    frozenValues: null,
    alarms: newAlarmEngine(),
    events: [],
    eventSeq: 0,
    scenario: null,
  };
}

/**
 * The plant simulation engine. Owns the authoritative state; the UI only sends commands
 * and reads snapshots. Deterministic: same seed + same command sequence = same results.
 */
export class PlantEngine {
  s: PlantState;
  paused = false;
  speed = 1;
  private rng: () => number;
  private limitOverrides: Record<string, number> = {};
  private alarmDefs = ALARM_DEFS;
  private frozen: { values: Record<string, Measurement>; equipment: Record<string, EquipmentStatus> } | null = null;

  constructor(seed = C.DEFAULT_SEED) {
    this.s = createBaselineState(seed);
    this.rng = mulberry32(seed);
    this.warmUp();
  }

  /** Run silently until the baseline is in steady state, then restart the clock at zero. */
  private warmUp() {
    for (let i = 0; i < 900; i++) this.step(DT);
    const s = this.s;
    s.t = 0;
    s.events = [];
    s.alarms = newAlarmEngine();
    s.energyKwh = 0;
    s.conveyor.produced = 0;
    s.conveyor.rejected = 0;
    s.conveyor.inspected = 0;
    s.conveyor.deliveredTimes = [];
    s.conveyor.runTime = 0;
    s.conveyor.downtime = 0;
    s.conveyor.lastCountAt = 0;
    this.event('SIMULATION', 'Simulation started from baseline "Normal production" (seed ' + s.seed + ')');
  }

  // ---------------------------------------------------------------- events & helpers

  event(type: EventType, message: string, equipmentId?: string, user?: string) {
    const s = this.s;
    s.eventSeq += 1;
    s.events.unshift({ id: `EVT-${String(s.eventSeq).padStart(6, '0')}`, simTime: s.t, type, message, equipmentId, user });
    if (s.events.length > 500) s.events.length = 500;
  }

  private transition(id: 'M-101' | 'M-201', trigger: MotorTrigger, why?: string): boolean {
    const m = id === 'M-101' ? this.s.m101 : this.s.m201;
    const next = nextMotorState(m.state, trigger);
    if (!next) return false;
    const prev = m.state;
    m.state = next;
    if (next === 'TRIPPED' || next === 'FAULTED') m.tripReason = why;
    if (next === 'STOPPED') m.tripReason = undefined;
    const type: EventType = trigger === 'PROTECTION_TRIP' ? 'PROTECTION' : 'EQUIPMENT';
    this.event(type, `${id} ${prev} → ${next}${why ? ` (${why})` : ''}`, id);
    return true;
  }

  faultActive(id: string, f: FaultType) {
    return hasFault(this.s, id, f);
  }

  // ---------------------------------------------------------------- simulation step

  step(dt = DT) {
    const s = this.s;
    s.t += dt;
    s.seq += 1;
    this.runScenario(dt);

    // 1. Electrical supply state.
    s.grid.available = !this.faultActive('GRID-01', 'GRID_FAILURE');
    s.grid.voltagePu = this.faultActive('GRID-01', 'UNDERVOLTAGE') ? 0.82 : this.faultActive('GRID-01', 'OVERVOLTAGE') ? 1.12 : 1;
    s.grid.freq = this.faultActive('GRID-01', 'FREQUENCY_DEVIATION') ? 48.9 : C.NOMINAL_F;
    if (s.cb01.state === 'CLOSED' && this.faultActive('BUS-01', 'SHORT_CIRCUIT')) {
      s.cb01.state = 'TRIPPED';
      s.cb01.tripReason = 'Instantaneous overcurrent (abstracted short-circuit)';
      this.event('PROTECTION', 'CB-01 tripped: instantaneous overcurrent (abstracted short-circuit model)', 'CB-01');
    }
    const { onGenerator } = stepSupply(this, dt);
    const energized = onGenerator ? s.gen.state === 'RUNNING' : s.grid.available && s.cb01.state === 'CLOSED';
    s.bus.energized = energized;
    const srcVpu = onGenerator ? s.gen.voltagePu : s.grid.voltagePu;
    const busVpu = energized ? (s.bus.voltageLL > 0 ? s.bus.voltageLL / C.NOMINAL_V : srcVpu) : 0;
    s.bus.freq = energized ? (onGenerator ? s.gen.freq : s.grid.freq) : 0;
    const phaseLoss = energized && this.faultActive('BUS-01', 'PHASE_LOSS');
    s.bus.unbalancePct = energized ? (phaseLoss ? 12 : 0.4) : 0;
    s.plcOnline = !this.faultActive('PLC-01', 'COMMS_LOSS');

    // 2. Conveyor drive: VFD-101 + M-101.
    const m1 = s.m101;
    const coast1 = s.conveyor.estop;
    if (isMotorEnergizedState(m1.state, true) && (!energized || busVpu < C.VFD101.undervoltageTripPu)) {
      if (!energized) this.transition('M-101', 'SUPPLY_LOST', 'supply lost');
      else this.transition('M-101', 'DRIVE_FAULT', 'VFD DC-bus undervoltage');
      s.vfd.fOut = 0;
    }
    if (this.faultActive('VFD-101', 'DRIVE_FAULT') && m1.state !== 'FAULTED' && m1.state !== 'TRIPPED') {
      if (this.transition('M-101', 'DRIVE_FAULT', 'VFD-101 internal fault')) s.vfd.fOut = 0;
    }
    if (coast1 && (m1.state === 'STARTING' || m1.state === 'RUNNING')) {
      this.transition('M-101', 'STOP', 'emergency stop, coasting');
      s.vfd.fOut = 0;
    }
    const vfdModulating = isMotorEnergizedState(m1.state, true) && energized && !coast1;
    const fTarget = m1.state === 'STARTING' || m1.state === 'RUNNING' ? s.vfd.fRef : 0;
    if (vfdModulating) {
      const up = (C.NOMINAL_F / C.VFD101.accelTime) * dt;
      const down = (C.NOMINAL_F / C.VFD101.decelTime) * dt;
      const overCurrent = m1.out.current > C.VFD101.currentLimitPu * C.M101.ratedCurrent;
      if (overCurrent) s.vfd.fOut = Math.max(0, s.vfd.fOut - up * 0.5); // stall prevention
      else if (s.vfd.fOut < fTarget) s.vfd.fOut = Math.min(fTarget, s.vfd.fOut + up);
      else s.vfd.fOut = Math.max(fTarget, s.vfd.fOut - down);
    } else if (m1.state !== 'STOPPING') {
      s.vfd.fOut = 0;
    }
    const jam = this.faultActive('CV-101', 'CONVEYOR_JAM');
    const load1Pu =
      C.CONVEYOR_BASE_LOAD_PU +
      C.CONVEYOR_PER_PRODUCT_PU * s.conveyor.products.length +
      s.extraLoadPu +
      (this.faultActive('M-101', 'MOTOR_OVERLOAD') ? 0.8 : 0) +
      (this.faultActive('M-101', 'LOCKED_ROTOR') ? 3 : 0) +
      (jam ? 2.5 : 0);
    this.stepMotorRuntime(m1, C.M101, D101, {
      energized: vfdModulating && s.vfd.fOut > 0.05,
      freqHz: s.vfd.fOut * (s.bus.freq > 0 ? 1 : 0),
      voltagePu: Math.min(1, busVpu),
      load: () => load1Pu * D101.ratedTorque,
      phaseLoss,
      dt,
      vibExtra: this.faultActive('M-101', 'EXCESS_VIBRATION') ? 7.5 : 0,
    });
    if (m1.state === 'STARTING' && s.vfd.fOut >= s.vfd.fRef - 0.05 && m1.rpm >= 0.9 * syncSpeed(s.vfd.fRef, C.M101.poles)) {
      this.transition('M-101', 'REACHED_SPEED');
    }
    if (m1.state === 'RUNNING' && s.vfd.fRef !== fTarget) {
      // never happens: fTarget follows fRef while running
    }
    if (m1.state === 'STOPPING' && m1.rpm < 1) {
      s.vfd.fOut = 0;
      this.transition('M-101', 'STOPPED_ROTATING');
    }
    if (m1.thermalPct >= 100 && (m1.state === 'STARTING' || m1.state === 'RUNNING' || m1.state === 'STOPPING')) {
      this.transition('M-101', 'PROTECTION_TRIP', `thermal overload ${m1.thermalPct.toFixed(0)} %`);
      s.vfd.fOut = 0;
    }

    // 3. Transfer pump: M-201 (DOL) + P-201.
    const m2 = s.m201;
    if ((m2.state === 'STARTING' || m2.state === 'RUNNING') && (!energized || busVpu < 0.7)) {
      this.transition('M-201', 'SUPPLY_LOST', 'contactor dropped out on supply loss');
    }
    const levelA = levelPct(C.TANK, s.tankA.levelM);
    const levelB = levelPct(C.TANK, s.tankB.levelM);
    // Interlocks evaluated by the PLC every scan.
    if (m2.state === 'STARTING' || m2.state === 'RUNNING') {
      if (s.dryRunProtection && s.pump.dryTimer >= 3) {
        this.transition('M-201', 'STOP', 'interlock: dry-run protection');
        this.event('INTERLOCK', 'P-201 stopped by dry-run protection (no suction for 3 s)', 'P-201');
      } else if (levelB >= 95) {
        this.transition('M-201', 'STOP', 'interlock: LSHH-202 high-high level');
        this.event('INTERLOCK', 'P-201 stopped by LSHH-202 (T-202 ≥ 95 %)', 'P-201');
      }
    }
    const primed = s.tankA.levelM > 0.02;
    const pumpIn = {
      valvePct: s.xv201.pos,
      blockage: this.faultActive('P-201', 'BLOCKED_DISCHARGE') ? 80 : 1,
      primed,
      headFactor: this.faultActive('P-201', 'PUMP_FAILURE') ? 0.15 : 1,
    };
    const prevFlow = s.pump.flow;
    const load2Extra = (this.faultActive('M-201', 'MOTOR_OVERLOAD') ? 0.8 : 0) + (this.faultActive('M-201', 'LOCKED_ROTOR') ? 3 : 0);
    this.stepMotorRuntime(m2, C.M201, D201, {
      energized: (m2.state === 'STARTING' || m2.state === 'RUNNING') && energized,
      freqHz: s.bus.freq,
      voltagePu: busVpu,
      load: (rpm) => pumpLoadTorque(C.P201, rpm, prevFlow, pumpIn) + load2Extra * D201.ratedTorque * Math.min(1, rpm / 100 + 0.2),
      phaseLoss,
      dt,
      vibExtra: s.pump.dryRunning ? 4 : 0,
    });
    if (m2.state === 'STARTING' && m2.rpm >= 0.9 * syncSpeed(C.NOMINAL_F, C.M201.poles)) this.transition('M-201', 'REACHED_SPEED');
    if (m2.state === 'STOPPING' && m2.rpm < 1) this.transition('M-201', 'STOPPED_ROTATING');
    if (m2.thermalPct >= 100 && (m2.state === 'STARTING' || m2.state === 'RUNNING')) {
      this.transition('M-201', 'PROTECTION_TRIP', `thermal overload ${m2.thermalPct.toFixed(0)} %`);
    }
    const pump = stepPump(C.P201, prevFlow, { ...pumpIn, rpm: m2.rpm }, dt);
    const dryRunning = m2.rpm > 500 && !primed;
    s.pump = { ...pump, dryRunning, dryTimer: dryRunning ? s.pump.dryTimer + dt : 0 };
    s.ft202 = pump.flow * (this.faultActive('P-201', 'PIPE_LEAK') ? 1 - C.LEAK_FRACTION : 1);

    // 4. Tanks, make-up valve and level control.
    if (levelA < 50 && !s.xv200.open) {
      s.xv200.open = true;
      this.event('EQUIPMENT', 'XV-200 opened by LSL-201 (T-201 < 50 %)', 'XV-200');
    } else if (levelA > 75 && s.xv200.open) {
      s.xv200.open = false;
      this.event('EQUIPMENT', 'XV-200 closed by LSH-201 (T-201 > 75 %)', 'XV-200');
    }
    const makeup = s.xv200.open && !this.faultActive('T-201', 'LOW_SUCTION') ? C.MAKEUP_FLOW : 0;
    s.tankA.levelM = stepTank(C.TANK, s.tankA.levelM, makeup, pump.flow, dt).levelM;
    const demand = levelB > 5 ? C.PROCESS_DEMAND : 0;
    const tb = stepTank(C.TANK, s.tankB.levelM, s.ft202, demand, dt);
    if (tb.overflowing && !s.tankB.overflowing) this.event('EQUIPMENT', 'T-202 overflowing', 'T-202');
    s.tankB = tb;
    const trueB = levelPct(C.TANK, s.tankB.levelM);
    if (this.faultActive('T-202', 'SENSOR_FAIL_LOW')) s.lt202 = { value: 0, quality: 'BAD', stuckAt: null };
    else if (this.faultActive('T-202', 'SENSOR_FAIL_HIGH')) s.lt202 = { value: 100, quality: 'BAD', stuckAt: null };
    else if (this.faultActive('T-202', 'SENSOR_STUCK')) {
      const at = s.lt202.stuckAt ?? s.lt202.value;
      s.lt202 = { value: at, quality: 'GOOD', stuckAt: at };
    } else s.lt202 = { value: trueB, quality: 'GOOD', stuckAt: null };
    if (s.lic202.mode === 'AUTO') {
      if (s.lt202.quality === 'GOOD') s.lic202.pid = stepPid(C.LIC202, s.lic202.pid, s.lic202.sp, s.lt202.value, dt);
      s.xv201.pos = s.lic202.pid.output; // BAD PV: output held
    } else {
      s.lic202.pid = trackPid(s.lic202.pid, s.xv201.pos);
    }

    // 4b. Utilities (air, cooling water) and the thermal process.
    stepUtilities(this, energized, dt);
    stepThermal(this, energized, dt);

    // 5. Conveyor and production.
    const cv = s.conveyor;
    const sorting = cv.sortingEnabled && !this.faultActive('DV-101', 'ACTUATOR_FAILURE') && s.air.pressBarG >= C.DV101_MIN_AIR_BAR;
    const res = stepConveyor(
      C.CV101,
      cv,
      { motorRpm: jam ? 0 : m1.rpm, infeedEnabled: m1.state === 'RUNNING' && !cv.estop, sortingEnabled: sorting, isReject: () => this.rng() < C.REJECT_PROBABILITY },
      dt,
    );
    let pe102 = res.state.pe102;
    let rising102 = res.pe102Rising;
    if (this.faultActive('PE-102', 'SENSOR_STUCK_ON')) {
      pe102 = true;
      rising102 = false;
    } else if (this.faultActive('PE-102', 'SENSOR_STUCK_OFF')) {
      pe102 = false;
      rising102 = false;
    }
    Object.assign(cv, res.state, { pe102 });
    if (res.pe101Rising) cv.inspected += 1;
    cv.rejected += res.diverted;
    if (rising102) {
      cv.produced += 1;
      cv.deliveredTimes.push(s.t);
      cv.lastCountAt = s.t;
    }
    while (cv.deliveredTimes.length && cv.deliveredTimes[0] <= s.t - 60) cv.deliveredTimes.shift();
    if (m1.state === 'RUNNING') cv.runTime += dt;
    else if (cv.lineRequested) cv.downtime += dt;
    if (m1.state === 'RUNNING' || m1.state === 'STARTING') {
      if (cv.lastCountAt < s.t - 30 && m1.state === 'STARTING') cv.lastCountAt = s.t - 1; // restart grace
      const ref = (C.CV101.ratedSpeed * s.vfd.fRef) / C.NOMINAL_F;
      const v = beltSpeed(C.CV101, jam ? 0 : m1.rpm);
      cv.stallTimer = v < 0.2 * ref && (m1.state === 'RUNNING' || s.t > 0) ? cv.stallTimer + dt : 0;
      if (m1.state === 'STARTING' && s.vfd.fOut < s.vfd.fRef * 0.5 && !jam) cv.stallTimer = 0;
    } else {
      cv.stallTimer = 0;
      cv.lastCountAt = s.t;
    }

    // 6. Electrical loads, bus solution, transformer thermal model, energy.
    const loads: LoadPQ[] = [
      pqFromPf(m1.out.inputKw / 0.97, C.VFD_INPUT_PF),
      { kw: m2.out.inputKw, kvar: m2.out.inputKw * Math.tan(Math.acos(Math.max(0.05, Math.min(0.99, m2.out.powerFactor || 0.99)))) },
      pqFromPf(C.AUX_LOAD_KW, C.AUX_LOAD_PF),
      ...subsystemLoads(s),
    ];
    if (this.faultActive('TX-01', 'TRANSFORMER_OVERLOAD')) loads.push(pqFromPf(C.LOAD_BANK_KW, 0.85));
    const bus = onGenerator
      ? solveBus(loads, s.gen.voltagePu, energized, C.NOMINAL_V, C.G01.ratedKva, 0.06)
      : solveBus(loads, s.grid.voltagePu, energized, C.NOMINAL_V, C.TX_KVA, C.TX_IMPEDANCE_PU);
    Object.assign(s.bus, bus);
    if (onGenerator) {
      s.gen.loadPct = bus.txLoadingPct;
      s.gen.kw = bus.kw;
      s.gen.kvar = bus.kvar;
      s.bus.txLoadingPct = 0;
    } else {
      s.gen.loadPct = 0;
      s.gen.kw = 0;
      s.gen.kvar = 0;
    }
    const txTarget = 100 * (bus.txLoadingPct / 100) ** 2;
    s.tx.thermalPct += ((txTarget - s.tx.thermalPct) * dt) / C.TX_THERMAL_TAU;
    if (s.tx.thermalPct >= 115 && s.cb01.state === 'CLOSED') {
      s.cb01.state = 'TRIPPED';
      s.cb01.tripReason = 'Transformer overload (thermal 115 %)';
      this.event('PROTECTION', 'CB-01 tripped by transformer overload protection', 'CB-01');
    }
    s.energyKwh += (bus.kw * dt) / 3600;

    // 7. Alarms.
    for (const tr of evaluateAlarms(this.alarmDefs, s.alarms, s, s.t, dt)) {
      if (tr.change === 'RAISED') this.event('ALARM', `${tr.alarm.priority} alarm raised: ${tr.alarm.name}`, tr.alarm.equipmentId);
      else if (tr.change === 'CLEARED') this.event('ALARM', `Alarm cleared: ${tr.alarm.name}`, tr.alarm.equipmentId);
    }

    // 8. Communication state for the SCADA view.
    if (!s.plcOnline && !this.frozen) {
      this.frozen = { values: this.readValues('GOOD'), equipment: this.readEquipment() };
      this.event('SIMULATION', 'Communication with PLC-01 lost: SCADA values frozen', 'PLC-01');
    } else if (s.plcOnline && this.frozen) {
      this.frozen = null;
      this.event('SIMULATION', 'Communication with PLC-01 restored', 'PLC-01');
    }
  }

  private stepMotorRuntime(
    m: MotorRuntime,
    p: MotorParams,
    d: ReturnType<typeof deriveMotor>,
    u: { energized: boolean; freqHz: number; voltagePu: number; load: (rpm: number) => number; phaseLoss: boolean; dt: number; vibExtra: number },
  ) {
    const out = stepMotor(
      p,
      d,
      m,
      {
        energized: u.energized && u.freqHz > 0,
        freqHz: u.freqHz,
        voltagePu: u.voltagePu,
        loadTorque: u.load,
        torqueFactor: u.phaseLoss ? 0.55 : 1,
        currentFactor: u.phaseLoss ? 1.6 : 1,
      },
      u.dt,
    );
    m.rpm = out.rpm;
    m.thermalPct = out.thermalPct;
    m.out = out;
    const r = out.rpm / p.ratedRpm;
    m.vibration = p.baseVibration * r * r + u.vibExtra * Math.min(1, r) + (u.phaseLoss && r > 0.1 ? 1.5 : 0);
  }

  private runScenario(dt: number) {
    const sc = this.s.scenario;
    if (!sc || sc.status !== 'RUNNING') return;
    const def = SCENARIO_BY_ID[sc.scenarioId];
    sc.elapsed += dt;
    while (sc.stepIndex < def.steps.length && def.steps[sc.stepIndex].at <= sc.elapsed + 1e-9) {
      const a = def.steps[sc.stepIndex].action;
      if (a.kind === 'INJECT') {
        this.setFault(a.target, a.fault, true, 'scenario');
        sc.injected.push({ target: a.target, fault: a.fault });
      } else this.setFault(a.target, a.fault, false, 'scenario');
      sc.stepIndex += 1;
    }
    if (sc.elapsed >= sc.duration) {
      sc.status = 'COMPLETED';
      this.event('SIMULATION', `Scenario "${def.name}" completed`);
    }
  }

  setFault(target: string, fault: FaultType, on: boolean, by: string) {
    const list = this.s.faults[target] ?? [];
    if (on && !list.includes(fault)) this.s.faults[target] = [...list, fault];
    else if (!on) this.s.faults[target] = list.filter((f) => f !== fault);
    else return;
    if (!on && (fault === 'SENSOR_STUCK' || fault === 'SENSOR_FAIL_LOW' || fault === 'SENSOR_FAIL_HIGH')) this.s.lt202.stuckAt = null;
    this.event('FAULT', `Fault ${on ? 'injected' : 'cleared'}: ${fault} on ${target}`, target, by);
  }

  // ---------------------------------------------------------------- alarm limits

  private rebuildAlarmDefs() {
    this.alarmDefs = ALARM_DEFS.map((d) => (this.limitOverrides[d.key] !== undefined ? { ...d, threshold: this.limitOverrides[d.key] } : d));
  }

  /** Apply saved limits at start-up. Invalid entries are ignored. */
  loadAlarmLimits(limits: Record<string, number>) {
    const ok: Record<string, number> = {};
    for (const [k, v] of Object.entries(limits)) {
      const r = alarmLimitRange(k);
      if (r && Number.isFinite(v) && v >= r.min && v <= r.max) ok[k] = v;
    }
    this.limitOverrides = ok;
    this.rebuildAlarmDefs();
    const n = Object.keys(ok).length;
    if (n) this.event('SIMULATION', `${n} alarm limit${n > 1 ? 's' : ''} loaded from the saved plant configuration`);
  }

  // ---------------------------------------------------------------- commands

  command(cmd: Command): CommandResult {
    const r = this.evaluate(cmd);
    const who = `${cmd.user.name} (${cmd.user.role})`;
    const what = `${cmd.type}${cmd.value !== undefined ? ' ' + String(cmd.value) : ''} ${cmd.target}`;
    if (cmd.type !== 'ACK_ALARM' || !r.accepted) {
      this.event('COMMAND', r.accepted ? `${what} accepted` : `${what} rejected: ${r.reason}`, cmd.target, who);
    }
    return { commandId: cmd.id, simTime: this.s.t, ...r };
  }

  private evaluate(cmd: Command): { accepted: boolean; reason?: string } {
    const s = this.s;
    const no = (reason: string) => ({ accepted: false, reason });
    const ok = { accepted: true };
    if (!isAllowed(cmd.user.role, cmd.type)) return no(`role ${cmd.user.role} is not permitted to ${cmd.type}`);
    if (!s.plcOnline && cmd.type !== 'ACK_ALARM' && cmd.type !== 'ACK_ALL' && cmd.type !== 'CLEAR_FAULT' && cmd.type !== 'INJECT_FAULT' && cmd.type !== 'SET_ALARM_LIMIT')
      return no('communication with PLC-01 is lost');
    const num = (min: number, max: number) => {
      const v = Number(cmd.value);
      return Number.isFinite(v) && v >= min && v <= max ? v : null;
    };

    switch (cmd.type) {
      case 'ACK_ALARM': {
        const a = acknowledgeAlarm(s.alarms, String(cmd.value), cmd.user.name, s.t);
        if (!a) return no('alarm not found or already acknowledged');
        this.event('ALARM', `${a.id} ${a.name} acknowledged`, a.equipmentId, `${cmd.user.name} (${cmd.user.role})`);
        return ok;
      }
      case 'ACK_ALL': {
        let n = 0;
        for (const a of s.alarms.alarms) if (acknowledgeAlarm(s.alarms, a.id, cmd.user.name, s.t)) n++;
        return n ? ok : no('no unacknowledged alarms');
      }
      case 'SET_ALARM_LIMIT': {
        const def = ALARM_DEFS.find((d) => d.key === cmd.target);
        const r = alarmLimitRange(cmd.target);
        if (!def || !r) return no(`${cmd.target} has no adjustable limit`);
        if (cmd.value === null || cmd.value === '' || cmd.value === undefined) {
          delete this.limitOverrides[def.key];
          this.rebuildAlarmDefs();
          this.event('SIMULATION', `Alarm limit ${def.key} restored to ${def.threshold} ${def.unit}`, def.equipmentId, `${cmd.user.name} (${cmd.user.role})`);
          return ok;
        }
        const v = Number(cmd.value);
        if (!Number.isFinite(v) || v < r.min || v > r.max) return no(`limit must be ${+r.min.toFixed(3)} to ${+r.max.toFixed(3)} ${def.unit}`);
        const before = this.limitOverrides[def.key] ?? def.threshold;
        this.limitOverrides[def.key] = v;
        this.rebuildAlarmDefs();
        this.event('SIMULATION', `Alarm limit ${def.key} changed from ${before} to ${v} ${def.unit}`, def.equipmentId, `${cmd.user.name} (${cmd.user.role})`);
        return ok;
      }
      case 'INJECT_FAULT':
      case 'CLEAR_FAULT': {
        const f = String(cmd.value) as FaultType;
        if (!(INJECTABLE_FAULTS[cmd.target] ?? []).includes(f)) return no(`${f} cannot be injected on ${cmd.target}`);
        const active = this.faultActive(cmd.target, f);
        if (cmd.type === 'INJECT_FAULT' && active) return no('fault already active');
        if (cmd.type === 'CLEAR_FAULT' && !active) return no('fault is not active');
        this.setFault(cmd.target, f, cmd.type === 'INJECT_FAULT', cmd.user.name);
        return ok;
      }
    }

    if (SUBSYSTEM_TARGETS.includes(cmd.target)) return subsystemCommand(this, cmd);

    switch (cmd.target) {
      case 'M-101':
      case 'VFD-101':
      case 'CV-101':
        return this.cmdConveyorDrive(cmd);
      case 'M-201':
      case 'P-201':
        return this.cmdPump(cmd);
      case 'CB-01': {
        if (cmd.type === 'OPEN') {
          if (s.cb01.state !== 'CLOSED') return no('CB-01 is not closed');
          s.cb01.state = 'OPEN';
          return ok;
        }
        if (cmd.type === 'CLOSE') {
          if (s.cb01.state === 'TRIPPED') return no('CB-01 is tripped: reset it first');
          if (s.cb01.state === 'CLOSED') return no('CB-01 is already closed');
          if (!s.grid.available) return no('interlock: no incoming supply on TX-01');
          if (this.faultActive('BUS-01', 'SHORT_CIRCUIT')) return no('interlock: fault still present on the bus');
          s.cb01.state = 'CLOSED';
          return ok;
        }
        if (cmd.type === 'RESET') {
          if (s.cb01.state !== 'TRIPPED') return no('CB-01 is not tripped');
          if (s.tx.thermalPct > 80) return no(`transformer thermal state ${s.tx.thermalPct.toFixed(0)} % must fall below 80 %`);
          s.cb01.state = 'OPEN';
          s.cb01.tripReason = undefined;
          return ok;
        }
        break;
      }
      case 'XV-201':
        if (cmd.type === 'SET_VALVE_POSITION') {
          if (s.lic202.mode === 'AUTO') return no('LIC-202 is in AUTO: switch it to MANUAL first');
          const v = num(0, 100);
          if (v === null) return no('position must be 0 to 100 %');
          s.xv201.pos = v;
          return ok;
        }
        break;
      case 'LIC-202':
        if (cmd.type === 'SET_MODE') {
          const m = String(cmd.value);
          if (m !== 'AUTO' && m !== 'MANUAL') return no('mode must be AUTO or MANUAL');
          if (m === 'AUTO' && s.lt202.quality !== 'GOOD') return no('interlock: LT-202 quality is not GOOD');
          if (m === 'AUTO') s.lic202.pid = trackPid(s.lic202.pid, s.xv201.pos);
          s.lic202.mode = m;
          return ok;
        }
        if (cmd.type === 'SET_LEVEL_SETPOINT') {
          const v = num(20, 85);
          if (v === null) return no('setpoint must be 20 to 85 %');
          s.lic202.sp = v;
          return ok;
        }
        break;
      case 'DV-101':
        if (cmd.type === 'SET_SORTING') {
          s.conveyor.sortingEnabled = Boolean(cmd.value);
          return ok;
        }
        break;
    }
    return no(`${cmd.type} is not supported on ${cmd.target}`);
  }

  private cmdConveyorDrive(cmd: Command): { accepted: boolean; reason?: string } {
    const s = this.s;
    const m = s.m101;
    const no = (reason: string) => ({ accepted: false, reason });
    switch (cmd.type) {
      case 'START':
        if (m.state === 'RUNNING' || m.state === 'STARTING') return no('M-101 is already running');
        if (m.state === 'TRIPPED') return no('M-101 is tripped: reset required');
        if (m.state === 'FAULTED') return no('VFD-101 is faulted: reset required');
        if (m.state === 'STOPPING') return no('M-101 is still stopping');
        if (!s.bus.energized) return no('permissive: MCC-01 is not energized');
        if (s.conveyor.estop) return no('permissive: line emergency stop is latched');
        this.transition('M-101', 'START', `start command from ${cmd.user.name}`);
        s.conveyor.lineRequested = true;
        return { accepted: true };
      case 'STOP':
        if (m.state !== 'RUNNING' && m.state !== 'STARTING') return no('M-101 is not running');
        this.transition('M-101', 'STOP', `stop command from ${cmd.user.name}`);
        s.conveyor.lineRequested = false;
        return { accepted: true };
      case 'RESET':
        if (s.conveyor.estop && cmd.target === 'CV-101') {
          s.conveyor.estop = false;
          return { accepted: true };
        }
        if (m.state === 'TRIPPED') {
          if (m.thermalPct > C.M101.resetThresholdPct)
            return no(`thermal state ${m.thermalPct.toFixed(0)} % must fall below ${C.M101.resetThresholdPct} % before reset`);
          this.transition('M-101', 'RESET', 'overload relay reset');
          return { accepted: true };
        }
        if (m.state === 'FAULTED') {
          if (this.faultActive('VFD-101', 'DRIVE_FAULT')) return no('drive fault is still present');
          if (!s.bus.energized) return no('VFD-101 has no supply');
          this.transition('M-101', 'RESET', 'drive fault reset');
          return { accepted: true };
        }
        return no('nothing to reset');
      case 'SET_SPEED': {
        const v = Number(cmd.value);
        if (!Number.isFinite(v) || v < C.VFD101.minFreq || v > C.VFD101.maxFreq)
          return no(`frequency reference must be ${C.VFD101.minFreq} to ${C.VFD101.maxFreq} Hz`);
        s.vfd.fRef = v;
        return { accepted: true };
      }
      case 'SET_LOAD': {
        const v = Number(cmd.value);
        if (!Number.isFinite(v) || v < 0 || v > 1) return no('extra load must be 0 to 1 pu');
        s.extraLoadPu = v;
        return { accepted: true };
      }
      case 'ESTOP':
        s.conveyor.estop = true;
        s.conveyor.lineRequested = false;
        this.event('PROTECTION', 'Line 1 emergency stop activated', 'CV-101', cmd.user.name);
        return { accepted: true };
      case 'SET_SORTING':
        s.conveyor.sortingEnabled = Boolean(cmd.value);
        return { accepted: true };
      case 'RESET_COUNTERS':
        Object.assign(s.conveyor, { produced: 0, rejected: 0, inspected: 0, deliveredTimes: [], runTime: 0, downtime: 0 });
        return { accepted: true };
    }
    return no(`${cmd.type} is not supported on ${cmd.target}`);
  }

  private cmdPump(cmd: Command): { accepted: boolean; reason?: string } {
    const s = this.s;
    const m = s.m201;
    const no = (reason: string) => ({ accepted: false, reason });
    switch (cmd.type) {
      case 'START':
        if (m.state === 'RUNNING' || m.state === 'STARTING') return no('P-201 is already running');
        if (m.state === 'TRIPPED') return no('M-201 is tripped: reset required');
        if (m.state === 'STOPPING') return no('P-201 is still stopping');
        if (!s.bus.energized) return no('permissive: MCC-01 is not energized');
        if (s.dryRunProtection && levelPct(C.TANK, s.tankA.levelM) < 10) return no('permissive: T-201 below 10 % (dry-run protection)');
        if (levelPct(C.TANK, s.tankB.levelM) >= 90) return no('permissive: T-202 at or above 90 %');
        this.transition('M-201', 'START', `start command from ${cmd.user.name}`);
        return { accepted: true };
      case 'STOP':
        if (m.state !== 'RUNNING' && m.state !== 'STARTING') return no('P-201 is not running');
        this.transition('M-201', 'STOP', `stop command from ${cmd.user.name}`);
        return { accepted: true };
      case 'RESET':
        if (m.state !== 'TRIPPED') return no('M-201 is not tripped');
        if (m.thermalPct > C.M201.resetThresholdPct) return no(`thermal state ${m.thermalPct.toFixed(0)} % must fall below ${C.M201.resetThresholdPct} %`);
        this.transition('M-201', 'RESET', 'overload relay reset');
        return { accepted: true };
    }
    return no(`${cmd.type} is not supported on ${cmd.target}`);
  }

  // ---------------------------------------------------------------- simulation control

  control(c: SimControl, user: UserContext): { accepted: boolean; reason?: string } {
    if (!SIM_CONTROL_ROLES.includes(user.role)) {
      const reason = `role ${user.role} cannot control the simulation`;
      this.event('SIMULATION', `Simulation control ${c.kind} rejected: ${reason}`, undefined, user.name);
      return { accepted: false, reason };
    }
    const who = `${user.name} (${user.role})`;
    switch (c.kind) {
      case 'PAUSE':
        this.paused = true;
        this.event('SIMULATION', 'Simulation paused', undefined, who);
        break;
      case 'RESUME':
        this.paused = false;
        this.event('SIMULATION', 'Simulation resumed', undefined, who);
        break;
      case 'SET_SPEED':
        if (!SPEEDS.includes(c.speed)) return { accepted: false, reason: 'unsupported speed' };
        this.speed = c.speed;
        this.event('SIMULATION', `Simulation speed set to ${c.speed}x`, undefined, who);
        break;
      case 'RESET': {
        const seed = this.s.seed;
        this.s = createBaselineState(seed);
        this.rng = mulberry32(seed);
        this.frozen = null;
        this.warmUp();
        this.event('SIMULATION', 'Simulation reset to baseline', undefined, who);
        break;
      }
      case 'START_SCENARIO': {
        const def = SCENARIO_BY_ID[c.scenarioId];
        if (!def) return { accepted: false, reason: 'unknown scenario' };
        if (this.s.scenario?.status === 'RUNNING') return { accepted: false, reason: 'another scenario is running' };
        this.s.scenario = { scenarioId: def.id, startedAt: this.s.t, elapsed: 0, duration: def.duration, status: 'RUNNING', stepIndex: 0, injected: [] };
        this.event('SIMULATION', `Scenario "${def.name}" started`, undefined, who);
        break;
      }
      case 'STOP_SCENARIO': {
        const sc = this.s.scenario;
        if (!sc) return { accepted: false, reason: 'no scenario' };
        for (const f of sc.injected) this.setFault(f.target, f.fault, false, 'scenario stop');
        if (sc.status === 'RUNNING') sc.status = 'STOPPED';
        this.event('SIMULATION', `Scenario "${SCENARIO_BY_ID[sc.scenarioId].name}" stopped, its faults cleared`, undefined, who);
        break;
      }
    }
    return { accepted: true };
  }

  // ---------------------------------------------------------------- publishing

  clockIso(t = this.s.t) {
    return new Date(CLOCK_BASE_MS + Math.round(t * 1000)).toISOString();
  }

  private readValues(quality: Quality): Record<string, Measurement> {
    const ts = this.clockIso();
    const out: Record<string, Measurement> = {};
    for (const def of TAG_DEFS) {
      let q: Quality = quality;
      if (def.tag === 'LT202_LEVEL') q = this.s.lt202.quality;
      if (def.tag === 'TT301_TEMP') q = this.s.tt301.quality;
      if ((def.tag === 'PE102') && (this.faultActive('PE-102', 'SENSOR_STUCK_ON') || this.faultActive('PE-102', 'SENSOR_STUCK_OFF'))) q = 'GOOD';
      out[def.tag] = { equipmentId: def.equipmentId, tag: def.tag, parameter: def.parameter, value: TAG_READERS[def.tag](this.s), unit: def.unit, timestamp: ts, source: 'SIMULATION', quality: q };
    }
    return out;
  }

  private readEquipment(): Record<string, EquipmentStatus> {
    const s = this.s;
    const en = s.bus.energized;
    const lv = (lvl: number) => (lvl < 15 ? 'LOW' : lvl > 85 ? 'HIGH' : 'NORMAL');
    const st = (id: string, state: string, energized: boolean, anim?: EquipmentStatus['anim'], mode?: EquipmentStatus['mode']): EquipmentStatus => ({
      id,
      state,
      energized,
      activeFaults: s.faults[id] ?? [],
      anim,
      mode,
    });
    const jam = this.faultActive('CV-101', 'CONVEYOR_JAM');
    const belt = beltSpeed(C.CV101, jam ? 0 : s.m101.rpm);
    const la = levelPct(C.TANK, s.tankA.levelM);
    const lb = levelPct(C.TANK, s.tankB.levelM);
    const list: EquipmentStatus[] = [
      st('GRID-01', s.grid.available ? 'AVAILABLE' : 'FAILED', s.grid.available),
      st('TX-01', s.grid.available ? 'ENERGIZED' : 'DE-ENERGIZED', s.grid.available, { level: s.bus.txLoadingPct / 100 }),
      st('CB-01', s.cb01.state, en),
      st('BUS-01', en ? 'ENERGIZED' : 'DE-ENERGIZED', en),
      st('MCC-01', en ? 'ENERGIZED' : 'DE-ENERGIZED', en),
      st('AUX-01', en ? 'ENERGIZED' : 'DE-ENERGIZED', en),
      st('VFD-101', s.m101.state === 'FAULTED' ? 'FAULTED' : !en ? 'NO SUPPLY' : s.vfd.fOut > 0 ? 'RUNNING' : 'READY', en, { speed: s.vfd.fOut / 50 }),
      st('M-101', s.m101.state, en && s.vfd.fOut > 0, { speed: s.m101.rpm / C.M101.ratedRpm }),
      st('M-201', s.m201.state, en && (s.m201.state === 'RUNNING' || s.m201.state === 'STARTING'), { speed: s.m201.rpm / C.M201.ratedRpm }),
      st('P-201', s.pump.dryRunning ? 'DRY RUN' : s.m201.rpm > 100 ? 'RUNNING' : 'STOPPED', en, { speed: s.m201.rpm / C.M201.ratedRpm, flow: s.pump.flow / 25 }),
      st('T-201', lv(la), true, { level: la / 100 }),
      st('T-202', lv(lb), true, { level: lb / 100, flow: lb > 5 ? 1 : 0 }),
      st('XV-200', s.xv200.open ? 'OPEN' : 'CLOSED', true, { position: s.xv200.open ? 1 : 0, flow: s.xv200.open && !this.faultActive('T-201', 'LOW_SUCTION') ? 1 : 0 }),
      st('XV-201', s.xv201.pos > 1 ? 'OPEN' : 'CLOSED', true, { position: s.xv201.pos / 100, flow: s.ft202 / 25 }, s.lic202.mode),
      st('LIC-202', s.lic202.mode === 'AUTO' ? (s.lt202.quality === 'GOOD' ? 'AUTO' : 'HOLD') : 'MANUAL', true, undefined, s.lic202.mode),
      st('CV-101', s.conveyor.estop ? 'E-STOP' : jam || s.conveyor.stallTimer >= 3 ? 'JAMMED' : belt > 0.01 ? 'RUNNING' : 'STOPPED', en, { speed: belt / C.CV101.ratedSpeed }),
      st('PE-101', s.conveyor.pe101 ? 'ON' : 'OFF', true),
      st('PE-102', s.conveyor.pe102 ? 'ON' : 'OFF', true),
      st('DV-101', this.faultActive('DV-101', 'ACTUATOR_FAILURE') ? 'FAULTED' : s.conveyor.sortingEnabled ? 'SORTING' : 'BYPASS', true),
      st('PLC-01', s.plcOnline ? 'RUN' : 'COMMS LOST', true),
      ...subsystemEquipment(this),
    ];
    return Object.fromEntries(list.map((e) => [e.id, e]));
  }

  snapshot(): PlantSnapshot {
    const s = this.s;
    const equipment = this.frozen ? this.frozen.equipment : this.readEquipment();
    const values = this.frozen
      ? Object.fromEntries(Object.entries(this.frozen.values).map(([k, v]) => [k, { ...v, quality: 'BAD' as Quality }]))
      : this.readValues('GOOD');
    // PLC-01 status itself is always visible to SCADA.
    equipment['PLC-01'] = { ...equipment['PLC-01'], state: s.plcOnline ? 'RUN' : 'COMMS LOST' };
    const counted = ['M-101', 'M-201', 'P-201', 'CV-101', 'VFD-101', 'CB-01', 'XV-200', 'XV-201', 'DV-101', 'LIC-202', 'PLC-01', 'AG-301', 'H-301', 'TCV-301', 'TIC-301', 'G-01', 'ATS-01', 'C-401', 'P-401', 'CT-401'];
    let running = 0, stopped = 0, faulted = 0, unavailable = 0;
    for (const id of counted) {
      const e = equipment[id];
      if (['TRIPPED', 'FAULTED', 'FAILED', 'DRY RUN', 'JAMMED', 'E-STOP', 'HOLD', 'LOCKED OUT'].includes(e.state)) faulted++;
      else if (['UNAVAILABLE', 'NO SUPPLY', 'COMMS LOST'].includes(e.state)) unavailable++;
      else if (['RUNNING', 'STARTING', 'CLOSED', 'OPEN', 'SORTING', 'AUTO', 'RUN', 'READY', 'HEATING', 'UTILITY', 'GENERATOR'].includes(e.state) && !(id === 'CB-01' && e.state !== 'CLOSED')) running++;
      else stopped++;
    }
    return {
      seq: s.seq,
      simTime: s.t,
      simClockIso: this.clockIso(),
      paused: this.paused,
      speed: this.speed,
      equipment,
      values,
      alarms: visibleAlarms(s.alarms).concat(s.alarms.alarms.filter((a) => a.state === 'CLEARED_ACK').slice(0, 50)),
      events: s.events.slice(0, 200),
      products: this.frozen ? [] : s.conveyor.products.map((p) => ({ ...p })),
      kpis: {
        demandKw: s.bus.kw,
        energyKwh: s.energyKwh,
        productionRate: s.conveyor.deliveredTimes.length * 60,
        produced: s.conveyor.produced,
        rejected: s.conveyor.rejected,
        equipmentTotal: counted.length,
        running,
        stopped,
        faulted,
        unavailable,
      },
      scenario: s.scenario ? { scenarioId: s.scenario.scenarioId, startedAt: s.scenario.startedAt, elapsed: s.scenario.elapsed, duration: s.scenario.duration, status: s.scenario.status } : null,
      plcOnline: s.plcOnline,
      alarmLimits: { ...this.limitOverrides },
    };
  }
}
