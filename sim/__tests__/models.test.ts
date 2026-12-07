import { describe, expect, it } from 'vitest';
import { deriveMotor, motorCurrent, motorTorque, stepMotor, syncSpeed } from '../models/motor';
import { pumpOperatingFlow, stepPump } from '../models/pump';
import { stepTank } from '../models/tank';
import { stepConveyor, type ConveyorState } from '../models/conveyor';
import { solveBus, pqFromPf } from '../models/electrical';
import { newPid, stepPid } from '../control/pid';
import { M101, M201, P201, TANK, CV101 } from '../plant/config';

const d101 = deriveMotor(M101);

describe('induction motor', () => {
  it('synchronous speed is 120 f / P', () => {
    expect(syncSpeed(50, 4)).toBe(1500);
    expect(syncSpeed(50, 2)).toBe(3000);
    expect(syncSpeed(25, 4)).toBe(750);
  });

  it('produces rated torque and rated current at rated slip', () => {
    expect(motorTorque(M101, d101, 50, 1, M101.ratedRpm)).toBeCloseTo(d101.ratedTorque, 3);
    expect(motorCurrent(M101, d101, 50, 1, M101.ratedRpm)).toBeCloseTo(M101.ratedCurrent, 3);
  });

  it('draws several times rated current at standstill on line (DOL)', () => {
    const d = deriveMotor(M201);
    const i = motorCurrent(M201, d, 50, 1, 0);
    expect(i / M201.ratedCurrent).toBeGreaterThan(4);
    expect(i / M201.ratedCurrent).toBeLessThan(8);
  });

  it('settles at a speed below synchronous that falls as load rises', () => {
    const run = (loadPu: number) => {
      // Start near speed: at full load the DOL starting torque alone would not break away.
      let s = { rpm: 1400, thermalPct: 0 };
      let out = stepMotor(M101, d101, s, { energized: true, freqHz: 50, voltagePu: 1, loadTorque: () => loadPu * d101.ratedTorque, torqueFactor: 1, currentFactor: 1 }, 0.1);
      for (let i = 0; i < 200; i++) {
        s = { rpm: out.rpm, thermalPct: out.thermalPct };
        out = stepMotor(M101, d101, s, { energized: true, freqHz: 50, voltagePu: 1, loadTorque: () => loadPu * d101.ratedTorque, torqueFactor: 1, currentFactor: 1 }, 0.1);
      }
      return out;
    };
    const light = run(0.3);
    const rated = run(1.0);
    expect(light.rpm).toBeLessThan(1500);
    expect(light.rpm).toBeGreaterThan(rated.rpm);
    expect(rated.rpm).toBeCloseTo(M101.ratedRpm, -1);
    expect(rated.current).toBeGreaterThan(light.current);
    // Power balance: mechanical power = T·ω and input > output.
    expect(rated.mechKw).toBeCloseTo((rated.torque * rated.rpm * 2 * Math.PI) / 60 / 1000, 3);
    expect(rated.inputKw).toBeGreaterThan(rated.mechKw);
  });

  it('takes time to accelerate (not instantaneous)', () => {
    const out = stepMotor(M101, d101, { rpm: 0, thermalPct: 0 }, { energized: true, freqHz: 50, voltagePu: 1, loadTorque: () => 0.5 * d101.ratedTorque, torqueFactor: 1, currentFactor: 1 }, 0.1);
    expect(out.rpm).toBeGreaterThan(0);
    expect(out.rpm).toBeLessThan(400);
  });

  it('coasts down when de-energized and never turns backwards', () => {
    let rpm = 1400;
    for (let i = 0; i < 300; i++) rpm = stepMotor(M101, d101, { rpm, thermalPct: 0 }, { energized: false, freqHz: 0, voltagePu: 0, loadTorque: () => 0.5 * d101.ratedTorque, torqueFactor: 1, currentFactor: 1 }, 0.1).rpm;
    expect(rpm).toBe(0);
  });

  it('thermal state rises toward 100·(I/Ipickup)²', () => {
    let th = 0;
    for (let i = 0; i < 6000; i++) th = stepMotor(M101, d101, { rpm: M101.ratedRpm, thermalPct: th }, { energized: true, freqHz: 50, voltagePu: 1, loadTorque: () => d101.ratedTorque, torqueFactor: 1, currentFactor: 1 }, 0.1).thermalPct;
    // Current at rated torque is within a few % of nameplate, so allow ±3 points.
    expect(Math.abs(th - 100 / M101.overloadPickupPu ** 2)).toBeLessThan(3);
  });
});

