/**
 * Shared contracts between the UI and the simulation engine (requirements sections 7 to 9).
 * These types are the only thing the UI and the engine both know about. A future backend
 * that speaks the same contracts can replace the in-browser engine without UI changes.
 */

export type Quality = 'GOOD' | 'UNCERTAIN' | 'BAD' | 'UNAVAILABLE';
export type DataSourceKind = 'SIMULATION' | 'OPC_UA' | 'MODBUS' | 'MQTT' | 'MANUAL';

export type DepartmentId =
  | 'electrical'
  | 'motors'
  | 'fluid'
  | 'production'
  | 'thermal'
  | 'utilities'
  | 'instrumentation';

export type Role = 'Viewer' | 'Operator' | 'Simulation Engineer' | 'Administrator';

export interface UserContext {
  name: string;
  role: Role;
}

/** Measurement in the section 7 data contract shape. */
export interface Measurement {
  equipmentId: string;
  tag: string;
  parameter: string;
  value: number | boolean;
  unit: string;
  /** ISO timestamp on the simulation clock. */
  timestamp: string;
  source: DataSourceKind;
  quality: Quality;
}

export type ValueKind = 'measured' | 'calculated' | 'estimated';

/** Static metadata for a tag (section 7, "measurement metadata"). */
export interface TagDef {
  tag: string;
  equipmentId: string;
  parameter: string;
  description: string;
  unit: string;
  precision: number;
  min: number;
  max: number;
  kind: ValueKind;
  /** 'analog' values are numbers, 'digital' values are booleans. */
  signal: 'analog' | 'digital';
  io?: 'AI' | 'AO' | 'DI' | 'DO';
  /** Expected update interval in seconds. */
  updateInterval: number;
}

export type MotorState = 'STOPPED' | 'STARTING' | 'RUNNING' | 'STOPPING' | 'TRIPPED' | 'FAULTED' | 'UNAVAILABLE';
export type BreakerState = 'OPEN' | 'CLOSED' | 'TRIPPED';
export type ControlMode = 'AUTO' | 'MANUAL';

export type EquipmentType =
  | 'grid'
  | 'transformer'
  | 'breaker'
  | 'busbar'
  | 'mcc'
  | 'motor'
  | 'vfd'
  | 'pump'
  | 'tank'
  | 'valve'
  | 'conveyor'
  | 'sensor'
  | 'diverter'
  | 'controller'
  | 'load'
  | 'vessel'
  | 'heater'
  | 'agitator'
  | 'generator'
  | 'ats'
  | 'compressor'
  | 'receiver'
  | 'cooling_tower'
  | 'fan';

export interface RatedValue {
  value: number;
  unit: string;
}

export interface EquipmentDef {
  id: string;
  name: string;
  type: EquipmentType;
  department: DepartmentId;
  location: string;
  description: string;
  /** Equipment that must be available for this one to operate (upstream dependencies). */
  dependsOn: string[];
  ratings: Record<string, RatedValue>;
  modelSource: string;
}

/** Live status of one piece of equipment, as published by the engine. */
export interface EquipmentStatus {
  id: string;
  /** Discrete state: a MotorState, BreakerState or a type-specific state such as 'ENERGIZED'. */
  state: string;
  mode?: ControlMode;
  energized: boolean;
  activeFaults: FaultType[];
  /** Normalized presentation hints for animation (0..1), never physics. */
  anim?: { speed?: number; level?: number; position?: number; flow?: number };
}

export type CommandType =
  | 'START'
  | 'STOP'
  | 'RESET'
  | 'OPEN'
  | 'CLOSE'
  | 'SET_SPEED'
  | 'SET_VALVE_POSITION'
  | 'SET_LEVEL_SETPOINT'
  | 'SET_SETPOINT'
  | 'SET_OUTPUT'
  | 'SET_MODE'
  | 'SET_LOAD'
  | 'SET_SORTING'
  | 'RESET_COUNTERS'
  | 'ESTOP'
  | 'INJECT_FAULT'
  | 'CLEAR_FAULT'
  | 'ACK_ALARM'
  | 'ACK_ALL'
  | 'SET_ALARM_LIMIT';

