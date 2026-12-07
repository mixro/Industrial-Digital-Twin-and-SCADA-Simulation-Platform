/**
 * Utility models: compressed-air receiver, cooling-water loop with tower, and standby diesel generator.
 * Reduced-order and documented in docs/models.md.
 */

// ------------------------------------------------------------------ compressed air

export interface AirParams {
  receiverM3: number; // receiver + pipework volume
  compressorNm3Min: number; // free air delivery when loaded
  demandNm3Min: number; // plant demand at 7 bar g
  loadBarG: number; // compressor loads below this pressure
  unloadBarG: number; // and unloads above this one
  loadedKw: number;
  unloadedKw: number;
}

const P_ATM = 1.013; // bar a

/**
 * Isothermal receiver: dP/dt = P_atm · (Q_in − Q_out) / V, flows in Nm³/s.
 * Demand behaves like orifices: proportional to absolute pressure.
 */
export function stepReceiver(p: AirParams, pressBarG: number, u: { delivering: boolean; leakNm3Min: number; extraDemandNm3Min: number }, dt: number) {
  const absRatio = Math.max(0, pressBarG + P_ATM) / (7 + P_ATM);
  const qIn = u.delivering ? p.compressorNm3Min : 0;
  const qOut = (p.demandNm3Min + u.leakNm3Min + u.extraDemandNm3Min) * absRatio;
  const dPdt = (P_ATM * (qIn - qOut)) / 60 / p.receiverM3;
  return { pressBarG: Math.max(0, pressBarG + dPdt * dt), qIn, qOut };
}

/** Load/unload hysteresis of the compressor controller. */
export function nextLoaded(loaded: boolean, pressBarG: number, p: AirParams): boolean {
  if (pressBarG <= p.loadBarG) return true;
  if (pressBarG >= p.unloadBarG) return false;
  return loaded;
}

// ------------------------------------------------------------------ cooling water

export interface CoolingParams {
  designFlowM3h: number;
  wetBulbC: number;
  /** Tower capacity (kW per K of approach) with the fan running, and with natural draught only. */
  towerKwPerKFan: number;
  towerKwPerKNatural: number;
  tau: number; // s, basin + pipework thermal lag
}

/** Supply temperature relaxes toward wet bulb + duty / tower capacity. */
export function stepCoolingWater(p: CoolingParams, supplyC: number, u: { dutyKw: number; fanOn: boolean; flowFrac: number }, dt: number) {
  const cap = u.fanOn ? p.towerKwPerKFan : p.towerKwPerKNatural;
  const target = p.wetBulbC + 3 + u.dutyKw / cap;
  const next = supplyC + ((target - supplyC) * dt) / p.tau;
  // Return temperature from the duty picked up: ΔT = Q / (ṁ · cp).
  const massKgS = (p.designFlowM3h * Math.max(0.02, u.flowFrac) * 1000) / 3600;
  const returnC = next + (u.flowFrac > 0.02 ? u.dutyKw / (massKgS * 4.186) : 0);
  return { supplyC: next, returnC };
}

// ------------------------------------------------------------------ standby generator

export interface GeneratorParams {
  ratedKva: number;
  ratedPf: number;
  startDelay: number; // s utility must be absent before the start signal
  crankTime: number; // s per crank attempt
  maxCrankAttempts: number;
  rampTime: number; // s from crank success to rated voltage and frequency
  transferDelay: number; // s stable output before the ATS transfers
  retransferDelay: number; // s utility must be healthy before transferring back
  cooldownTime: number; // s unloaded run after retransfer
  fuelTankL: number;
  overloadTripPct: number;
}

/** Diesel consumption in L/h: idle share plus a term proportional to load (typical for 100–200 kVA sets). */
export function fuelRateLph(kw: number, ratedKw: number): number {
  return 0.08 * ratedKw * 0.25 + 0.24 * kw;
}

/** Isochronous governor with a small load-dependent dip; AVR keeps voltage within a few %. */
export function generatorOutput(loadPu: number): { voltagePu: number; freq: number } {
  const l = Math.max(0, loadPu);
  return { voltagePu: 1 - 0.03 * l, freq: 50 - 0.3 * l };
}
