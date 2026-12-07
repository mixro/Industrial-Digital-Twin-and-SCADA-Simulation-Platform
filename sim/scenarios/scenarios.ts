import type { DepartmentId, FaultType } from '../../src/types/contracts';

export type ScenarioAction =
  | { kind: 'INJECT'; target: string; fault: FaultType }
  | { kind: 'CLEAR'; target: string; fault: FaultType };

export interface ScenarioDef {
  id: string;
  name: string;
  department: DepartmentId;
  description: string;
  expected: string;
  affected: string[];
  /** Total scenario window in simulated seconds. */
  duration: number;
  steps: { at: number; action: ScenarioAction }[];
  /** Tags worth watching for this scenario, used by the lab and run comparison. */
  watch: string[];
}

/** The ten predefined scenarios from requirements section 4.2, page 11. */
export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'power-interruption',
    name: 'Plant power interruption',
    department: 'electrical',
    description: 'The utility supply fails for 20 s, then returns.',
    expected:
      'Bus de-energizes, M-101, M-201 and AG-301 coast to stop, production stops, Critical alarm. G-01 starts and ATS-01 moves the bus to the generator after about 13 s; utility auxiliaries restart by themselves, but process motors stay stopped until an operator restarts them. 10 s after the utility returns, ATS-01 transfers back. Set ATS-01 to MANUAL first to see a blackout without backup.',
    affected: ['GRID-01', 'BUS-01', 'MCC-01', 'G-01', 'ATS-01', 'M-101', 'M-201', 'P-201', 'CV-101'],
    duration: 60,
    steps: [
      { at: 5, action: { kind: 'INJECT', target: 'GRID-01', fault: 'GRID_FAILURE' } },
      { at: 25, action: { kind: 'CLEAR', target: 'GRID-01', fault: 'GRID_FAILURE' } },
    ],
    watch: ['BUS01_VLL', 'G01_KW', 'M101_SPEED', 'CV101_RATE'],
  },
  {
    id: 'transformer-overload',
    name: 'Transformer overload',
    department: 'electrical',
    description: 'A 230 kW load bank is switched onto the bus.',
    expected: 'Loading rises above 100 %, thermal state climbs, High alarm, and CB-01 trips on transformer overload if left on.',
    affected: ['TX-01', 'CB-01', 'BUS-01'],
    duration: 150,
    steps: [{ at: 5, action: { kind: 'INJECT', target: 'TX-01', fault: 'TRANSFORMER_OVERLOAD' } }],
    watch: ['TX01_LOAD', 'TX01_THERMAL', 'BUS01_VLL', 'BUS01_P'],
  },
  {
    id: 'motor-overload',
    name: 'Motor overload and trip',
    department: 'motors',
    description: 'The conveyor load rises by 80 % of M-101 rated torque.',
    expected: 'M-101 current rises, the thermal state climbs past 85 % (pre-alarm), the overload relay trips, the conveyor stops and production falls.',
    affected: ['M-101', 'VFD-101', 'CV-101', 'PE-102'],
    duration: 90,
    steps: [{ at: 5, action: { kind: 'INJECT', target: 'M-101', fault: 'MOTOR_OVERLOAD' } }],
    watch: ['M101_CURRENT', 'M101_THERMAL', 'M101_SPEED', 'CV101_RATE'],
  },
  {
    id: 'pump-dry-run',
    name: 'Pump dry running',
    department: 'fluid',
    description: 'The make-up supply to T-201 fails, so the source tank drains.',
    expected: 'T-201 level falls, low and low-low alarms, dry-run protection stops P-201 before damage.',
    affected: ['XV-200', 'T-201', 'P-201', 'T-202'],
    duration: 600,
    steps: [{ at: 2, action: { kind: 'INJECT', target: 'T-201', fault: 'LOW_SUCTION' } }],
    watch: ['LT201_LEVEL', 'FT201_FLOW', 'PT201_PRESS', 'M201_CURRENT'],
  },
  {
    id: 'pipeline-blockage',
    name: 'Pipeline blockage',
    department: 'fluid',
    description: 'The discharge line of P-201 becomes blocked.',
    expected: 'Flow collapses, discharge pressure rises toward shut-off head, pump power drops, low-flow and high-pressure alarms, T-202 level falls.',
    affected: ['P-201', 'XV-201', 'T-202'],
    duration: 120,
    steps: [{ at: 5, action: { kind: 'INJECT', target: 'P-201', fault: 'BLOCKED_DISCHARGE' } }],
    watch: ['FT201_FLOW', 'PT201_PRESS', 'M201_CURRENT', 'LT202_LEVEL'],
  },
  {
    id: 'tank-high-level',
    name: 'Tank high-level condition',
    department: 'fluid',
    description: 'LT-202 sticks at its current reading, so LIC-202 keeps feeding T-202.',
    expected: 'The controller sees no change and opens XV-201, the real level climbs, LSHH-202 trips P-201 at 95 %.',
    affected: ['LIC-202', 'XV-201', 'T-202', 'P-201'],
    duration: 600,
    steps: [{ at: 2, action: { kind: 'INJECT', target: 'T-202', fault: 'SENSOR_STUCK' } }],
    watch: ['LT202_LEVEL', 'T202_LEVEL_TRUE', 'XV201_POS', 'FT201_FLOW'],
  },
  {
    id: 'conveyor-jam',
    name: 'Conveyor jam',
    department: 'production',
    description: 'A product jams CV-101.',
    expected: 'The belt stalls, M-101 current rises under stall prevention, jam alarm, production stops, then the overload relay trips.',
    affected: ['CV-101', 'M-101', 'VFD-101', 'PE-102'],
    duration: 90,
    steps: [{ at: 5, action: { kind: 'INJECT', target: 'CV-101', fault: 'CONVEYOR_JAM' } }],
    watch: ['CV101_SPEED', 'M101_CURRENT', 'M101_THERMAL', 'CV101_RATE'],
  },
  {
    id: 'cooling-failure',
    name: 'Cooling failure and temperature rise',
    department: 'thermal',
    description: 'Cooling water pump P-401 fails while TK-301 is running its process.',
    expected:
      'Cooling water flow is lost. TIC-301 opens TCV-301 fully and switches the heater off, but the process heat has nowhere to go: TK-301 rises past 70 °C (High alarm) and at 80 °C TSHH-301 stops AG-301 and locks out the heater. Without cooling water the compressor trips about a minute later.',
    affected: ['P-401', 'TK-301', 'TCV-301', 'TIC-301', 'AG-301', 'C-401'],
    duration: 900,
    steps: [{ at: 5, action: { kind: 'INJECT', target: 'P-401', fault: 'COOLING_FAILURE' } }],
    watch: ['TT301_TEMP', 'TCV301_POS', 'FT401_FLOW', 'TK301_RATE'],
  },
  {
    id: 'sensor-failure',
    name: 'Instrument sensor failure',
    department: 'instrumentation',
    description: 'LT-202 fails low (signal below 4 mA, quality BAD).',
    expected: 'LT-202 reads 0 % with BAD quality, LIC-202 detects it and holds its output instead of opening the valve, Medium alarm.',
    affected: ['LIC-202', 'T-202', 'XV-201'],
    duration: 60,
    steps: [{ at: 5, action: { kind: 'INJECT', target: 'T-202', fault: 'SENSOR_FAIL_LOW' } }],
    watch: ['LT202_LEVEL', 'T202_LEVEL_TRUE', 'XV201_POS', 'LIC202_OUT'],
  },
  {
    id: 'comms-loss',
    name: 'Controller communication loss',
    department: 'instrumentation',
    description: 'SCADA loses communication with PLC-01 for 30 s.',
    expected: 'Values freeze and show BAD quality, commands are rejected, Critical alarm. The PLC keeps controlling the plant.',
    affected: ['PLC-01'],
    duration: 45,
    steps: [
      { at: 5, action: { kind: 'INJECT', target: 'PLC-01', fault: 'COMMS_LOSS' } },
      { at: 35, action: { kind: 'CLEAR', target: 'PLC-01', fault: 'COMMS_LOSS' } },
    ],
    watch: ['M101_SPEED', 'LT202_LEVEL', 'BUS01_P'],
  },
];

