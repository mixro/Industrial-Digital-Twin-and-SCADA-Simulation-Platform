/**
 * Reduced-order three-phase induction motor model.
 *
 * Assumptions (documented in docs/models.md):
 * - Steady-state torque-slip curve from the Kloss formula, expressed in slip *speed* (rpm) so the same
 *   curve holds for line (DOL) and constant-V/f inverter (VFD) supply.
 * - Torque scales with (V / Vrated)^2, rotor current with slip, stator current = sqrt(I0^2 + Irotor^2).
 * - Mechanical dynamics: J dω/dt = Tm - Tload - Tfriction, integrated with a fixed sub-step.
 * - Thermal overload: first-order "thermal capacity used" accumulator, θ → 100·(I / Ipickup)^2.
 *   The relay trips when θ ≥ 100 %. This is an inverse-time approximation, not a certified relay curve.
 * Valid range: 0 to 1.1 × synchronous speed, 0.7 to 1.15 pu voltage, 5 to 60 Hz.
 */

export interface MotorParams {
  ratedKw: number;
  ratedVoltage: number; // V line-to-line
  ratedCurrent: number; // A
  ratedFreq: number; // Hz
  poles: number;
  ratedRpm: number;
  efficiency: number; // at rated load
  /** No-load (magnetizing) current as a fraction of rated current. */
  noLoadCurrentPu: number;
  /** Breakdown torque as a multiple of rated torque. */
  breakdownTorquePu: number;
  /** Total inertia seen by the shaft, motor + driven load, kg·m². */
  inertia: number;
  /** Thermal time constant while running (s). Cooling uses twice this when stopped. */
  thermalTau: number;
  /** Overload pickup as a multiple of rated current (service factor). */
  overloadPickupPu: number;
  /** Thermal state (%) below which a tripped relay may be reset. */
  resetThresholdPct: number;
  /** Rated vibration velocity at rated speed, mm/s RMS. */
  baseVibration: number;
}

export interface MotorDerived {
  syncRpmRated: number;
  ratedSlipRpm: number;
  ratedTorque: number;
  breakdownSlipRpm: number;
  rotorCurrentNorm: number;
}

export function deriveMotor(p: MotorParams): MotorDerived {
  const syncRpmRated = (120 * p.ratedFreq) / p.poles;
  const ratedSlipRpm = syncRpmRated - p.ratedRpm;
  const ratedTorque = (p.ratedKw * 1000) / ((p.ratedRpm * 2 * Math.PI) / 60);
  const k = p.breakdownTorquePu;
  // Choose the breakdown slip so that the Kloss curve passes through rated torque at rated slip.
  const breakdownSlipRpm = ratedSlipRpm * (k + Math.sqrt(k * k - 1));
  const rotorCurrentNorm = ratedSlipRpm / Math.hypot(ratedSlipRpm, breakdownSlipRpm);
  return { syncRpmRated, ratedSlipRpm, ratedTorque, breakdownSlipRpm, rotorCurrentNorm };
}

/** Synchronous speed Ns = 120 f / P (rpm). */
export function syncSpeed(freqHz: number, poles: number): number {
  return (120 * freqHz) / poles;
}

/** Electromagnetic torque (N·m) for a given supply frequency, voltage ratio and shaft speed. */
export function motorTorque(p: MotorParams, d: MotorDerived, freqHz: number, voltagePu: number, rpm: number): number {
  if (freqHz <= 0 || voltagePu <= 0) return 0;
  const ns = syncSpeed(freqHz, p.poles);
  const slip = ns - rpm; // rpm
  if (Math.abs(slip) < 1e-9) return 0;
  const tmax = p.breakdownTorquePu * d.ratedTorque;
  const sk = d.breakdownSlipRpm;
  const t = (2 * tmax) / (slip / sk + sk / slip);
  return t * voltagePu * voltagePu;
}

