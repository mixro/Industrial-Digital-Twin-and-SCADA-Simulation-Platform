import type { Command, EquipmentStatus, EventType, FaultType } from '../../src/types/contracts';
import * as C from '../plant/config';
import { nextMotorState, type MotorTrigger } from '../state-machines/motorStateMachine';
import { newPid, stepPid, trackPid } from '../control/pid';
import { lag, splitRange, stepVessel } from '../models/thermal';
import { fuelRateLph, generatorOutput, nextLoaded, stepCoolingWater, stepReceiver } from '../models/utilities';
import { pqFromPf, type LoadPQ } from '../models/electrical';
import type { AuxDrive, PlantState } from './state';

/**
 * Subsystems: standby generator + ATS, compressed air, cooling water and the heated vessel.
 * Kept out of engine.ts so each area reads on its own; the engine calls these in a fixed order.
 */
export interface EngineCtx {
  s: PlantState;
  event(type: EventType, message: string, equipmentId?: string, user?: string): void;
  faultActive(id: string, f: FaultType): boolean;
}

type Result = { accepted: boolean; reason?: string };
const ok: Result = { accepted: true };
const no = (reason: string): Result => ({ accepted: false, reason });
const running = (d: AuxDrive) => d.state === 'RUNNING' || d.state === 'STARTING';

// ------------------------------------------------------------------ baseline

export function baselineSubsystems(): Pick<PlantState, 'tk301' | 'tt301' | 'tic301' | 'h301' | 'tcv301' | 'ag301' | 'gen' | 'ats' | 'c401' | 'air' | 'p401' | 'ct401' | 'cw'> {
  const drive = (autoRestart: boolean): AuxDrive => ({ state: 'RUNNING', requested: true, timer: 0, autoRestart });
  return {
    tk301: { tempC: 60, qHeater: 0, qProcess: 20, qCooling: 18, qLoss: 2, ratePerMin: 0, tshh: false },
    tt301: { value: 60, quality: 'GOOD' },
    tic301: { mode: 'AUTO', sp: 60, pid: newPid(28) },
    h301: { pct: 0 },
    tcv301: { pos: 44 },
    ag301: drive(false),
    gen: { state: 'STANDBY', timer: 0, attempts: 0, fuelL: 0.85 * C.G01.fuelTankL, kw: 0, kvar: 0, loadPct: 0, voltagePu: 0, freq: 0, testRun: false, overloadTimer: 0 },
    ats: { mode: 'AUTO', source: 'UTILITY', lostTimer: 0, okTimer: 30, readyTimer: 0 },
    c401: { ...drive(true), loaded: true, hotTimer: 0 },
    air: { pressBarG: 7.0, qIn: 0, qOut: 0 },
    p401: { ...drive(true), flowFrac: 1 },
    ct401: drive(true),
    cw: { supplyC: 27, returnC: 27.7, dutyKw: 23 },
  };
}

// ------------------------------------------------------------------ fixed-speed auxiliary drives

function auxTransition(c: EngineCtx, id: string, d: AuxDrive, trigger: MotorTrigger, why?: string): boolean {
  const next = nextMotorState(d.state, trigger);
  if (!next) return false;
  const prev = d.state;
  d.state = next;
  d.timer = 0;
  if (next === 'TRIPPED' || next === 'FAULTED') d.tripReason = why;
  if (next === 'STOPPED') d.tripReason = undefined;
  c.event(trigger === 'PROTECTION_TRIP' ? 'PROTECTION' : 'EQUIPMENT', `${id} ${prev} → ${next}${why ? ` (${why})` : ''}`, id);
  return true;
}

function stepAux(c: EngineCtx, id: string, d: AuxDrive, supplyOk: boolean, dt: number, startTime = 2, stopTime = 4) {
  if (running(d) && !supplyOk) auxTransition(c, id, d, 'SUPPLY_LOST', 'supply lost');
  d.timer += dt;
  if (d.state === 'STARTING' && d.timer >= startTime) auxTransition(c, id, d, 'REACHED_SPEED');
  if (d.state === 'STOPPING' && d.timer >= stopTime) auxTransition(c, id, d, 'STOPPED_ROTATING');
  if (d.state === 'STOPPED' && d.requested && d.autoRestart && supplyOk && d.timer >= 5) {
    auxTransition(c, id, d, 'START', 'automatic restart after supply returned');
  }
}