export const SCENARIO_BY_ID = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));

/** Faults that may be injected per equipment from the Simulation Lab (manual fault injection). */
export const INJECTABLE_FAULTS: Record<string, FaultType[]> = {
  'GRID-01': ['GRID_FAILURE', 'UNDERVOLTAGE', 'OVERVOLTAGE', 'FREQUENCY_DEVIATION'],
  'BUS-01': ['PHASE_LOSS', 'EARTH_FAULT', 'SHORT_CIRCUIT'],
  'TX-01': ['TRANSFORMER_OVERLOAD'],
  'M-101': ['MOTOR_OVERLOAD', 'LOCKED_ROTOR', 'EXCESS_VIBRATION'],
  'VFD-101': ['DRIVE_FAULT'],
  'M-201': ['MOTOR_OVERLOAD', 'LOCKED_ROTOR'],
  'P-201': ['PUMP_FAILURE', 'BLOCKED_DISCHARGE', 'PIPE_LEAK'],
  'T-201': ['LOW_SUCTION'],
  'T-202': ['SENSOR_FAIL_LOW', 'SENSOR_FAIL_HIGH', 'SENSOR_STUCK'],
  'CV-101': ['CONVEYOR_JAM'],
  'PE-102': ['SENSOR_STUCK_ON', 'SENSOR_STUCK_OFF'],
  'DV-101': ['ACTUATOR_FAILURE'],
  'PLC-01': ['COMMS_LOSS'],
  'TK-301': ['OVERTEMPERATURE'],
  'TT-301': ['SENSOR_FAIL_LOW', 'SENSOR_FAIL_HIGH'],
  'H-301': ['HEATER_FAILURE'],
  'TCV-301': ['ACTUATOR_FAILURE'],
  'G-01': ['GENERATOR_FAIL_TO_START'],
  'C-401': ['COMPRESSOR_FAILURE'],
  'R-401': ['AIR_LEAK'],
  'P-401': ['COOLING_FAILURE'],
  'CT-401': ['FAN_FAILURE'],
};
