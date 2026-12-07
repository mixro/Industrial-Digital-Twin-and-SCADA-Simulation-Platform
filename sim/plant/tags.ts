import type { TagDef } from '../../src/types/contracts';
import type { PlantState } from '../engine/state';
import { TANK, M101, M201, G01, TK301 } from './config';
import { levelPct } from '../models/tank';
import { syncSpeed } from '../models/motor';

type Reader = (s: PlantState) => number | boolean;
type Def = Omit<TagDef, 'updateInterval'> & { read: Reader };

const a = (
  tag: string,
  equipmentId: string,
  parameter: string,
  description: string,
  unit: string,
  precision: number,
  min: number,
  max: number,
  kind: TagDef['kind'],
  read: Reader,
  io: TagDef['io'] = 'AI',
): Def => ({ tag, equipmentId, parameter, description, unit, precision, min, max, kind, signal: 'analog', io, read });

const d = (tag: string, equipmentId: string, parameter: string, description: string, read: Reader, io: TagDef['io'] = 'DI'): Def => ({
  tag,
  equipmentId,
  parameter,
  description,
  unit: '',
  precision: 0,
  min: 0,
  max: 1,
  kind: 'measured',
  signal: 'digital',
  io,
  read,
});

const sqrt3 = Math.sqrt(3);

