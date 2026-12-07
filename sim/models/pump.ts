/**
 * Centrifugal pump and pipe system, reduced-order.
 *
 * Pump curve:   Hp(Q, n) = H0 · (n/n0)² − kp · Q²       (affinity law for head)
 * System curve: Hs(Q)    = Hstatic + (Kpipe + Kvalve(x) · blockage) · Q²
 * Operating point where Hp = Hs. Kvalve(x) = Kv100 / (x/100)², closed below 2 % opening.
 * Flow follows the operating point with a first-order lag (fluid inertia).
 * Units: Q in m³/h, H in m, pressure in bar, power in kW. Water at 20 °C (ρ = 998 kg/m³).
 */

export interface PumpParams {
  shutoffHead: number; // H0, m at n0
  ratedRpm: number; // n0
  pumpCoeff: number; // kp, m / (m³/h)²
  staticHead: number; // m
  pipeCoeff: number; // m / (m³/h)²
  valveCoeffOpen: number; // m / (m³/h)² at 100 % open
  efficiency: number; // hydraulic, at best efficiency point
  flowTau: number; // s
}

export interface PumpInput {
  rpm: number;
  valvePct: number;
  /** Multiplies the valve/pipe resistance (blocked discharge = large). */
  blockage: number;
  /** Pump primed: false when the suction tank is empty (dry running). */
  primed: boolean;
  /** 0..1 head degradation, 1 = healthy impeller. */
  headFactor: number;
}

export interface PumpOutput {
  flow: number; // m³/h
  head: number; // m
  dischargeBar: number;
  hydraulicKw: number;
  shaftKw: number;
}

const RHO = 998;
const G = 9.81;

export function pumpOperatingFlow(p: PumpParams, u: PumpInput): number {
  if (!u.primed || u.valvePct < 2) return 0;
  const r = u.rpm / p.ratedRpm;
  const h0 = p.shutoffHead * r * r * u.headFactor;
  const kValve = p.valveCoeffOpen / (u.valvePct / 100) ** 2;
  const k = p.pumpCoeff + (p.pipeCoeff + kValve) * u.blockage;
  const avail = h0 - p.staticHead;
  if (avail <= 0) return 0;
  return Math.sqrt(avail / k);
}

export function stepPump(p: PumpParams, prevFlow: number, u: PumpInput, dt: number): PumpOutput {
  const target = pumpOperatingFlow(p, u);
  const flow = Math.max(0, prevFlow + ((target - prevFlow) * dt) / p.flowTau);
  const r = u.rpm / p.ratedRpm;
  const head = Math.max(0, p.shutoffHead * r * r * u.headFactor - p.pumpCoeff * flow * flow);
  const q = flow / 3600;
  const hydraulicKw = (RHO * G * q * head) / 1000;
  // Shaft power: hydraulic power / efficiency, plus disc friction ∝ n³ (keeps power > 0 at shut-off).
  const bepHydraulicKw = (RHO * G * (p.shutoffHead * 0.6) * 0.0069) / 1000; // ~25 m³/h reference point
  const discKw = 0.35 * (bepHydraulicKw / p.efficiency) * r ** 3 * (u.primed ? 1 : 0.15);
  const shaftKw = hydraulicKw / p.efficiency + discKw;
  return { flow, head, dischargeBar: (RHO * G * head) / 1e5, hydraulicKw, shaftKw };
}

/** Shaft load torque (N·m) the pump presents to its motor at a given speed and current flow. */
export function pumpLoadTorque(p: PumpParams, rpm: number, flow: number, u: Omit<PumpInput, 'rpm'>): number {
  if (rpm < 1) return 0;
  const out = stepPump(p, flow, { ...u, rpm }, 0);
  const omega = (rpm * 2 * Math.PI) / 60;
  return (out.shaftKw * 1000) / omega;
}
