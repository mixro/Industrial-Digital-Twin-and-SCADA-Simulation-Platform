import type {
  BreakerState,
  ControlMode,
  FaultType,
  MotorState,
  PlantEvent,
  Quality,
  ScenarioRunState,
} from '../../src/types/contracts';
import type { MotorStepOutput } from '../models/motor';
import type { PumpOutput } from '../models/pump';
import type { ConveyorState } from '../models/conveyor';
import type { BusResult } from '../models/electrical';
import type { PidState } from '../control/pid';
import type { AlarmEngineState } from '../alarms/alarmEngine';

/** Simple fixed-speed auxiliary drive (agitator, utility pump, compressor, fan). */
export interface AuxDrive {
  state: MotorState;
  /** The drive should be running (operator request). Survives a supply loss for auto-restart. */
  requested: boolean;
  timer: number;
  autoRestart: boolean;
  tripReason?: string;
}

export type GenState = 'STANDBY' | 'CRANKING' | 'RAMPING' | 'RUNNING' | 'COOLDOWN' | 'FAILED';

export interface MotorRuntime {
  state: MotorState;
  rpm: number;
  thermalPct: number;
  out: MotorStepOutput;
  vibration: number;
  tripReason?: string;
}

/** Complete authoritative plant state. Only the engine mutates it. */
export interface PlantState {
  t: number;
  seq: number;
  seed: number;
  faults: Record<string, FaultType[]>;

  grid: { available: boolean; voltagePu: number; freq: number };
  cb01: { state: BreakerState; tripReason?: string; uvTimer: number };
  bus: BusResult & { energized: boolean; freq: number; unbalancePct: number };
  tx: { thermalPct: number };
  loadBank: boolean;
  energyKwh: number;

  vfd: { fRef: number; fOut: number; faultReason?: string };
  m101: MotorRuntime;
  m201: MotorRuntime;
  extraLoadPu: number; // operator-applied extra mechanical load on CV-101

  pump: PumpOutput & { dryTimer: number; dryRunning: boolean };
  tankA: { levelM: number };
  tankB: { levelM: number; overflowing: boolean };
  ft202: number; // flow arriving at T-202 (m³/h)
  xv200: { open: boolean };
  xv201: { pos: number };
  lic202: { mode: ControlMode; sp: number; pid: PidState };
  lt202: { value: number; quality: Quality; stuckAt: number | null };
  dryRunProtection: boolean;

  conveyor: ConveyorState & {
    sortingEnabled: boolean;
    estop: boolean;
    produced: number;
    rejected: number;
    inspected: number;
    deliveredTimes: number[];
    runTime: number;
    downtime: number;
    stallTimer: number;
    lastCountAt: number;
    lineRequested: boolean;
  };

  // Thermal process (TK-301)
  tk301: { tempC: number; qHeater: number; qProcess: number; qCooling: number; qLoss: number; ratePerMin: number; tshh: boolean };
  tt301: { value: number; quality: Quality };
  tic301: { mode: ControlMode; sp: number; pid: PidState };
  h301: { pct: number };
  tcv301: { pos: number };
  ag301: AuxDrive;

  // Utilities
  gen: { state: GenState; timer: number; attempts: number; fuelL: number; kw: number; kvar: number; loadPct: number; voltagePu: number; freq: number; testRun: boolean; overloadTimer: number; failReason?: string };
  ats: { mode: ControlMode; source: 'UTILITY' | 'GENERATOR'; lostTimer: number; okTimer: number; readyTimer: number };
  c401: AuxDrive & { loaded: boolean; hotTimer: number };
  air: { pressBarG: number; qIn: number; qOut: number };
  p401: AuxDrive & { flowFrac: number };
  ct401: AuxDrive;
  cw: { supplyC: number; returnC: number; dutyKw: number };

  plcOnline: boolean;
  /** Values frozen at the moment comms were lost, shown with BAD quality. */
  frozenValues: Record<string, number | boolean> | null;

  alarms: AlarmEngineState;
  events: PlantEvent[];
  eventSeq: number;
  scenario: (ScenarioRunState & { stepIndex: number; injected: { target: string; fault: FaultType }[] }) | null;
}

export const hasFault = (s: PlantState, id: string, f: FaultType) => (s.faults[id] ?? []).includes(f);
