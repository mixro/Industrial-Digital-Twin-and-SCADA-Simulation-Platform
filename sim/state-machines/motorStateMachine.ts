import type { MotorState } from '../../src/types/contracts';

/**
 * Explicit motor state machine (requirements section 6.3).
 * Every transition is listed here; anything not listed is rejected.
 */
export type MotorTrigger =
  | 'START'
  | 'REACHED_SPEED'
  | 'STOP'
  | 'STOPPED_ROTATING'
  | 'PROTECTION_TRIP'
  | 'DRIVE_FAULT'
  | 'SUPPLY_LOST'
  | 'RESET'
  | 'COMMS_LOST'
  | 'COMMS_RESTORED';

export const MOTOR_TRANSITIONS: Record<MotorState, Partial<Record<MotorTrigger, MotorState>>> = {
  STOPPED: { START: 'STARTING', DRIVE_FAULT: 'FAULTED', COMMS_LOST: 'UNAVAILABLE' },
  STARTING: {
    REACHED_SPEED: 'RUNNING',
    STOP: 'STOPPING',
    PROTECTION_TRIP: 'TRIPPED',
    DRIVE_FAULT: 'FAULTED',
    SUPPLY_LOST: 'STOPPING',
  },
  RUNNING: { STOP: 'STOPPING', PROTECTION_TRIP: 'TRIPPED', DRIVE_FAULT: 'FAULTED', SUPPLY_LOST: 'STOPPING' },
  STOPPING: { STOPPED_ROTATING: 'STOPPED', PROTECTION_TRIP: 'TRIPPED', DRIVE_FAULT: 'FAULTED' },
  TRIPPED: { RESET: 'STOPPED' },
  FAULTED: { RESET: 'STOPPED' },
  UNAVAILABLE: { COMMS_RESTORED: 'STOPPED' },
};

export function nextMotorState(state: MotorState, trigger: MotorTrigger): MotorState | null {
  return MOTOR_TRANSITIONS[state][trigger] ?? null;
}

/**
 * States in which the supply is connected to the motor. A VFD keeps modulating while it ramps
 * down (controlled stop); a direct-on-line contactor opens at once and the motor coasts.
 */
export function isMotorEnergizedState(state: MotorState, hasVfd: boolean): boolean {
  return state === 'STARTING' || state === 'RUNNING' || (state === 'STOPPING' && hasVfd);
}
