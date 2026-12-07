import type { EquipmentDef } from '../../src/types/contracts';
import type { MotorParams } from '../models/motor';
import type { PumpParams } from '../models/pump';
import type { TankParams } from '../models/tank';
import type { ConveyorParams } from '../models/conveyor';
import type { PidParams } from '../control/pid';

/**
 * Plant definition for the initial demonstration facility (requirements section 18).
 * Every number carries its unit in the name or comment. Changing this file changes the plant.
 */

export const NOMINAL_V = 400; // V line-to-line, 3-phase, 50 Hz
export const NOMINAL_F = 50; // Hz
export const TX_KVA = 250; // kVA, 11 / 0.4 kV
export const TX_IMPEDANCE_PU = 0.04;
export const TX_THERMAL_TAU = 120; // s, accelerated for training
export const AUX_LOAD_KW = 42; // lighting, HVAC, IT (kW)
export const AUX_LOAD_PF = 0.9;
export const LOAD_BANK_KW = 230; // simulated extra load used by the transformer overload scenario
export const VFD_INPUT_PF = 0.95;

export const M101: MotorParams = {
  ratedKw: 11,
  ratedVoltage: 400,
  ratedCurrent: 21.5,
  ratedFreq: 50,
  poles: 4,
  ratedRpm: 1465,
  efficiency: 0.91,
  noLoadCurrentPu: 0.38,
  breakdownTorquePu: 2.6,
  inertia: 1.4,
  thermalTau: 60, // accelerated thermal time constant for training (a real 11 kW motor is ~10x slower)
  overloadPickupPu: 1.15,
  resetThresholdPct: 60,
  baseVibration: 1.8,
};

export const M201: MotorParams = {
  ratedKw: 4,
  ratedVoltage: 400,
  ratedCurrent: 7.9,
  ratedFreq: 50,
  poles: 2,
  ratedRpm: 2905,
  efficiency: 0.88,
  noLoadCurrentPu: 0.34,
  breakdownTorquePu: 2.8,
  inertia: 0.06,
  thermalTau: 240,
  overloadPickupPu: 1.15,
  resetThresholdPct: 60,
  baseVibration: 2.2,
};

export const VFD101 = {
  minFreq: 10, // Hz, configured reference limits
  maxFreq: 50,
  accelTime: 5, // s from 0 to 50 Hz
  decelTime: 5, // s from 50 to 0 Hz
  currentLimitPu: 1.5, // stall prevention: ramp holds above this
  undervoltageTripPu: 0.8,
};

export const P201: PumpParams = {
  shutoffHead: 32,
  ratedRpm: 2905,
  pumpCoeff: 0.0128,
  staticHead: 4,
  pipeCoeff: 0.02,
  valveCoeffOpen: 0.0104,
  efficiency: 0.66,
  flowTau: 1.2,
};

export const TANK: TankParams = { area: 4, height: 2.5 }; // 10 m³
export const MAKEUP_FLOW = 16; // m³/h into T-201 when XV-200 is open
export const PROCESS_DEMAND = 15; // m³/h drawn from T-202 by the process
export const LEAK_FRACTION = 0.3; // share of pump flow lost through a simulated pipe leak

export const LIC202: PidParams = { kp: 4, ti: 40, td: 0, outMin: 0, outMax: 100 };

export const CV101: ConveyorParams = {
  length: 6,
  ratedSpeed: 0.5,
  motorRatedRpm: 1465,
  spacing: 0.8,
  productLength: 0.2,
  inspectAt: 2.5,
  divertAt: 4.0,
  countAt: 5.4,
};
export const CONVEYOR_BASE_LOAD_PU = 0.5; // belt friction torque as a share of M-101 rated torque
export const CONVEYOR_PER_PRODUCT_PU = 0.012;
export const REJECT_PROBABILITY = 0.04;
export const DEFAULT_SEED = 4217;

