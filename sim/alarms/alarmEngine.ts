import type { Alarm, AlarmPriority, DepartmentId } from '../../src/types/contracts';

/**
 * Generic alarm engine (requirements section 9): thresholds, deadband (hysteresis),
 * on-delay and off-delay, acknowledgement and the four-state lifecycle.
 * Alarm conditions are evaluated from process state, never from UI display logic.
 */
export interface AlarmDef<S> {
  key: string;
  equipmentId: string;
  department: DepartmentId;
  name: string;
  description: string;
  priority: AlarmPriority;
  unit: string;
  /** 'high': value > threshold. 'low': value < threshold. 'state': read() returns 1 when active. */
  kind: 'high' | 'low' | 'state';
  threshold: number;
  deadband: number;
  onDelay: number; // s
  offDelay: number; // s
  /** Return null when the condition is not applicable (e.g. equipment stopped). */
  read: (s: S) => number | null;
}

interface Timer {
  on: number;
  off: number;
}

export interface AlarmEngineState {
  alarms: Alarm[];
  timers: Record<string, Timer>;
  seq: number;
}

export interface AlarmTransition {
  alarm: Alarm;
  change: 'RAISED' | 'CLEARED' | 'ACKED';
}

export function newAlarmEngine(): AlarmEngineState {
  return { alarms: [], timers: {}, seq: 0 };
}

const isActive = (a: Alarm) => a.state === 'ACTIVE_UNACK' || a.state === 'ACTIVE_ACK';

export function evaluateAlarms<S>(
  defs: AlarmDef<S>[],
  engine: AlarmEngineState,
  plant: S,
  now: number,
  dt: number,
): AlarmTransition[] {
  const transitions: AlarmTransition[] = [];
  for (const def of defs) {
    const value = def.read(plant);
    const current = engine.alarms.find((a) => a.key === def.key && isActive(a));
    const timer = (engine.timers[def.key] ??= { on: 0, off: 0 });
    let raiseCond = false;
    let clearCond = true;
    if (value !== null) {
      if (def.kind === 'high') {
        raiseCond = value > def.threshold;
        clearCond = value < def.threshold - def.deadband;
      } else if (def.kind === 'low') {
        raiseCond = value < def.threshold;
        clearCond = value > def.threshold + def.deadband;
      } else {
        raiseCond = value >= 0.5;
        clearCond = value < 0.5;
      }
    }
    if (!current) {
      timer.off = 0;
      timer.on = raiseCond ? timer.on + dt : 0;
      if (raiseCond && timer.on >= def.onDelay - 1e-9) {
        engine.seq += 1;
        const alarm: Alarm = {
          id: `ALM-${String(engine.seq).padStart(5, '0')}`,
          key: def.key,
          equipmentId: def.equipmentId,
          department: def.department,
          name: def.name,
          description: def.description,
          priority: def.priority,
          state: 'ACTIVE_UNACK',
          raisedAt: now,
          value: def.kind === 'state' ? null : value,
          threshold: def.kind === 'state' ? null : def.threshold,
          unit: def.unit,
        };
        engine.alarms.unshift(alarm);
        timer.on = 0;
        transitions.push({ alarm, change: 'RAISED' });
      }
    } else {
      timer.on = 0;
      if (def.kind !== 'state' && value !== null) current.value = value;
      timer.off = clearCond ? timer.off + dt : 0;
      if (clearCond && timer.off >= def.offDelay - 1e-9) {
        current.state = current.state === 'ACTIVE_ACK' ? 'CLEARED_ACK' : 'CLEARED_UNACK';
        current.clearedAt = now;
        timer.off = 0;
        transitions.push({ alarm: current, change: 'CLEARED' });
      }
    }
  }
  // Bound history kept in the engine.
  if (engine.alarms.length > 300) engine.alarms = engine.alarms.slice(0, 300);
  return transitions;
}

export function acknowledgeAlarm(engine: AlarmEngineState, id: string, by: string, now: number): Alarm | null {
  const a = engine.alarms.find((x) => x.id === id);
  if (!a || a.state === 'ACTIVE_ACK' || a.state === 'CLEARED_ACK') return null;
  a.state = a.state === 'ACTIVE_UNACK' ? 'ACTIVE_ACK' : 'CLEARED_ACK';
  a.ackedAt = now;
  a.ackedBy = by;
  return a;
}

/** Alarms an operator still needs to see: active, or cleared but not yet acknowledged. */
export function visibleAlarms(engine: AlarmEngineState): Alarm[] {
  return engine.alarms.filter((a) => a.state !== 'CLEARED_ACK');
}
