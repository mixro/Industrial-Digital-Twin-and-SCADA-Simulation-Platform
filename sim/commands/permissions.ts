import type { CommandType, Role } from '../../src/types/contracts';

/**
 * Role permissions (requirements section 3). Enforced inside the engine, not by hiding buttons.
 * In this frontend-only build the engine runs in the browser; a future backend must enforce the same table.
 */
const OPERATOR: CommandType[] = [
  'START',
  'STOP',
  'RESET',
  'OPEN',
  'CLOSE',
  'SET_SPEED',
  'SET_VALVE_POSITION',
  'SET_LEVEL_SETPOINT',
  'SET_SETPOINT',
  'SET_OUTPUT',
  'SET_MODE',
  'SET_SORTING',
  'RESET_COUNTERS',
  'ESTOP',
  'ACK_ALARM',
  'ACK_ALL',
];
const ENGINEER: CommandType[] = [...OPERATOR, 'SET_LOAD', 'INJECT_FAULT', 'CLEAR_FAULT'];
const ADMIN: CommandType[] = [...ENGINEER, 'SET_ALARM_LIMIT'];

export const PERMISSIONS: Record<Role, CommandType[]> = {
  Viewer: [],
  Operator: OPERATOR,
  'Simulation Engineer': ENGINEER,
  Administrator: ADMIN,
};

/** Simulation-control actions (pause, speed, reset, scenarios) need at least this role. */
export const SIM_CONTROL_ROLES: Role[] = ['Simulation Engineer', 'Administrator'];

export function isAllowed(role: Role, type: CommandType): boolean {
  return PERMISSIONS[role].includes(type);
}