export interface Command {
  id: string;
  target: string;
  type: CommandType;
  value?: number | string | boolean;
  user: UserContext;
}

export interface CommandResult {
  commandId: string;
  accepted: boolean;
  reason?: string;
  simTime: number;
}

export type FaultType =
  | 'GRID_FAILURE'
  | 'UNDERVOLTAGE'
  | 'OVERVOLTAGE'
  | 'FREQUENCY_DEVIATION'
  | 'PHASE_LOSS'
  | 'EARTH_FAULT'
  | 'SHORT_CIRCUIT'
  | 'TRANSFORMER_OVERLOAD'
  | 'MOTOR_OVERLOAD'
  | 'LOCKED_ROTOR'
  | 'DRIVE_FAULT'
  | 'COMMS_LOSS'
  | 'EXCESS_VIBRATION'
  | 'PUMP_FAILURE'
  | 'BLOCKED_DISCHARGE'
  | 'PIPE_LEAK'
  | 'LOW_SUCTION'
  | 'SENSOR_FAIL_LOW'
  | 'SENSOR_FAIL_HIGH'
  | 'SENSOR_STUCK'
  | 'CONVEYOR_JAM'
  | 'SENSOR_STUCK_ON'
  | 'SENSOR_STUCK_OFF'
  | 'ACTUATOR_FAILURE'
  | 'OVERTEMPERATURE'
  | 'COOLING_FAILURE'
  | 'HEATER_FAILURE'
  | 'GENERATOR_FAIL_TO_START'
  | 'COMPRESSOR_FAILURE'
  | 'AIR_LEAK'
  | 'FAN_FAILURE';

export type AlarmPriority = 'Critical' | 'High' | 'Medium' | 'Low';
export type AlarmState = 'ACTIVE_UNACK' | 'ACTIVE_ACK' | 'CLEARED_UNACK' | 'CLEARED_ACK';

export interface Alarm {
  id: string;
  /** Stable definition key, e.g. "M-101.OVERLOAD_TRIP". */
  key: string;
  equipmentId: string;
  department: DepartmentId;
  name: string;
  description: string;
  priority: AlarmPriority;
  state: AlarmState;
  raisedAt: number;
  clearedAt?: number;
  ackedAt?: number;
  ackedBy?: string;
  value: number | null;
  threshold: number | null;
  unit: string;
}

export type EventType = 'EQUIPMENT' | 'COMMAND' | 'ALARM' | 'FAULT' | 'INTERLOCK' | 'PROTECTION' | 'SIMULATION';

export interface PlantEvent {
  id: string;
  simTime: number;
  type: EventType;
  equipmentId?: string;
  message: string;
  user?: string;
}

export interface ProductItem {
  id: number;
  /** Position along the conveyor in metres. */
  x: number;
  reject: boolean;
}

export interface PlantKpis {
  demandKw: number;
  energyKwh: number;
  productionRate: number;
  produced: number;
  rejected: number;
  equipmentTotal: number;
  running: number;
  stopped: number;
  faulted: number;
  unavailable: number;
}

export interface ScenarioRunState {
  scenarioId: string;
  startedAt: number;
  elapsed: number;
  duration: number;
  status: 'RUNNING' | 'COMPLETED' | 'STOPPED';
}

export interface PlantSnapshot {
  seq: number;
  /** Seconds since the simulation started. */
  simTime: number;
  /** Wall-clock-like ISO time on the simulation clock. */
  simClockIso: string;
  paused: boolean;
  speed: number;
  equipment: Record<string, EquipmentStatus>;
  /** Latest value for every tag, keyed by tag. */
  values: Record<string, Measurement>;
  alarms: Alarm[];
  events: PlantEvent[];
  products: ProductItem[];
  kpis: PlantKpis;
  scenario: ScenarioRunState | null;
  plcOnline: boolean;
  /** Alarm thresholds changed from their engineered defaults, keyed by alarm definition key. */
  alarmLimits: Record<string, number>;
}