export const EQUIPMENT: EquipmentDef[] = [
  { id: 'GRID-01', name: 'Utility grid incomer', type: 'grid', department: 'electrical', location: 'Substation', description: '11 kV utility supply', dependsOn: [], ratings: { voltage: { value: 11, unit: 'kV' }, frequency: { value: 50, unit: 'Hz' } }, modelSource: 'Ideal source with fault overrides' },
  { id: 'TX-01', name: 'Main transformer', type: 'transformer', department: 'electrical', location: 'Substation', description: '11 / 0.4 kV Dyn11', dependsOn: ['GRID-01'], ratings: { power: { value: TX_KVA, unit: 'kVA' }, impedance: { value: 4, unit: '%' } }, modelSource: 'Regulation + thermal accumulator' },
  { id: 'CB-01', name: 'Main incomer breaker', type: 'breaker', department: 'electrical', location: 'Main switchboard', description: 'ACB with overcurrent and undervoltage release', dependsOn: ['TX-01'], ratings: { current: { value: 400, unit: 'A' } }, modelSource: 'Discrete state + abstracted protection' },
  { id: 'BUS-01', name: 'Main LV busbar', type: 'busbar', department: 'electrical', location: 'Main switchboard', description: '400 V 3-phase busbar', dependsOn: ['CB-01'], ratings: { voltage: { value: 400, unit: 'V' } }, modelSource: 'Balanced P/Q summation' },
  { id: 'MCC-01', name: 'Motor control centre', type: 'mcc', department: 'electrical', location: 'MCC room', description: 'Feeds M-101 (via VFD-101) and M-201 (DOL)', dependsOn: ['BUS-01'], ratings: { current: { value: 125, unit: 'A' } }, modelSource: 'Follows bus state' },
  { id: 'AUX-01', name: 'Auxiliary loads', type: 'load', department: 'electrical', location: 'Plant-wide', description: 'Lighting, HVAC and IT', dependsOn: ['BUS-01'], ratings: { power: { value: AUX_LOAD_KW, unit: 'kW' } }, modelSource: 'Constant P, PF 0.9' },
  { id: 'VFD-101', name: 'Conveyor drive VFD', type: 'vfd', department: 'motors', location: 'MCC room', description: 'V/f inverter, 15 kW', dependsOn: ['MCC-01'], ratings: { power: { value: 15, unit: 'kW' }, maxFreq: { value: 50, unit: 'Hz' } }, modelSource: 'Frequency ramp + stall prevention' },
  { id: 'M-101', name: 'Conveyor drive motor', type: 'motor', department: 'motors', location: 'Line 1', description: '11 kW 4-pole induction motor', dependsOn: ['VFD-101'], ratings: { power: { value: M101.ratedKw, unit: 'kW' }, current: { value: M101.ratedCurrent, unit: 'A' }, speed: { value: M101.ratedRpm, unit: 'rpm' }, poles: { value: 4, unit: '' } }, modelSource: 'Kloss torque, inertia, I²t thermal' },
  { id: 'M-201', name: 'Transfer pump motor', type: 'motor', department: 'motors', location: 'Pump house', description: '4 kW 2-pole induction motor, DOL starter', dependsOn: ['MCC-01'], ratings: { power: { value: M201.ratedKw, unit: 'kW' }, current: { value: M201.ratedCurrent, unit: 'A' }, speed: { value: M201.ratedRpm, unit: 'rpm' }, poles: { value: 2, unit: '' } }, modelSource: 'Kloss torque, inertia, I²t thermal' },
  { id: 'P-201', name: 'Transfer pump', type: 'pump', department: 'fluid', location: 'Pump house', description: 'Centrifugal, T-201 to T-202', dependsOn: ['M-201', 'T-201'], ratings: { flow: { value: 25, unit: 'm³/h' }, head: { value: 24, unit: 'm' } }, modelSource: 'Pump curve vs system curve' },
  { id: 'T-201', name: 'Source tank', type: 'tank', department: 'fluid', location: 'Pump house', description: 'Raw water, fed by make-up valve XV-200', dependsOn: [], ratings: { volume: { value: 10, unit: 'm³' }, height: { value: 2.5, unit: 'm' } }, modelSource: 'Mass balance' },
  { id: 'T-202', name: 'Process tank', type: 'tank', department: 'fluid', location: 'Process area', description: 'Supplies the process at 15 m³/h', dependsOn: ['P-201'], ratings: { volume: { value: 10, unit: 'm³' }, height: { value: 2.5, unit: 'm' } }, modelSource: 'Mass balance' },
  { id: 'XV-200', name: 'Make-up valve', type: 'valve', department: 'fluid', location: 'Pump house', description: 'On/off, controlled by T-201 level switches', dependsOn: [], ratings: { flow: { value: MAKEUP_FLOW, unit: 'm³/h' } }, modelSource: 'On/off with hysteresis' },
  { id: 'XV-201', name: 'Discharge control valve', type: 'valve', department: 'fluid', location: 'Pump house', description: 'Positioned by LIC-202 or the operator', dependsOn: [], ratings: { kvs: { value: 100, unit: '%' } }, modelSource: 'Quadratic resistance' },
  { id: 'LIC-202', name: 'T-202 level controller', type: 'controller', department: 'instrumentation', location: 'PLC-01', description: 'PI loop: LT-202 → XV-201', dependsOn: ['PLC-01'], ratings: {}, modelSource: 'Discrete PI with anti-windup' },
  { id: 'CV-101', name: 'Line 1 conveyor', type: 'conveyor', department: 'production', location: 'Line 1', description: '6 m belt conveyor', dependsOn: ['M-101'], ratings: { speed: { value: 0.5, unit: 'm/s' }, length: { value: 6, unit: 'm' } }, modelSource: 'Discrete product transport' },
  { id: 'PE-101', name: 'Inspection photo-eye', type: 'sensor', department: 'production', location: 'CV-101 @ 2.5 m', description: 'Product detect', dependsOn: [], ratings: {}, modelSource: 'Position-based detection' },
  { id: 'DV-101', name: 'Reject diverter', type: 'diverter', department: 'production', location: 'CV-101 @ 4.0 m', description: 'Removes rejects when sorting is on', dependsOn: [], ratings: {}, modelSource: 'Position-based' },
  { id: 'PE-102', name: 'Outfeed counter photo-eye', type: 'sensor', department: 'production', location: 'CV-101 @ 5.4 m', description: 'Counts good products', dependsOn: [], ratings: {}, modelSource: 'Position-based detection' },
  { id: 'PLC-01', name: 'Virtual PLC', type: 'controller', department: 'instrumentation', location: 'Control room', description: 'Runs interlocks and control loops', dependsOn: ['BUS-01'], ratings: { scan: { value: 100, unit: 'ms' } }, modelSource: 'In-engine logic' },
];

export const EQUIPMENT_BY_ID = Object.fromEntries(EQUIPMENT.map((e) => [e.id, e]));