describe('pump and tank', () => {
  const healthy = { valvePct: 100, blockage: 1, primed: true, headFactor: 1 };
  it('produces no flow when stopped, unprimed or with the valve closed', () => {
    expect(pumpOperatingFlow(P201, { ...healthy, rpm: 0 })).toBe(0);
    expect(pumpOperatingFlow(P201, { ...healthy, rpm: P201.ratedRpm, primed: false })).toBe(0);
    expect(pumpOperatingFlow(P201, { ...healthy, rpm: P201.ratedRpm, valvePct: 0 })).toBe(0);
  });
  it('operating point lies on both the pump curve and the system curve', () => {
    const q = pumpOperatingFlow(P201, { ...healthy, rpm: P201.ratedRpm });
    const hp = P201.shutoffHead - P201.pumpCoeff * q * q;
    const hs = P201.staticHead + (P201.pipeCoeff + P201.valveCoeffOpen) * q * q;
    expect(hp).toBeCloseTo(hs, 6);
    expect(q).toBeGreaterThan(20);
  });
  it('throttling the valve reduces flow and raises discharge pressure', () => {
    let a = stepPump(P201, 0, { ...healthy, rpm: P201.ratedRpm }, 0.1);
    let b = stepPump(P201, 0, { ...healthy, rpm: P201.ratedRpm, valvePct: 30 }, 0.1);
    for (let i = 0; i < 100; i++) {
      a = stepPump(P201, a.flow, { ...healthy, rpm: P201.ratedRpm }, 0.1);
      b = stepPump(P201, b.flow, { ...healthy, rpm: P201.ratedRpm, valvePct: 30 }, 0.1);
    }
    expect(b.flow).toBeLessThan(a.flow);
    expect(b.dischargeBar).toBeGreaterThan(a.dischargeBar);
  });
  it('tank level follows inflow minus outflow', () => {
    // 4 m² tank, +36 m³/h net for 100 s = 1 m³ = 0.25 m
    expect(stepTank(TANK, 1, 36, 0, 100).levelM).toBeCloseTo(1.25, 6);
    expect(stepTank(TANK, 1, 0, 36, 100).levelM).toBeCloseTo(0.75, 6);
    expect(stepTank(TANK, 2.49, 100, 0, 100).overflowing).toBe(true);
  });
});

describe('conveyor', () => {
  const empty: ConveyorState = { products: [], nextId: 1, pe101: false, pe102: false };
  it('products do not move when the drive is stopped', () => {
    const s = { ...empty, products: [{ id: 1, x: 1, reject: false }] };
    const r = stepConveyor(CV101, s, { motorRpm: 0, infeedEnabled: true, sortingEnabled: true, isReject: () => false }, 1);
    expect(r.state.products[0].x).toBe(1);
    expect(r.state.products.length).toBe(1);
  });
  it('counts products passing the outfeed photo-eye from movement', () => {
    let s = empty;
    let counted = 0;
    for (let i = 0; i < 600; i++) {
      const r = stepConveyor(CV101, s, { motorRpm: CV101.motorRatedRpm, infeedEnabled: true, sortingEnabled: true, isReject: () => false }, 0.1);
      if (r.pe102Rising) counted++;
      s = r.state;
    }
    // 60 s at 0.5 m/s with 0.8 m spacing ≈ 37 released, minus those still on the belt.
    expect(counted).toBeGreaterThan(25);
    expect(counted).toBeLessThan(40);
  });
  it('diverts rejects only when sorting is enabled', () => {
    const s = { ...empty, products: [{ id: 1, x: CV101.divertAt - 0.01, reject: true }] };
    const on = stepConveyor(CV101, s, { motorRpm: CV101.motorRatedRpm, infeedEnabled: false, sortingEnabled: true, isReject: () => false }, 0.1);
    const off = stepConveyor(CV101, s, { motorRpm: CV101.motorRatedRpm, infeedEnabled: false, sortingEnabled: false, isReject: () => false }, 0.1);
    expect(on.diverted).toBe(1);
    expect(off.diverted).toBe(0);
  });
});

describe('electrical and control', () => {
  it('computes S, I and PF consistently', () => {
    const r = solveBus([pqFromPf(100, 0.8)], 1, true, 400, 250, 0);
    expect(r.kva).toBeCloseTo(125, 6);
    expect(r.pf).toBeCloseTo(0.8, 6);
    expect(r.currentA).toBeCloseTo((125 * 1000) / (Math.sqrt(3) * 400), 6);
    expect(solveBus([pqFromPf(100, 0.8)], 1, false, 400, 250, 0.04).voltageLL).toBe(0);
  });
  it('PI controller removes steady error and respects output limits', () => {
    let pid = newPid(0);
    let pv = 0;
    for (let i = 0; i < 4000; i++) {
      pid = stepPid({ kp: 2, ti: 10, td: 0, outMin: 0, outMax: 100 }, pid, 50, pv, 0.1);
      pv += (pid.output - pv) * 0.01; // first-order process
    }
    expect(pv).toBeCloseTo(50, 0);
    expect(pid.output).toBeLessThanOrEqual(100);
  });
});