const DEFS: Def[] = [
  // Electrical
  a('GRID01_FREQ', 'GRID-01', 'frequency', 'Grid frequency', 'Hz', 2, 45, 55, 'measured', (s) => (s.grid.available ? s.grid.freq : 0)),
  a('BUS01_VLL', 'BUS-01', 'voltage_ll', 'Bus voltage L-L', 'V', 0, 0, 480, 'measured', (s) => s.bus.voltageLL),
  a('BUS01_VLN', 'BUS-01', 'voltage_ln', 'Bus voltage L-N', 'V', 0, 0, 280, 'calculated', (s) => s.bus.voltageLL / sqrt3),
  a('BUS01_I', 'BUS-01', 'current', 'Incomer phase current', 'A', 1, 0, 500, 'measured', (s) => s.bus.currentA),
  a('BUS01_FREQ', 'BUS-01', 'frequency', 'Bus frequency', 'Hz', 2, 45, 55, 'measured', (s) => s.bus.freq),
  a('BUS01_P', 'BUS-01', 'active_power', 'Active power', 'kW', 1, 0, 400, 'measured', (s) => s.bus.kw),
  a('BUS01_Q', 'BUS-01', 'reactive_power', 'Reactive power', 'kVAr', 1, 0, 300, 'measured', (s) => s.bus.kvar),
  a('BUS01_S', 'BUS-01', 'apparent_power', 'Apparent power', 'kVA', 1, 0, 400, 'calculated', (s) => s.bus.kva),
  a('BUS01_PF', 'BUS-01', 'power_factor', 'Power factor', '', 2, 0, 1, 'calculated', (s) => s.bus.pf),
  a('BUS01_UNBAL', 'BUS-01', 'voltage_unbalance', 'Voltage unbalance', '%', 1, 0, 20, 'calculated', (s) => s.bus.unbalancePct),
  a('BUS01_ENERGY', 'BUS-01', 'energy', 'Energy since start', 'kWh', 1, 0, 1e9, 'calculated', (s) => s.energyKwh),
  a('TX01_LOAD', 'TX-01', 'loading', 'Transformer loading', '%', 0, 0, 150, 'calculated', (s) => s.bus.txLoadingPct),
  a('TX01_THERMAL', 'TX-01', 'thermal_state', 'Transformer thermal state', '%', 0, 0, 150, 'estimated', (s) => s.tx.thermalPct),
  d('CB01_CLOSED', 'CB-01', 'closed', 'Main breaker closed', (s) => s.cb01.state === 'CLOSED'),
  d('CB01_TRIPPED', 'CB-01', 'tripped', 'Main breaker tripped', (s) => s.cb01.state === 'TRIPPED'),

  // VFD-101 / M-101
  a('VFD101_FREF', 'VFD-101', 'frequency_reference', 'Frequency reference', 'Hz', 1, 0, 50, 'measured', (s) => s.vfd.fRef, 'AO'),
  a('VFD101_FOUT', 'VFD-101', 'output_frequency', 'Output frequency', 'Hz', 1, 0, 50, 'measured', (s) => s.vfd.fOut),
  a('M101_SPEED', 'M-101', 'motor_speed', 'Motor speed', 'rpm', 0, 0, 1600, 'measured', (s) => s.m101.rpm),
  a('M101_SYNC', 'M-101', 'sync_speed', 'Synchronous speed Ns = 120f/P', 'rpm', 0, 0, 1600, 'calculated', (s) => syncSpeed(s.vfd.fOut, M101.poles)),
  a('M101_CURRENT', 'M-101', 'phase_current', 'Phase current', 'A', 1, 0, 60, 'measured', (s) => s.m101.out.current),
  a('M101_VOLTAGE', 'M-101', 'line_voltage', 'Motor line voltage', 'V', 0, 0, 480, 'calculated', (s) => (s.vfd.fOut > 0 ? (s.bus.voltageLL * Math.min(s.vfd.fOut, 50)) / 50 : 0)),
  a('M101_TORQUE', 'M-101', 'torque', 'Shaft torque', 'N·m', 1, 0, 200, 'estimated', (s) => s.m101.out.torque),
  a('M101_PIN', 'M-101', 'input_power', 'Electrical input power', 'kW', 2, 0, 25, 'measured', (s) => s.m101.out.inputKw),
  a('M101_PMECH', 'M-101', 'mechanical_power', 'Mechanical output power', 'kW', 2, 0, 25, 'estimated', (s) => s.m101.out.mechKw),
  a('M101_PF', 'M-101', 'power_factor', 'Power factor', '', 2, 0, 1, 'calculated', (s) => s.m101.out.powerFactor),
  a('M101_LOAD', 'M-101', 'load', 'Load (torque / rated)', '%', 0, 0, 300, 'estimated', (s) => (s.m101.rpm > 1 ? s.m101.out.loadPct : 0)),
  a('M101_THERMAL', 'M-101', 'thermal_state', 'Overload relay thermal state', '%', 0, 0, 150, 'estimated', (s) => s.m101.thermalPct),
  a('M101_TEMP', 'M-101', 'winding_temperature', 'Winding temperature', '°C', 0, 0, 200, 'estimated', (s) => 35 + s.m101.thermalPct * 0.9),
  a('M101_VIB', 'M-101', 'vibration', 'Vibration velocity', 'mm/s', 1, 0, 20, 'measured', (s) => s.m101.vibration),
  d('M101_RUN', 'M-101', 'running', 'Run feedback', (s) => s.m101.state === 'RUNNING'),
  d('M101_TRIP', 'M-101', 'tripped', 'Overload trip', (s) => s.m101.state === 'TRIPPED'),

  // M-201 / P-201
  a('M201_SPEED', 'M-201', 'motor_speed', 'Motor speed', 'rpm', 0, 0, 3100, 'measured', (s) => s.m201.rpm),
  a('M201_CURRENT', 'M-201', 'phase_current', 'Phase current', 'A', 1, 0, 50, 'measured', (s) => s.m201.out.current),
  a('M201_PIN', 'M-201', 'input_power', 'Electrical input power', 'kW', 2, 0, 10, 'measured', (s) => s.m201.out.inputKw),
  a('M201_PF', 'M-201', 'power_factor', 'Power factor', '', 2, 0, 1, 'calculated', (s) => s.m201.out.powerFactor),
  a('M201_THERMAL', 'M-201', 'thermal_state', 'Overload relay thermal state', '%', 0, 0, 150, 'estimated', (s) => s.m201.thermalPct),
  a('M201_TEMP', 'M-201', 'winding_temperature', 'Winding temperature', '°C', 0, 0, 200, 'estimated', (s) => 35 + s.m201.thermalPct * 0.9),
  a('M201_VIB', 'M-201', 'vibration', 'Vibration velocity', 'mm/s', 1, 0, 20, 'measured', (s) => s.m201.vibration),
  d('M201_RUN', 'M-201', 'running', 'Run feedback', (s) => s.m201.state === 'RUNNING'),
  a('FT201_FLOW', 'P-201', 'flow', 'Pump discharge flow', 'm³/h', 1, 0, 40, 'measured', (s) => s.pump.flow),
  a('PT201_PRESS', 'P-201', 'discharge_pressure', 'Discharge pressure', 'bar', 2, 0, 4, 'measured', (s) => s.pump.dischargeBar),
  a('P201_HEAD', 'P-201', 'head', 'Pump head', 'm', 1, 0, 40, 'calculated', (s) => s.pump.head),
  a('P201_POWER', 'P-201', 'shaft_power', 'Estimated pump shaft power', 'kW', 2, 0, 8, 'estimated', (s) => s.pump.shaftKw),
  a('FT202_FLOW', 'T-202', 'inflow', 'T-202 inlet flow', 'm³/h', 1, 0, 40, 'measured', (s) => s.ft202),
  a('LT201_LEVEL', 'T-201', 'level', 'T-201 level', '%', 1, 0, 100, 'measured', (s) => levelPct(TANK, s.tankA.levelM)),
  a('LT202_LEVEL', 'T-202', 'level', 'T-202 level (transmitter)', '%', 1, 0, 100, 'measured', (s) => s.lt202.value),
  a('T202_LEVEL_TRUE', 'T-202', 'level_actual', 'T-202 actual level (model)', '%', 1, 0, 100, 'calculated', (s) => levelPct(TANK, s.tankB.levelM)),
  d('LSHH202', 'T-202', 'high_high_switch', 'T-202 high-high level switch', (s) => levelPct(TANK, s.tankB.levelM) >= 95),
  d('XV200_OPEN', 'XV-200', 'open', 'Make-up valve open', (s) => s.xv200.open, 'DO'),
  a('XV201_POS', 'XV-201', 'valve_position', 'Discharge valve position', '%', 0, 0, 100, 'measured', (s) => s.xv201.pos, 'AO'),
  a('LIC202_SP', 'LIC-202', 'setpoint', 'Level setpoint', '%', 0, 0, 100, 'measured', (s) => s.lic202.sp),
  a('LIC202_OUT', 'LIC-202', 'output', 'Controller output', '%', 0, 0, 100, 'calculated', (s) => s.lic202.pid.output, 'AO'),

  // Production
  a('CV101_SPEED', 'CV-101', 'belt_speed', 'Belt speed', 'm/s', 2, 0, 0.6, 'calculated', (s) => (0.5 * s.m101.rpm) / 1465),
  a('CV101_RATE', 'CV-101', 'production_rate', 'Production rate (last 60 s)', 'u/h', 0, 0, 3000, 'calculated', (s) => s.conveyor.deliveredTimes.length * 60),
  a('CV101_PRODUCED', 'CV-101', 'produced', 'Good units produced (PE-102)', 'units', 0, 0, 1e9, 'calculated', (s) => s.conveyor.produced),
  a('CV101_REJECTED', 'CV-101', 'rejected', 'Units rejected (DV-101)', 'units', 0, 0, 1e9, 'calculated', (s) => s.conveyor.rejected),
  a('CV101_ONBELT', 'CV-101', 'buffer_count', 'Units on belt', 'units', 0, 0, 20, 'calculated', (s) => s.conveyor.products.length),
  a('CV101_UTIL', 'CV-101', 'utilization', 'Utilization since start', '%', 0, 0, 100, 'calculated', (s) => (s.t > 0 ? (100 * s.conveyor.runTime) / s.t : 0)),
  a('CV101_DOWNTIME', 'CV-101', 'downtime', 'Unplanned downtime', 's', 0, 0, 1e9, 'calculated', (s) => s.conveyor.downtime),
  d('PE101', 'PE-101', 'detect', 'Inspection photo-eye', (s) => s.conveyor.pe101),
  d('PE102', 'PE-102', 'detect', 'Outfeed photo-eye', (s) => s.conveyor.pe102),
  d('CV101_ESTOP', 'CV-101', 'estop', 'Line emergency stop active', (s) => s.conveyor.estop),
  d('DV101_SORT', 'DV-101', 'sorting_enabled', 'Sorting enabled', (s) => s.conveyor.sortingEnabled, 'DO'),

  // Thermal process
  a('TT301_TEMP', 'TK-301', 'temperature', 'TK-301 temperature (TT-301)', '°C', 1, 0, 150, 'measured', (s) => s.tt301.value),
  a('TK301_TEMP_TRUE', 'TK-301', 'temperature_actual', 'TK-301 actual temperature (model)', '°C', 1, 0, 150, 'calculated', (s) => s.tk301.tempC),
  a('TK301_RATE', 'TK-301', 'rate_of_change', 'Temperature rate of change', 'K/min', 2, -10, 10, 'calculated', (s) => s.tk301.ratePerMin),
  a('TK301_QPROC', 'TK-301', 'process_heat', 'Process heat released', 'kW', 1, 0, 60, 'estimated', (s) => s.tk301.qProcess),
  a('TK301_QCOOL', 'TK-301', 'cooling_duty', 'Jacket cooling duty', 'kW', 1, 0, 80, 'calculated', (s) => s.tk301.qCooling),
  a('TK301_QLOSS', 'TK-301', 'heat_loss', 'Heat loss to ambient', 'kW', 2, -5, 10, 'calculated', (s) => s.tk301.qLoss),
  d('TSHH301', 'TK-301', 'high_high_switch', 'TK-301 high-high temperature switch', (s) => s.tk301.tshh),
  a('H301_POWER', 'H-301', 'heater_power', 'Heater power', 'kW', 1, 0, TK301.heaterKw, 'measured', (s) => (TK301.heaterKw * s.h301.pct) / 100),
  a('H301_PCT', 'H-301', 'heater_output', 'Heater output', '%', 0, 0, 100, 'measured', (s) => s.h301.pct, 'AO'),
  a('TCV301_POS', 'TCV-301', 'valve_position', 'Cooling valve position', '%', 0, 0, 100, 'measured', (s) => s.tcv301.pos, 'AO'),
  a('TIC301_SP', 'TIC-301', 'setpoint', 'Temperature setpoint', '°C', 1, 0, 100, 'measured', (s) => s.tic301.sp),
  a('TIC301_OUT', 'TIC-301', 'output', 'Controller output (split range)', '%', 0, 0, 100, 'calculated', (s) => s.tic301.pid.output, 'AO'),
  d('AG301_RUN', 'AG-301', 'running', 'Agitator run feedback', (s) => s.ag301.state === 'RUNNING'),

  // Utilities
  a('G01_KW', 'G-01', 'active_power', 'Generator output', 'kW', 1, 0, 150, 'measured', (s) => s.gen.kw),
  a('G01_LOAD', 'G-01', 'loading', 'Generator loading', '%', 0, 0, 150, 'calculated', (s) => s.gen.loadPct),
  a('G01_VLL', 'G-01', 'voltage_ll', 'Generator voltage L-L', 'V', 0, 0, 480, 'measured', (s) => s.gen.voltagePu * 400),
  a('G01_FREQ', 'G-01', 'frequency', 'Generator frequency', 'Hz', 2, 0, 55, 'measured', (s) => s.gen.freq),
  a('G01_FUEL', 'G-01', 'fuel_level', 'Fuel tank level', '%', 0, 0, 100, 'measured', (s) => (100 * s.gen.fuelL) / G01.fuelTankL),
  d('G01_RUN', 'G-01', 'running', 'Generator running', (s) => s.gen.state === 'RUNNING' || s.gen.state === 'COOLDOWN'),
  d('ATS01_ON_GEN', 'ATS-01', 'on_generator', 'Bus fed from generator', (s) => s.ats.source === 'GENERATOR'),
  a('PT401_PRESS', 'R-401', 'pressure', 'Air receiver pressure', 'bar g', 2, 0, 10, 'measured', (s) => s.air.pressBarG),
  a('FT401_AIR', 'R-401', 'air_demand', 'Air consumption', 'Nm³/min', 2, 0, 3, 'estimated', (s) => s.air.qOut),
  a('C401_KW', 'C-401', 'input_power', 'Compressor input power', 'kW', 1, 0, 12, 'measured', (s) => (s.c401.state === 'RUNNING' ? (s.c401.loaded ? 7.5 : 2.4) : 0)),
  d('C401_LOADED', 'C-401', 'loaded', 'Compressor loaded', (s) => s.c401.loaded),
  a('FT401_FLOW', 'P-401', 'flow', 'Cooling water flow', 'm³/h', 1, 0, 40, 'measured', (s) => 30 * s.p401.flowFrac),
  a('TT401_SUPPLY', 'CT-401', 'supply_temperature', 'Cooling water supply temperature', '°C', 1, 0, 60, 'measured', (s) => s.cw.supplyC),
  a('TT402_RETURN', 'CT-401', 'return_temperature', 'Cooling water return temperature', '°C', 1, 0, 60, 'measured', (s) => s.cw.returnC),
  a('CW_DUTY', 'CT-401', 'duty', 'Heat rejected to cooling water', 'kW', 1, 0, 80, 'calculated', (s) => s.cw.dutyKw),
  d('CT401_FAN', 'CT-401', 'fan_running', 'Tower fan running', (s) => s.ct401.state === 'RUNNING'),
];

export const TAG_DEFS: TagDef[] = DEFS.map(({ read: _read, ...rest }) => ({ ...rest, updateInterval: 0.2 }));
export const TAG_READERS: Record<string, Reader> = Object.fromEntries(DEFS.map((x) => [x.tag, x.read]));

// Re-export used constants for UI convenience without importing model code.
export const TANK_HEIGHT_M = TANK.height;
export const M201_RATED_RPM = M201.ratedRpm;