function startAux(c: EngineCtx, id: string, d: AuxDrive, energized: boolean, who: string, permissive?: string | null): Result {
  if (running(d)) return no(`${id} is already running`);
  if (d.state === 'TRIPPED' || d.state === 'FAULTED') return no(`${id} is tripped: reset required`);
  if (d.state === 'STOPPING') return no(`${id} is still stopping`);
  if (!energized) return no('permissive: MCC-01 is not energized');
  if (permissive) return no(permissive);
  d.requested = true;
  auxTransition(c, id, d, 'START', `start command from ${who}`);
  return ok;
}

function stopAux(c: EngineCtx, id: string, d: AuxDrive, who: string): Result {
  if (!running(d)) return no(`${id} is not running`);
  d.requested = false;
  auxTransition(c, id, d, 'STOP', `stop command from ${who}`);
  return ok;
}

function resetAux(c: EngineCtx, id: string, d: AuxDrive, stillFaulty: boolean): Result {
  if (d.state !== 'TRIPPED' && d.state !== 'FAULTED') return no(`${id} is not tripped`);
  if (stillFaulty) return no(`${id}: the fault is still present`);
  d.requested = false;
  auxTransition(c, id, d, 'RESET', 'protection reset');
  return ok;
}

// ------------------------------------------------------------------ supply: generator + ATS

/** Runs before the bus is solved. Returns whether BUS-01 is fed from the generator. */
export function stepSupply(c: EngineCtx, dt: number): { onGenerator: boolean } {
  const s = c.s;
  const g = s.gen;
  const a = s.ats;
  const P = C.G01;
  const utilOk = s.grid.available; // sensed at the TX-01 secondary, ahead of CB-01

  if (utilOk) {
    a.okTimer += dt;
    a.lostTimer = 0;
  } else {
    a.lostTimer += dt;
    a.okTimer = 0;
  }

  // Start signal
  if (a.mode === 'AUTO' && !utilOk && a.lostTimer >= P.startDelay && g.state === 'STANDBY') {
    g.state = 'CRANKING';
    g.timer = 0;
    g.attempts = 1;
    c.event('EQUIPMENT', 'G-01 start signal from ATS-01 (utility supply lost)', 'G-01');
  }

  // Engine sequence
  g.timer += dt;
  if (g.state === 'CRANKING' && g.timer >= P.crankTime) {
    if (c.faultActive('G-01', 'GENERATOR_FAIL_TO_START')) {
      if (g.attempts >= P.maxCrankAttempts) {
        g.state = 'FAILED';
        g.failReason = `failed to start after ${P.maxCrankAttempts} attempts`;
        c.event('PROTECTION', `G-01 failed to start after ${P.maxCrankAttempts} crank attempts`, 'G-01');
      } else {
        c.event('EQUIPMENT', `G-01 crank attempt ${g.attempts} failed, retrying`, 'G-01');
        g.attempts += 1;
        g.timer = 0;
      }
    } else {
      g.state = 'RAMPING';
      g.timer = 0;
    }
  }
  if (g.state === 'RAMPING' && g.timer >= P.rampTime) {
    g.state = 'RUNNING';
    g.timer = 0;
    c.event('EQUIPMENT', 'G-01 running at rated voltage and frequency', 'G-01');
  }
  if (g.state === 'COOLDOWN' && g.timer >= P.cooldownTime) {
    g.state = 'STANDBY';
    g.timer = 0;
    c.event('EQUIPMENT', 'G-01 cooled down, back to standby', 'G-01');
  }

  // Transfer logic
  if (a.source === 'UTILITY') {
    if (a.mode === 'AUTO' && !utilOk && g.state === 'RUNNING') {
      a.readyTimer += dt;
      if (a.readyTimer >= P.transferDelay) {
        a.source = 'GENERATOR';
        a.readyTimer = 0;
        g.testRun = false;
        c.event('EQUIPMENT', 'ATS-01 transferred BUS-01 to generator G-01', 'ATS-01');
      }
    } else a.readyTimer = 0;
    // Utility came back before the transfer: cool the set down.
    if (g.state === 'RUNNING' && !g.testRun && utilOk && a.okTimer >= P.retransferDelay) {
      g.state = 'COOLDOWN';
      g.timer = 0;
    }
  } else {
    const genDead = g.state !== 'RUNNING';
    if (utilOk && (a.okTimer >= P.retransferDelay || genDead)) {
      a.source = 'UTILITY';
      c.event('EQUIPMENT', genDead ? 'ATS-01 returned BUS-01 to the utility (generator lost)' : 'ATS-01 returned BUS-01 to the utility supply', 'ATS-01');
      if (g.state === 'RUNNING') {
        g.state = 'COOLDOWN';
        g.timer = 0;
      }
    }
  }

  const onGenerator = a.source === 'GENERATOR';
  if (onGenerator && g.state === 'RUNNING' && c.faultActive('BUS-01', 'SHORT_CIRCUIT')) {
    g.state = 'FAILED';
    g.failReason = 'generator breaker tripped on bus fault';
    c.event('PROTECTION', 'G-01 breaker tripped: fault on BUS-01', 'G-01');
  }

  // Output
  const loadPu = onGenerator ? g.loadPct / 100 : 0;
  if (g.state === 'RUNNING' || g.state === 'COOLDOWN') Object.assign(g, generatorOutput(loadPu));
  else if (g.state === 'RAMPING') {
    g.voltagePu = Math.min(1, g.timer / P.rampTime);
    g.freq = 50 * g.voltagePu;
  } else {
    g.voltagePu = 0;
    g.freq = 0;
  }
  const engineRunning = g.state === 'RAMPING' || g.state === 'RUNNING' || g.state === 'COOLDOWN';
  if (engineRunning) {
    g.fuelL = Math.max(0, g.fuelL - (fuelRateLph(onGenerator ? g.kw : 0, P.ratedKva * P.ratedPf) * dt) / 3600);
    if (g.fuelL <= 0) {
      g.state = 'FAILED';
      g.failReason = 'out of fuel';
      c.event('PROTECTION', 'G-01 stopped: out of fuel', 'G-01');
    }
  }
  if (onGenerator && g.loadPct > P.overloadTripPct) {
    g.overloadTimer += dt;
    if (g.overloadTimer >= 5 && g.state === 'RUNNING') {
      g.state = 'FAILED';
      g.failReason = `overload ${g.loadPct.toFixed(0)} %`;
      c.event('PROTECTION', `G-01 breaker tripped on overload (${g.loadPct.toFixed(0)} %)`, 'G-01');
    }
  } else g.overloadTimer = 0;

  return { onGenerator: a.source === 'GENERATOR' };
}

