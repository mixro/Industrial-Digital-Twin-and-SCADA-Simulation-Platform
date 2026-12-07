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

  plcOnline: boolean;
  /** Values frozen at the moment comms were lost, shown with BAD quality. */
  frozenValues: Record<string, number | boolean> | null;

  alarms: AlarmEngineState;
  events: PlantEvent[];
  eventSeq: number;
  scenario: (ScenarioRunState & { stepIndex: number; injected: { target: string; fault: FaultType }[] }) | null;
}

export const hasFault = (s: PlantState, id: string, f: FaultType) => (s.faults[id] ?? []).includes(f);
