import type { AlarmDef } from './alarmEngine';
import type { PlantState } from '../engine/state';
import { hasFault } from '../engine/state';
import { TANK, G01, DV101_MIN_AIR_BAR } from '../plant/config';
import { levelPct } from '../models/tank';

const running = (st: string) => st === 'RUNNING' || st === 'STARTING';
const flag = (b: boolean) => (b ? 1 : 0);

/** Alarm configuration (thresholds, deadbands and delays). Values are engineering units. */
export const ALARM_DEFS: AlarmDef<PlantState>[] = [
  // Electrical
  { key: 'BUS-01.DEENERGIZED', equipmentId: 'BUS-01', department: 'electrical', name: 'Main bus de-energized', description: 'No voltage on the 400 V main bus. All downstream loads have lost supply.', priority: 'Critical', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0.5, offDelay: 1, read: (s) => flag(!s.bus.energized) },
  { key: 'CB-01.TRIPPED', equipmentId: 'CB-01', department: 'electrical', name: 'Main breaker tripped', description: 'Protection opened CB-01. Reset is required before closing.', priority: 'Critical', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 0, read: (s) => flag(s.cb01.state === 'TRIPPED') },
  { key: 'BUS-01.UNDERVOLTAGE', equipmentId: 'BUS-01', department: 'electrical', name: 'Bus undervoltage', description: 'Bus voltage below 90 % of nominal.', priority: 'High', unit: 'V', kind: 'low', threshold: 360, deadband: 6, onDelay: 1, offDelay: 2, read: (s) => (s.bus.energized ? s.bus.voltageLL : null) },
  { key: 'BUS-01.OVERVOLTAGE', equipmentId: 'BUS-01', department: 'electrical', name: 'Bus overvoltage', description: 'Bus voltage above 110 % of nominal.', priority: 'High', unit: 'V', kind: 'high', threshold: 440, deadband: 6, onDelay: 1, offDelay: 2, read: (s) => (s.bus.energized ? s.bus.voltageLL : null) },
  { key: 'BUS-01.FREQUENCY', equipmentId: 'BUS-01', department: 'electrical', name: 'Frequency deviation', description: 'Supply frequency outside 49.5 to 50.5 Hz.', priority: 'Medium', unit: 'Hz', kind: 'high', threshold: 0.5, deadband: 0.1, onDelay: 2, offDelay: 2, read: (s) => (s.bus.energized ? Math.abs(s.bus.freq - 50) : null) },
  { key: 'BUS-01.UNBALANCE', equipmentId: 'BUS-01', department: 'electrical', name: 'Phase loss / voltage unbalance', description: 'Voltage unbalance above 3 %. Motors draw higher current.', priority: 'High', unit: '%', kind: 'high', threshold: 3, deadband: 0.5, onDelay: 1, offDelay: 2, read: (s) => (s.bus.energized ? s.bus.unbalancePct : null) },
  { key: 'BUS-01.EARTH_FAULT', equipmentId: 'BUS-01', department: 'electrical', name: 'Earth fault indication', description: 'Earth-leakage relay picked up on the LV system (indication only).', priority: 'High', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0.5, offDelay: 1, read: (s) => flag(hasFault(s, 'BUS-01', 'EARTH_FAULT') && s.bus.energized) },
  { key: 'TX-01.LOAD_HIGH', equipmentId: 'TX-01', department: 'electrical', name: 'Transformer loading high', description: 'Transformer loading above 90 %.', priority: 'Medium', unit: '%', kind: 'high', threshold: 90, deadband: 3, onDelay: 3, offDelay: 3, read: (s) => s.bus.txLoadingPct },
  { key: 'TX-01.OVERLOAD', equipmentId: 'TX-01', department: 'electrical', name: 'Transformer overload', description: 'Transformer thermal state above 100 %. CB-01 trips at 115 %.', priority: 'High', unit: '%', kind: 'high', threshold: 100, deadband: 5, onDelay: 0, offDelay: 3, read: (s) => s.tx.thermalPct },

  // Motors and drives
  { key: 'M-101.THERMAL_HIGH', equipmentId: 'M-101', department: 'motors', name: 'M-101 thermal pre-alarm', description: 'Overload relay thermal state above 85 %.', priority: 'Medium', unit: '%', kind: 'high', threshold: 85, deadband: 5, onDelay: 0, offDelay: 2, read: (s) => s.m101.thermalPct },
  { key: 'M-101.OVERLOAD_TRIP', equipmentId: 'M-101', department: 'motors', name: 'M-101 overload trip', description: 'Thermal overload protection tripped the conveyor motor.', priority: 'High', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 0, read: (s) => flag(s.m101.state === 'TRIPPED') },
  { key: 'VFD-101.FAULT', equipmentId: 'VFD-101', department: 'motors', name: 'VFD-101 drive fault', description: 'The conveyor drive reported a fault and stopped modulating.', priority: 'High', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 0, read: (s) => flag(s.m101.state === 'FAULTED') },
  { key: 'M-101.VIBRATION', equipmentId: 'M-101', department: 'motors', name: 'M-101 high vibration', description: 'Vibration velocity above 7.1 mm/s (ISO 10816 zone C/D boundary for this class).', priority: 'Medium', unit: 'mm/s', kind: 'high', threshold: 7.1, deadband: 0.5, onDelay: 2, offDelay: 2, read: (s) => s.m101.vibration },
  { key: 'M-201.THERMAL_HIGH', equipmentId: 'M-201', department: 'motors', name: 'M-201 thermal pre-alarm', description: 'Overload relay thermal state above 85 %.', priority: 'Medium', unit: '%', kind: 'high', threshold: 85, deadband: 5, onDelay: 0, offDelay: 2, read: (s) => s.m201.thermalPct },
  { key: 'M-201.OVERLOAD_TRIP', equipmentId: 'M-201', department: 'motors', name: 'M-201 overload trip', description: 'Thermal overload protection tripped the pump motor.', priority: 'High', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 0, read: (s) => flag(s.m201.state === 'TRIPPED') },

  // Fluid
  { key: 'P-201.DRY_RUN', equipmentId: 'P-201', department: 'fluid', name: 'P-201 dry running', description: 'Pump running with no suction (T-201 empty).', priority: 'High', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 1, read: (s) => flag(s.pump.dryRunning) },
  { key: 'P-201.LOW_FLOW', equipmentId: 'P-201', department: 'fluid', name: 'P-201 low flow', description: 'Pump running with flow below 3 m³/h (blocked discharge or closed valve).', priority: 'Medium', unit: 'm³/h', kind: 'low', threshold: 3, deadband: 1, onDelay: 5, offDelay: 2, read: (s) => (s.m201.state === 'RUNNING' ? s.pump.flow : null) },
  { key: 'P-201.HIGH_PRESSURE', equipmentId: 'P-201', department: 'fluid', name: 'P-201 high discharge pressure', description: 'Discharge pressure above 3.0 bar.', priority: 'Medium', unit: 'bar', kind: 'high', threshold: 3.0, deadband: 0.1, onDelay: 3, offDelay: 2, read: (s) => s.pump.dischargeBar },
  { key: 'P-201.LOW_PRESSURE', equipmentId: 'P-201', department: 'fluid', name: 'P-201 low discharge pressure', description: 'Discharge pressure below 1.0 bar while running.', priority: 'Medium', unit: 'bar', kind: 'low', threshold: 1.0, deadband: 0.1, onDelay: 5, offDelay: 2, read: (s) => (s.m201.state === 'RUNNING' ? s.pump.dischargeBar : null) },
  { key: 'FT-201.FLOW_MISMATCH', equipmentId: 'P-201', department: 'fluid', name: 'Flow mismatch (possible leak)', description: 'FT-201 and FT-202 differ by more than 3 m³/h.', priority: 'Medium', unit: 'm³/h', kind: 'high', threshold: 3, deadband: 1, onDelay: 5, offDelay: 3, read: (s) => Math.abs(s.pump.flow - s.ft202) },
  { key: 'T-201.LOW', equipmentId: 'T-201', department: 'fluid', name: 'T-201 low level', description: 'Source tank below 15 %.', priority: 'Medium', unit: '%', kind: 'low', threshold: 15, deadband: 2, onDelay: 2, offDelay: 2, read: (s) => levelPct(TANK, s.tankA.levelM) },
  { key: 'T-201.LOW_LOW', equipmentId: 'T-201', department: 'fluid', name: 'T-201 low-low level', description: 'Source tank below 5 %. Dry-run protection will stop P-201.', priority: 'High', unit: '%', kind: 'low', threshold: 5, deadband: 2, onDelay: 1, offDelay: 2, read: (s) => levelPct(TANK, s.tankA.levelM) },
  { key: 'T-202.HIGH', equipmentId: 'T-202', department: 'fluid', name: 'T-202 high level', description: 'Process tank above 85 % (transmitter LT-202).', priority: 'Medium', unit: '%', kind: 'high', threshold: 85, deadband: 2, onDelay: 2, offDelay: 2, read: (s) => (s.lt202.quality === 'GOOD' ? s.lt202.value : null) },
  { key: 'T-202.HIGH_HIGH', equipmentId: 'T-202', department: 'fluid', name: 'T-202 high-high level', description: 'Independent switch LSHH-202 at 95 %. P-201 is interlocked off.', priority: 'High', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 2, read: (s) => flag(levelPct(TANK, s.tankB.levelM) >= 95) },
  { key: 'LT-202.BAD', equipmentId: 'LIC-202', department: 'instrumentation', name: 'LT-202 signal bad', description: 'Level transmitter out of range. LIC-202 holds its last output.', priority: 'Medium', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0.5, offDelay: 1, read: (s) => flag(s.lt202.quality === 'BAD') },

  // Production
  { key: 'CV-101.JAM', equipmentId: 'CV-101', department: 'production', name: 'CV-101 jam / stall', description: 'Drive is running but the belt is below 20 % of its reference speed.', priority: 'High', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 2, read: (s) => flag(s.conveyor.stallTimer >= 3) },
  { key: 'CV-101.ESTOP', equipmentId: 'CV-101', department: 'production', name: 'Line 1 emergency stop', description: 'Simulated emergency stop is latched. Reset the line before restarting.', priority: 'Critical', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 0, read: (s) => flag(s.conveyor.estop) },
  { key: 'PE-102.NO_DETECT', equipmentId: 'PE-102', department: 'production', name: 'PE-102 no detection', description: 'No product counted for 20 s while the belt is moving (sensor stuck?).', priority: 'Low', unit: 's', kind: 'high', threshold: 20, deadband: 5, onDelay: 0, offDelay: 0, read: (s) => (running(s.m101.state) && s.m101.rpm > 500 ? s.t - s.conveyor.lastCountAt : null) },

  // Thermal process
  { key: 'TK-301.TEMP_HIGH', equipmentId: 'TK-301', department: 'thermal', name: 'TK-301 high temperature', description: 'Vessel temperature above 70 °C (TT-301).', priority: 'Medium', unit: '°C', kind: 'high', threshold: 70, deadband: 1, onDelay: 3, offDelay: 3, read: (s) => (s.tt301.quality === 'GOOD' ? s.tt301.value : null) },
  { key: 'TK-301.TEMP_HIGH_HIGH', equipmentId: 'TK-301', department: 'thermal', name: 'TK-301 high-high temperature', description: 'Independent switch TSHH-301 at 80 °C. Agitator stopped and heater locked out.', priority: 'High', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 2, read: (s) => flag(s.tk301.tshh) },
  { key: 'TK-301.TEMP_LOW', equipmentId: 'TK-301', department: 'thermal', name: 'TK-301 low temperature', description: 'Vessel below 50 °C while the process runs.', priority: 'Low', unit: '°C', kind: 'low', threshold: 50, deadband: 1, onDelay: 10, offDelay: 3, read: (s) => (s.ag301.state === 'RUNNING' && s.tt301.quality === 'GOOD' ? s.tt301.value : null) },
  { key: 'TT-301.BAD', equipmentId: 'TIC-301', department: 'thermal', name: 'TT-301 signal bad', description: 'Temperature transmitter out of range. TIC-301 holds its last output.', priority: 'Medium', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0.5, offDelay: 1, read: (s) => flag(s.tt301.quality === 'BAD') },
  { key: 'H-301.FAULT', equipmentId: 'H-301', department: 'thermal', name: 'H-301 heater fault', description: 'Heater element or thyristor failure: no heat delivered.', priority: 'Medium', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 1, offDelay: 1, read: (s) => flag(hasFault(s, 'H-301', 'HEATER_FAILURE')) },
  { key: 'AG-301.TRIP', equipmentId: 'AG-301', department: 'thermal', name: 'AG-301 tripped', description: 'Agitator motor protection operated.', priority: 'High', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 0, read: (s) => flag(s.ag301.state === 'TRIPPED') },

  // Utilities
  { key: 'G-01.ON_LOAD', equipmentId: 'ATS-01', department: 'utilities', name: 'Plant on standby generator', description: 'Utility supply lost: BUS-01 is fed from G-01 through ATS-01.', priority: 'Medium', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 0, read: (s) => flag(s.ats.source === 'GENERATOR') },
  { key: 'G-01.FAILED', equipmentId: 'G-01', department: 'utilities', name: 'G-01 generator failure', description: 'The standby generator failed to start or tripped. No backup supply.', priority: 'High', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 0, read: (s) => flag(s.gen.state === 'FAILED') },
  { key: 'G-01.OVERLOAD', equipmentId: 'G-01', department: 'utilities', name: 'G-01 overload', description: 'Generator loading above 100 %. It trips at 110 % after 5 s.', priority: 'High', unit: '%', kind: 'high', threshold: 100, deadband: 3, onDelay: 1, offDelay: 2, read: (s) => (s.ats.source === 'GENERATOR' ? s.gen.loadPct : null) },
  { key: 'G-01.FUEL_LOW', equipmentId: 'G-01', department: 'utilities', name: 'G-01 fuel low', description: 'Generator fuel below 20 %.', priority: 'Medium', unit: '%', kind: 'low', threshold: 20, deadband: 2, onDelay: 2, offDelay: 2, read: (s) => (100 * s.gen.fuelL) / G01.fuelTankL },
  { key: 'R-401.LOW_PRESSURE', equipmentId: 'R-401', department: 'utilities', name: 'Instrument air low pressure', description: 'Air receiver below 5.5 bar g.', priority: 'Medium', unit: 'bar g', kind: 'low', threshold: 5.5, deadband: 0.2, onDelay: 3, offDelay: 3, read: (s) => s.air.pressBarG },
  { key: 'R-401.LOW_LOW_PRESSURE', equipmentId: 'R-401', department: 'utilities', name: 'Instrument air low-low pressure', description: 'Below 4.0 bar g the DV-101 diverter cannot stroke: rejects are no longer removed.', priority: 'High', unit: 'bar g', kind: 'low', threshold: DV101_MIN_AIR_BAR, deadband: 0.2, onDelay: 1, offDelay: 3, read: (s) => s.air.pressBarG },
  { key: 'C-401.TRIP', equipmentId: 'C-401', department: 'utilities', name: 'C-401 compressor tripped', description: 'Compressor protection operated.', priority: 'High', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 0, read: (s) => flag(s.c401.state === 'TRIPPED') },
  { key: 'P-401.NO_FLOW', equipmentId: 'P-401', department: 'utilities', name: 'Cooling water flow lost', description: 'FT-401 below 10 m³/h: no cooling to TK-301 or the compressor aftercooler.', priority: 'High', unit: 'm³/h', kind: 'low', threshold: 10, deadband: 2, onDelay: 3, offDelay: 3, read: (s) => 30 * s.p401.flowFrac },
  { key: 'CT-401.SUPPLY_HIGH', equipmentId: 'CT-401', department: 'utilities', name: 'Cooling water supply hot', description: 'Cooling water supply above 32 °C (tower fan off or overloaded).', priority: 'Medium', unit: '°C', kind: 'high', threshold: 32, deadband: 0.5, onDelay: 5, offDelay: 5, read: (s) => s.cw.supplyC },
  { key: 'CT-401.FAN_TRIP', equipmentId: 'CT-401', department: 'utilities', name: 'CT-401 fan tripped', description: 'Cooling tower fan protection operated.', priority: 'Medium', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 0, read: (s) => flag(s.ct401.state === 'TRIPPED') },

  // Automation
  { key: 'PLC-01.COMMS', equipmentId: 'PLC-01', department: 'instrumentation', name: 'PLC-01 communication lost', description: 'SCADA lost communication with the PLC. Values are frozen and marked BAD.', priority: 'Critical', unit: '', kind: 'state', threshold: 0, deadband: 0, onDelay: 0, offDelay: 0, read: (s) => flag(!s.plcOnline) },
];

/** Range an engineered alarm limit may be moved within: ±50 % of the default. State alarms are fixed. */
export function alarmLimitRange(key: string): { min: number; max: number } | null {
  const def = ALARM_DEFS.find((d) => d.key === key);
  if (!def || def.kind === 'state') return null;
  const a = def.threshold * 0.5;
  const b = def.threshold * 1.5;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}
