/**
 * Jacketed, heated process vessel TK-301 (lumped thermal capacity).
 *
 *   C · dT/dt = Q_heater + Q_process − Q_cooling − UA_loss · (T − T_amb)
 *   Q_cooling = UA_jacket · (T − T_cw) · valve    (only while cooling water flows)
 *
 * Assumptions: well mixed (one temperature), constant properties, the jacket duty is linear in the
 * cooling valve opening and in the temperature difference. The thermal capacity is reduced for
 * training so that faults develop in minutes; see docs/models.md.
 * Valid range: 0 to 120 °C, water below boiling.
 */
export interface VesselParams {
  capacityKjPerK: number; // effective thermal capacity C (kJ/K)
  heaterKw: number; // rated heater power
  processKw: number; // heat released by the agitated process (reaction + agitation) while AG-301 runs
  uaLossKwPerK: number; // losses to ambient
  uaJacketKwPerK: number; // jacket heat transfer at full cooling valve opening
  ambientC: number;
}

export interface VesselInput {
  heaterFrac: number; // 0..1 heater power actually delivered
  processOn: boolean;
  extraProcessKw: number; // abstracted fault: runaway / overtemperature
  coolingValveFrac: number; // 0..1
  coolingWaterFlowFrac: number; // 0..1 of design flow
  coolingWaterC: number;
}

export interface VesselOutput {
  tempC: number;
  qHeater: number;
  qProcess: number;
  qCooling: number;
  qLoss: number;
  /** dT/dt in K/min. */
  ratePerMin: number;
}

export function stepVessel(p: VesselParams, tempC: number, u: VesselInput, dt: number): VesselOutput {
  const qHeater = p.heaterKw * clamp01(u.heaterFrac);
  const qProcess = (u.processOn ? p.processKw : 0) + u.extraProcessKw;
  // Jacket duty saturates gently with flow (film coefficient falls as flow drops).
  const flowFactor = Math.sqrt(clamp01(u.coolingWaterFlowFrac));
  const qCooling = Math.max(0, p.uaJacketKwPerK * (tempC - u.coolingWaterC) * clamp01(u.coolingValveFrac) * flowFactor);
  const qLoss = p.uaLossKwPerK * (tempC - p.ambientC);
  const dTdt = (qHeater + qProcess - qCooling - qLoss) / p.capacityKjPerK;
  return { tempC: tempC + dTdt * dt, qHeater, qProcess, qCooling, qLoss, ratePerMin: dTdt * 60 };
}

/**
 * Split-range output of TIC-301: 0–50 % opens the cooling valve (100 % open at 0), 50–100 % drives the heater.
 * There is no overlap, so heating and cooling never fight each other.
 */
export function splitRange(outputPct: number): { coolingPct: number; heaterPct: number } {
  const o = Math.min(100, Math.max(0, outputPct));
  return { coolingPct: o < 50 ? ((50 - o) / 50) * 100 : 0, heaterPct: o > 50 ? ((o - 50) / 50) * 100 : 0 };
}

/** First-order lag used for sensor dynamics. */
export function lag(prev: number, target: number, tau: number, dt: number): number {
  return tau <= 0 ? target : prev + ((target - prev) * dt) / tau;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