// ------------------------------------------------------------------ utilities: air and cooling water

export function stepUtilities(c: EngineCtx, energized: boolean, dt: number) {
  const s = c.s;

  // Cooling water pump P-401
  const p = s.p401;
  stepAux(c, 'P-401', p, energized, dt);
  if (running(p) && c.faultActive('P-401', 'COOLING_FAILURE')) {
    auxTransition(c, 'P-401', p, 'PROTECTION_TRIP', 'motor protection: pump failure');
  }
  p.flowFrac = lag(p.flowFrac, p.state === 'RUNNING' ? 1 : p.state === 'STARTING' ? 0.5 : 0, 3, dt);

  // Cooling tower fan CT-401
  const f = s.ct401;
  stepAux(c, 'CT-401', f, energized, dt);
  if (running(f) && c.faultActive('CT-401', 'FAN_FAILURE')) auxTransition(c, 'CT-401', f, 'PROTECTION_TRIP', 'fan motor failure');

  // Compressor C-401 and receiver R-401
  const k = s.c401;
  stepAux(c, 'C-401', k, energized, dt, 3, 4);
  if (running(k) && c.faultActive('C-401', 'COMPRESSOR_FAILURE')) {
    auxTransition(c, 'C-401', k, 'PROTECTION_TRIP', 'compressor fault (high discharge temperature)');
  }
  k.loaded = k.state === 'RUNNING' ? nextLoaded(k.loaded, s.air.pressBarG, C.AIR) : false;
  // Without cooling water the aftercooler overheats and the compressor trips after a minute loaded.
  k.hotTimer = k.loaded && p.flowFrac < 0.2 ? k.hotTimer + dt : Math.max(0, k.hotTimer - dt);
  if (k.hotTimer >= 60 && running(k)) {
    auxTransition(c, 'C-401', k, 'PROTECTION_TRIP', 'high discharge temperature: no cooling water');
    k.hotTimer = 0;
  }
  const air = stepReceiver(C.AIR, s.air.pressBarG, { delivering: k.loaded, leakNm3Min: c.faultActive('R-401', 'AIR_LEAK') ? C.AIR_LEAK_NM3MIN : 0, extraDemandNm3Min: 0 }, dt);
  s.air = air;

  // Cooling water temperatures
  const duty = s.tk301.qCooling + (k.loaded ? C.COMPRESSOR_AFTERCOOLER_KW : 0);
  const cw = stepCoolingWater(C.CW, s.cw.supplyC, { dutyKw: p.flowFrac > 0.05 ? duty : 0, fanOn: f.state === 'RUNNING', flowFrac: p.flowFrac }, dt);
  s.cw = { ...cw, dutyKw: duty };
}