/** Stator current (A, RMS per phase). */
export function motorCurrent(p: MotorParams, d: MotorDerived, freqHz: number, voltagePu: number, rpm: number): number {
  if (freqHz <= 0 || voltagePu <= 0) return 0;
  const ns = syncSpeed(freqHz, p.poles);
  const slip = Math.abs(ns - rpm);
  const i0 = p.noLoadCurrentPu * p.ratedCurrent;
  const irRated = Math.sqrt(Math.max(0, p.ratedCurrent ** 2 - i0 ** 2));
  const ir = (irRated * (slip / Math.hypot(slip, d.breakdownSlipRpm))) / d.rotorCurrentNorm;
  return Math.hypot(i0, ir) * voltagePu;
}

export interface MotorDynamicState {
  rpm: number;
  thermalPct: number;
}

export interface MotorStepInput {
  freqHz: number;
  voltagePu: number;
  /** Supply connected (contactor closed / inverter modulating). */
  energized: boolean;
  /** Load torque function of speed (N·m), always ≥ 0, opposing rotation. */
  loadTorque: (rpm: number) => number;
  /** Multipliers for abstracted faults. */
  torqueFactor: number;
  currentFactor: number;
}

export interface MotorStepOutput {
  rpm: number;
  torque: number;
  current: number;
  inputKw: number;
  mechKw: number;
  powerFactor: number;
  thermalPct: number;
  loadPct: number;
}

/** Advance the motor by dt seconds using fixed sub-steps for numerical stability. */
export function stepMotor(
  p: MotorParams,
  d: MotorDerived,
  s: MotorDynamicState,
  u: MotorStepInput,
  dt: number,
  subSteps = 20,
): MotorStepOutput {
  const h = dt / subSteps;
  let rpm = s.rpm;
  let tm = 0;
  let tl = 0;
  const friction = 0.01 * d.ratedTorque;
  for (let i = 0; i < subSteps; i++) {
    tm = u.energized ? motorTorque(p, d, u.freqHz, u.voltagePu, rpm) * u.torqueFactor : 0;
    tl = u.loadTorque(rpm) + (rpm > 0.5 ? friction : 0);
    let net = tm - tl;
    // Static friction / load: a stalled shaft does not run backwards.
    if (rpm <= 0 && net < 0) net = 0;
    const omegaDot = net / p.inertia; // rad/s²
    rpm += (omegaDot * 60 * h) / (2 * Math.PI);
    if (rpm < 0) rpm = 0;
  }
  const current = u.energized ? motorCurrent(p, d, u.freqHz, u.voltagePu, rpm) * u.currentFactor : 0;
  const omega = (rpm * 2 * Math.PI) / 60;
  const mechKw = Math.max(0, (tm * omega) / 1000);
  // Losses: copper ∝ I², plus constant core loss while energized.
  const ratedLossKw = d.ratedTorque * ((p.ratedRpm * 2 * Math.PI) / 60) / 1000 * (1 / p.efficiency - 1);
  const copperKw = 0.6 * ratedLossKw * (current / p.ratedCurrent) ** 2;
  const coreKw = u.energized ? 0.4 * ratedLossKw * u.voltagePu ** 2 : 0;
  const inputKw = u.energized ? Math.max(0, (tm * omega) / 1000) + copperKw + coreKw : 0;
  const apparentKva = u.energized ? (Math.sqrt(3) * p.ratedVoltage * u.voltagePu * current) / 1000 : 0;
  const powerFactor = apparentKva > 0.01 ? Math.min(0.95, Math.max(0.05, inputKw / apparentKva)) : 0;

  // Thermal accumulator.
  const pickup = p.overloadPickupPu * p.ratedCurrent;
  const target = current > 0 ? 100 * (current / pickup) ** 2 : 0;
  const tau = current > 0 ? p.thermalTau : 2 * p.thermalTau;
  const thermalPct = s.thermalPct + ((target - s.thermalPct) * dt) / tau;

  return {
    rpm,
    torque: tm,
    current,
    inputKw,
    mechKw,
    powerFactor,
    thermalPct: Math.max(0, thermalPct),
    loadPct: (Math.max(0, tl) / d.ratedTorque) * 100,
  };
}
