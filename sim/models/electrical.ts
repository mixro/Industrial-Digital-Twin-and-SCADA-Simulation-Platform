/**
 * Simplified balanced three-phase distribution (explicit assumptions):
 * - Loads are summed as P and Q at the 400 V bus.
 * - Bus voltage = grid voltage (pu) × (1 − transformer regulation), regulation ≈ 4 % × loading × sin-ish factor.
 * - Line current I = S / (√3 · V_LL). Power factor = P / S.
 * This is not a load-flow or short-circuit study.
 */
export interface LoadPQ {
  kw: number;
  kvar: number;
}

export function pqFromPf(kw: number, pf: number): LoadPQ {
  const p = Math.max(0, kw);
  if (pf <= 0 || pf >= 1) return { kw: p, kvar: 0 };
  return { kw: p, kvar: p * Math.tan(Math.acos(pf)) };
}

export interface BusResult {
  kw: number;
  kvar: number;
  kva: number;
  pf: number;
  currentA: number;
  voltageLL: number;
  txLoadingPct: number;
}

export function solveBus(
  loads: LoadPQ[],
  gridVoltagePu: number,
  energized: boolean,
  nominalV: number,
  txKva: number,
  txImpedancePu: number,
): BusResult {
  if (!energized) return { kw: 0, kvar: 0, kva: 0, pf: 0, currentA: 0, voltageLL: 0, txLoadingPct: 0 };
  const kw = loads.reduce((s, l) => s + l.kw, 0);
  const kvar = loads.reduce((s, l) => s + l.kvar, 0);
  const kva = Math.hypot(kw, kvar);
  const loading = kva / txKva;
  const sinPhi = kva > 0 ? kvar / kva : 0;
  const drop = txImpedancePu * loading * (0.25 + 0.75 * sinPhi);
  const voltageLL = nominalV * gridVoltagePu * (1 - drop);
  const currentA = voltageLL > 0 ? (kva * 1000) / (Math.sqrt(3) * voltageLL) : 0;
  return { kw, kvar, kva, pf: kva > 0 ? kw / kva : 0, currentA, voltageLL, txLoadingPct: loading * 100 };
}