// ------------------------------------------------------------------ thermal process

export function stepThermal(c: EngineCtx, energized: boolean, dt: number) {
  const s = c.s;
  const ag = s.ag301;
  stepAux(c, 'AG-301', ag, energized, dt, 2, 4);
  if (running(ag) && s.tk301.tshh) {
    ag.requested = false;
    auxTransition(c, 'AG-301', ag, 'STOP', `interlock: TSHH-301 at ${C.TSHH301_C} °C`);
    c.event('INTERLOCK', `AG-301 stopped and H-301 locked out by TSHH-301 (TK-301 ≥ ${C.TSHH301_C} °C)`, 'AG-301');
  }

  // TT-301 transmitter
  const T = s.tk301.tempC;
  if (c.faultActive('TT-301', 'SENSOR_FAIL_LOW')) s.tt301 = { value: 0, quality: 'BAD' };
  else if (c.faultActive('TT-301', 'SENSOR_FAIL_HIGH')) s.tt301 = { value: 150, quality: 'BAD' };
  else s.tt301 = { value: s.tt301.quality === 'GOOD' ? lag(s.tt301.value, T, C.TT301_TAU, dt) : T, quality: 'GOOD' };

  // TIC-301 split-range PI. BAD PV: hold the last output.
  const tic = s.tic301;
  if (tic.mode === 'AUTO') {
    if (s.tt301.quality === 'GOOD') tic.pid = stepPid(C.TIC301, tic.pid, tic.sp, s.tt301.value, dt);
  } else tic.pid = trackPid(tic.pid, tic.pid.output);
  const sr = splitRange(tic.pid.output);
  if (!c.faultActive('TCV-301', 'ACTUATOR_FAILURE')) s.tcv301.pos = lag(s.tcv301.pos, sr.coolingPct, 3, dt);
  const heaterAllowed = energized && !c.faultActive('H-301', 'HEATER_FAILURE') && !s.tk301.tshh;
  s.h301.pct = heaterAllowed ? sr.heaterPct : 0;

  const out = stepVessel(
    C.TK301,
    T,
    {
      heaterFrac: s.h301.pct / 100,
      processOn: ag.state === 'RUNNING',
      extraProcessKw: c.faultActive('TK-301', 'OVERTEMPERATURE') && ag.state === 'RUNNING' ? C.OVERTEMP_EXTRA_KW : 0,
      coolingValveFrac: s.tcv301.pos / 100,
      coolingWaterFlowFrac: s.p401.flowFrac,
      coolingWaterC: s.cw.supplyC,
    },
    dt,
  );
  const tshh = out.tempC >= C.TSHH301_C ? true : out.tempC < C.TSHH301_RESET_C ? false : s.tk301.tshh;
  if (tshh && !s.tk301.tshh) c.event('INTERLOCK', `TSHH-301 operated: TK-301 at ${out.tempC.toFixed(1)} °C`, 'TK-301');
  s.tk301 = { ...out, tshh };
}

// ------------------------------------------------------------------ electrical loads

