/**
 * Discrete PI(D) controller with output limits and conditional-integration anti-windup.
 * Reverse/direct action is set by the sign of kp. Output in % (0..100).
 */
export interface PidParams {
  kp: number;
  ti: number; // integral time, s (0 = no integral)
  td: number; // derivative time, s
  outMin: number;
  outMax: number;
}

export interface PidState {
  integral: number;
  prevError: number;
  output: number;
}

export function newPid(initialOutput = 0): PidState {
  return { integral: initialOutput, prevError: 0, output: initialOutput };
}

export function stepPid(p: PidParams, s: PidState, setpoint: number, pv: number, dt: number): PidState {
  const error = setpoint - pv;
  const pTerm = p.kp * error;
  const dTerm = p.td > 0 ? (p.kp * p.td * (error - s.prevError)) / dt : 0;
  let integral = s.integral;
  if (p.ti > 0) {
    const candidate = integral + ((p.kp * error) / p.ti) * dt;
    const unclamped = pTerm + candidate + dTerm;
    // Only integrate when it does not push further into saturation.
    if ((unclamped < p.outMax || error * p.kp < 0) && (unclamped > p.outMin || error * p.kp > 0)) integral = candidate;
  }
  const output = Math.min(p.outMax, Math.max(p.outMin, pTerm + integral + dTerm));
  return { integral, prevError: error, output };
}

/** Bumpless transfer: set the integral so the output equals the current manual value. */
export function trackPid(s: PidState, output: number): PidState {
  return { ...s, integral: output, output };
}
