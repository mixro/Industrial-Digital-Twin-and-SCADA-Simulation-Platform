/**
 * Open vertical tank, mass balance: A · dh/dt = Qin − Qout.
 * Units: area m², level m, flows m³/h. Overflow spills at full height (level is capped).
 */
export interface TankParams {
  area: number; // m²
  height: number; // m
}

export interface TankStep {
  levelM: number;
  overflowing: boolean;
}

export function stepTank(p: TankParams, levelM: number, inflow: number, outflow: number, dt: number): TankStep {
  const next = levelM + ((inflow - outflow) / 3600 / p.area) * dt;
  return { levelM: Math.min(p.height, Math.max(0, next)), overflowing: next > p.height };
}

export const levelPct = (p: TankParams, levelM: number) => (levelM / p.height) * 100;
export const volumeM3 = (p: TankParams, levelM: number) => levelM * p.area;