export function subsystemLoads(s: PlantState): LoadPQ[] {
  const out: LoadPQ[] = [];
  if (s.ag301.state === 'RUNNING' || s.ag301.state === 'STARTING') out.push(pqFromPf(C.AG301_KW * (s.ag301.state === 'STARTING' ? 2 : 1), 0.84));
  if (s.p401.state === 'RUNNING' || s.p401.state === 'STARTING') out.push(pqFromPf(C.P401_KW, 0.84));
  if (s.ct401.state === 'RUNNING' || s.ct401.state === 'STARTING') out.push(pqFromPf(C.CT401_KW, 0.84));
  if (s.c401.state === 'RUNNING' || s.c401.state === 'STARTING') out.push(pqFromPf(s.c401.loaded ? C.AIR.loadedKw : C.AIR.unloadedKw, s.c401.loaded ? 0.86 : 0.6));
  if (s.h301.pct > 0.5) out.push(pqFromPf((C.TK301.heaterKw * s.h301.pct) / 100, 0.98));
  return out;
}

// ------------------------------------------------------------------ commands

export const SUBSYSTEM_TARGETS = ['AG-301', 'TIC-301', 'TCV-301', 'H-301', 'G-01', 'ATS-01', 'C-401', 'P-401', 'CT-401'];

export function subsystemCommand(c: EngineCtx, cmd: Command): Result {
  const s = c.s;
  const en = s.bus.energized;
  const who = cmd.user.name;
  const num = (min: number, max: number) => {
    const v = Number(cmd.value);
    return Number.isFinite(v) && v >= min && v <= max ? v : null;
  };
  const aux = (id: string, d: AuxDrive, fault: FaultType | null, permissive?: () => string | null): Result => {
    if (cmd.type === 'START') return startAux(c, id, d, en, who, permissive?.() ?? null);
    if (cmd.type === 'STOP') return stopAux(c, id, d, who);
    if (cmd.type === 'RESET') return resetAux(c, id, d, fault ? c.faultActive(id, fault) : false);
    return no(`${cmd.type} is not supported on ${id}`);
  };

  switch (cmd.target) {
    case 'AG-301':
      return aux('AG-301', s.ag301, null, () => {
        if (s.tk301.tshh || s.tk301.tempC >= C.TSHH301_RESET_C) return `permissive: TK-301 must be below ${C.TSHH301_RESET_C} °C`;
        if (s.p401.flowFrac < 0.5) return 'permissive: no cooling water flow (P-401)';
        return null;
      });
    case 'P-401':
      return aux('P-401', s.p401, 'COOLING_FAILURE');
    case 'CT-401':
      return aux('CT-401', s.ct401, 'FAN_FAILURE');
    case 'C-401':
      return aux('C-401', s.c401, 'COMPRESSOR_FAILURE');
    case 'TIC-301':
    case 'TCV-301':
    case 'H-301': {
      const tic = s.tic301;
      if (cmd.type === 'SET_MODE') {
        const m = String(cmd.value);
        if (m !== 'AUTO' && m !== 'MANUAL') return no('mode must be AUTO or MANUAL');
        if (m === 'AUTO' && s.tt301.quality !== 'GOOD') return no('interlock: TT-301 quality is not GOOD');
        if (m === 'AUTO') tic.pid = trackPid(tic.pid, tic.pid.output);
        tic.mode = m;
        return ok;
      }
      if (cmd.type === 'SET_SETPOINT') {
        const v = num(30, 75);
        if (v === null) return no('temperature setpoint must be 30 to 75 °C');
        tic.sp = v;
        return ok;
      }
      if (cmd.type === 'SET_OUTPUT') {
        if (tic.mode === 'AUTO') return no('TIC-301 is in AUTO: switch it to MANUAL first');
        const v = num(0, 100);
        if (v === null) return no('output must be 0 to 100 %');
        tic.pid = trackPid(tic.pid, v);
        return ok;
      }
      break;
    }
    case 'G-01': {
      const g = s.gen;
      if (cmd.type === 'START') {
        if (g.state !== 'STANDBY') return no(`G-01 is ${g.state.toLowerCase()}`);
        g.state = 'CRANKING';
        g.timer = 0;
        g.attempts = 1;
        g.testRun = true;
        return ok;
      }
      if (cmd.type === 'STOP') {
        if (s.ats.source === 'GENERATOR') return no('G-01 is supplying BUS-01: restore the utility first');
        if (g.state === 'STANDBY' || g.state === 'FAILED' || g.state === 'COOLDOWN') return no('G-01 is not running');
        g.testRun = false;
        g.state = g.state === 'RUNNING' ? 'COOLDOWN' : 'STANDBY';
        g.timer = 0;
        return ok;
      }
      if (cmd.type === 'RESET') {
        if (g.state !== 'FAILED') return no('G-01 has not failed');
        if (c.faultActive('G-01', 'GENERATOR_FAIL_TO_START')) return no('the start failure is still present');
        if (g.fuelL < 0.05 * C.G01.fuelTankL) return no('fuel below 5 %: refuel first');
        g.state = 'STANDBY';
        g.timer = 0;
        g.attempts = 0;
        g.failReason = undefined;
        return ok;
      }
      if (cmd.type === 'SET_OUTPUT') {
        // Refuel to a percentage of the tank (operator logs a fuel delivery).
        const v = num(0, 100);
        if (v === null) return no('fuel level must be 0 to 100 %');
        g.fuelL = (v / 100) * C.G01.fuelTankL;
        return ok;
      }
      break;
    }
    case 'ATS-01':
      if (cmd.type === 'SET_MODE') {
        const m = String(cmd.value);
        if (m !== 'AUTO' && m !== 'MANUAL') return no('mode must be AUTO or MANUAL');
        if (m === 'MANUAL' && s.ats.source === 'GENERATOR') return no('ATS-01 is on the generator: wait for the return to utility');
        s.ats.mode = m;
        return ok;
      }
      break;
  }
  return no(`${cmd.type} is not supported on ${cmd.target}`);
}

