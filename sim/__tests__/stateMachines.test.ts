import { describe, expect, it } from 'vitest';
import { MOTOR_TRANSITIONS, nextMotorState } from '../state-machines/motorStateMachine';
import { evaluateAlarms, acknowledgeAlarm, newAlarmEngine, type AlarmDef } from '../alarms/alarmEngine';

describe('motor state machine', () => {
  it('follows the documented transitions', () => {
    expect(nextMotorState('STOPPED', 'START')).toBe('STARTING');
    expect(nextMotorState('STARTING', 'REACHED_SPEED')).toBe('RUNNING');
    expect(nextMotorState('RUNNING', 'STOP')).toBe('STOPPING');
    expect(nextMotorState('STOPPING', 'STOPPED_ROTATING')).toBe('STOPPED');
    expect(nextMotorState('RUNNING', 'PROTECTION_TRIP')).toBe('TRIPPED');
    expect(nextMotorState('TRIPPED', 'RESET')).toBe('STOPPED');
  });
  it('rejects invalid transitions', () => {
    expect(nextMotorState('TRIPPED', 'START')).toBeNull();
    expect(nextMotorState('STOPPED', 'REACHED_SPEED')).toBeNull();
    expect(nextMotorState('RUNNING', 'RESET')).toBeNull();
    expect(nextMotorState('FAULTED', 'START')).toBeNull();
  });
  it('a tripped motor can only leave through RESET', () => {
    expect(Object.keys(MOTOR_TRANSITIONS.TRIPPED)).toEqual(['RESET']);
  });
});

describe('alarm engine', () => {
  const def: AlarmDef<{ v: number }> = {
    key: 'X.HIGH', equipmentId: 'X', department: 'motors', name: 'X high', description: '', priority: 'High', unit: 'A',
    kind: 'high', threshold: 10, deadband: 1, onDelay: 1, offDelay: 0.5, read: (s) => s.v,
  };
  it('applies on-delay, deadband, off-delay and the ack lifecycle', () => {
    const e = newAlarmEngine();
    const plant = { v: 11 };
    evaluateAlarms([def], e, plant, 0.5, 0.5);
    expect(e.alarms).toHaveLength(0); // on-delay not elapsed
    evaluateAlarms([def], e, plant, 1, 0.5);
    expect(e.alarms[0].state).toBe('ACTIVE_UNACK');
    plant.v = 9.5; // inside deadband: stays active
    evaluateAlarms([def], e, plant, 2, 1);
    expect(e.alarms[0].state).toBe('ACTIVE_UNACK');
    acknowledgeAlarm(e, e.alarms[0].id, 'op', 2.1);
    expect(e.alarms[0].state).toBe('ACTIVE_ACK');
    plant.v = 8;
    evaluateAlarms([def], e, plant, 2.5, 0.25);
    expect(e.alarms[0].state).toBe('ACTIVE_ACK'); // off-delay
    evaluateAlarms([def], e, plant, 3, 0.25);
    expect(e.alarms[0].state).toBe('CLEARED_ACK');
  });
  it('cleared-unacknowledged alarms need acknowledgement', () => {
    const e = newAlarmEngine();
    const plant = { v: 20 };
    evaluateAlarms([def], e, plant, 1, 1);
    plant.v = 0;
    evaluateAlarms([def], e, plant, 2, 1);
    expect(e.alarms[0].state).toBe('CLEARED_UNACK');
    acknowledgeAlarm(e, e.alarms[0].id, 'op', 3);
    expect(e.alarms[0].state).toBe('CLEARED_ACK');
  });
});
