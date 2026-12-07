import type { ProductItem } from '../../src/types/contracts';

/**
 * Belt conveyor with discrete products.
 * - Belt speed v = vRated · (n / nRated): the belt moves only when its drive turns.
 * - Products are released at the infeed when the gap to the previous product ≥ spacing.
 * - Products advance by v·dt; sensors detect a product whose body covers the sensor position.
 * - The diverter removes products flagged as rejects when sorting is enabled.
 * - Products leaving the end of the belt are handed to packing.
 */
export interface ConveyorParams {
  length: number; // m
  ratedSpeed: number; // m/s at motor rated rpm
  motorRatedRpm: number;
  spacing: number; // m between released products
  productLength: number; // m
  inspectAt: number; // PE-101 position, m
  divertAt: number; // DV-101 position, m
  countAt: number; // PE-102 position, m
}

export interface ConveyorState {
  products: ProductItem[];
  nextId: number;
  pe101: boolean;
  pe102: boolean;
}

export interface ConveyorInput {
  motorRpm: number;
  infeedEnabled: boolean;
  sortingEnabled: boolean;
  isReject: () => boolean;
}

export interface ConveyorStepResult {
  state: ConveyorState;
  beltSpeed: number;
  diverted: number;
  delivered: number;
  pe101Rising: boolean;
  pe102Rising: boolean;
}

export function beltSpeed(p: ConveyorParams, rpm: number) {
  return (p.ratedSpeed * rpm) / p.motorRatedRpm;
}

function covers(p: ConveyorParams, items: ProductItem[], at: number) {
  return items.some((it) => it.x <= at && it.x + p.productLength >= at);
}

export function stepConveyor(p: ConveyorParams, s: ConveyorState, u: ConveyorInput, dt: number): ConveyorStepResult {
  const v = beltSpeed(p, u.motorRpm);
  let nextId = s.nextId;
  let products = s.products.map((it) => ({ ...it, x: it.x + v * dt }));
  let diverted = 0;
  if (u.sortingEnabled) {
    const kept = products.filter((it) => !(it.reject && it.x >= p.divertAt));
    diverted = products.length - kept.length;
    products = kept;
  }
  const remaining = products.filter((it) => it.x < p.length);
  const delivered = products.length - remaining.length;
  products = remaining;
  const last = products.reduce((min, it) => Math.min(min, it.x), Infinity);
  if (u.infeedEnabled && v > 0.01 && (products.length === 0 || last >= p.spacing)) {
    products.push({ id: nextId++, x: 0, reject: u.isReject() });
  }
  const pe101 = covers(p, products, p.inspectAt);
  const pe102 = covers(p, products, p.countAt);
  return {
    state: { products, nextId, pe101, pe102 },
    beltSpeed: v,
    diverted,
    delivered,
    pe101Rising: pe101 && !s.pe101,
    pe102Rising: pe102 && !s.pe102,
  };
}