// ------------------------------------------------------------------ published equipment status

export function subsystemEquipment(c: EngineCtx): EquipmentStatus[] {
  const s = c.s;
  const en = s.bus.energized;
  const st = (id: string, state: string, energized: boolean, anim?: EquipmentStatus['anim'], mode?: EquipmentStatus['mode']): EquipmentStatus => ({
    id,
    state,
    energized,
    activeFaults: s.faults[id] ?? [],
    anim,
    mode,
  });
  const T = s.tk301.tempC;
  const g = s.gen;
  const genRunning = g.state === 'RUNNING' || g.state === 'COOLDOWN' || g.state === 'RAMPING';
  return [
    st('TK-301', s.tk301.tshh ? 'HIGH-HIGH' : T > 70 ? 'HIGH' : T < 50 && s.ag301.state === 'RUNNING' ? 'LOW' : 'NORMAL', true, { level: Math.min(1, Math.max(0, (T - 20) / 80)) }),
    st('H-301', c.faultActive('H-301', 'HEATER_FAILURE') ? 'FAULTED' : s.tk301.tshh ? 'LOCKED OUT' : !en ? 'NO SUPPLY' : s.h301.pct > 0.5 ? 'HEATING' : 'READY', en && s.h301.pct > 0.5, { level: s.h301.pct / 100 }),
    st('TCV-301', s.tcv301.pos > 1 ? 'OPEN' : 'CLOSED', true, { position: s.tcv301.pos / 100, flow: (s.p401.flowFrac * s.tcv301.pos) / 100 }, s.tic301.mode),
    st('TIC-301', s.tic301.mode === 'AUTO' ? (s.tt301.quality === 'GOOD' ? 'AUTO' : 'HOLD') : 'MANUAL', true, undefined, s.tic301.mode),
    st('AG-301', s.ag301.state, en && running(s.ag301), { speed: s.ag301.state === 'RUNNING' ? 1 : s.ag301.state === 'STARTING' ? 0.5 : 0 }),
    st('G-01', g.state, genRunning, { speed: genRunning ? 1 : g.state === 'CRANKING' ? 0.3 : 0 }),
    st('ATS-01', !en ? 'NO SUPPLY' : s.ats.source, en, undefined, s.ats.mode),
    st('C-401', s.c401.state, en && running(s.c401), { speed: s.c401.state === 'RUNNING' ? (s.c401.loaded ? 1 : 0.5) : 0 }),
    st('R-401', s.air.pressBarG < 5.5 ? 'LOW' : 'NORMAL', true, { level: Math.min(1, s.air.pressBarG / 10) }),
    st('P-401', s.p401.state, en && running(s.p401), { speed: s.p401.state === 'RUNNING' ? 1 : 0, flow: s.p401.flowFrac }),
    st('CT-401', s.ct401.state, en && running(s.ct401), { speed: s.ct401.state === 'RUNNING' ? 1 : 0 }),
  ];
}
