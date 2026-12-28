import { describe, expect, it } from 'vitest';
import type { Command, CommandType } from '@/types/contracts';
import { NAV } from '@/app/router/routes';
import { DT, PlantEngine } from '@sim/engine/engine';
import { EQUIPMENT } from '@sim/plant/config';
import { TAG_DEFS } from '@sim/plant/tags';
import { SCENARIO_BY_ID } from '@sim/scenarios/scenarios';
import { lessonById, LESSONS } from '../lessons';
import { parseProgress } from '../learnStore';

const user = { name: 'learner', role: 'Simulation Engineer' as const };

/** Plays a lesson on the real engine, the way a learner would. */
function learner(lessonId: string) {
  const e = new PlantEngine();
  const lesson = lessonById(lessonId)!;
  const check = (step: number) =>
    lesson.steps[step].task!.check({ snap: e.snapshot(), path: '/', selected: null, role: user.role });
  return {
    e,
    check,
    send(target: string, type: CommandType, value?: Command['value']) {
      const r = e.command({ id: 'c', target, type, value, user });
      expect(r, `${type} ${target}: ${r.reason}`).toMatchObject({ accepted: true });
    },
    refused: (target: string, type: CommandType) => !e.command({ id: 'c', target, type, user }).accepted,
    /** Runs the step's own button. */
    act(step: number) {
      const a = lesson.steps[step].action!;
      const c =
        a.kind === 'scenario'
          ? ({ kind: 'START_SCENARIO', scenarioId: a.id } as const)
          : ({ kind: a.kind === 'reset' ? 'RESET' : 'STOP_SCENARIO' } as const);
      expect(e.control(c, user).accepted).toBe(true);
    },
    /** Simulated seconds until the step's task is done. */
    until(step: number, max: number) {
      const from = e.s.t;
      while (!check(step)) {
        if (e.s.t - from > max) throw new Error(`"${lesson.steps[step].task!.text}" not done after ${max} s`);
        for (let i = 0; i < 5; i++) e.step(DT);
      }
      return e.s.t - from;
    },
    wait(seconds: number) {
      for (let i = 0; i < Math.round(seconds / DT); i++) e.step(DT);
    },
  };
}

describe('course content', () => {
  it('only refers to pages, equipment, tags and scenarios that exist', () => {
    const pages = new Set(NAV.map((n) => n.path));
    const equipment = new Set(EQUIPMENT.map((e) => e.id));
    const tags = new Set(TAG_DEFS.map((t) => t.tag));
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const l of LESSONS) {
      expect(l.quiz.options[l.quiz.answer], l.id).toBeDefined();
      expect(new Set(l.steps.map((s) => s.title)).size).toBe(l.steps.length);
      for (const s of l.steps) {
        if (s.page) expect(pages, `${l.id}: ${s.title}`).toContain(s.page);
        for (const id of s.equipment ?? []) expect(equipment).toContain(id);
        for (const t of s.tags ?? []) expect(tags).toContain(t);
        if (s.action?.kind === 'scenario') expect(SCENARIO_BY_ID[s.action.id]).toBeDefined();
      }
    }
  });

  it('drops saved progress that no longer fits the course', () => {
    const p = parseProgress(
      JSON.stringify({
        active: 'gone',
        step: { tour: 99, gone: 1 },
        tasks: { 'tour:3': true, 'gone:0': true },
        done: ['twin', 'gone'],
      }),
    );
    expect(p).toEqual({ active: null, step: { tour: 4 }, tasks: { 'tour:3': true }, done: ['twin'] });
    expect(parseProgress('not json').done).toEqual([]);
  });
});

describe('lesson tasks can be done on the live plant', () => {
  it('drive the production line', () => {
    const l = learner('line');
    expect(l.check(1)).toBe(false);
    l.send('VFD-101', 'SET_SPEED', 30);
    l.until(1, 10);
    l.wait(70);
    const v = l.e.snapshot().values;
    expect(Number(v.CV101_SPEED.value)).toBeCloseTo(0.3, 1);
    expect(Number(v.CV101_RATE.value)).toBeLessThan(1600);
    expect(l.check(3)).toBe(false);
    l.send('VFD-101', 'SET_SPEED', 50);
    l.until(3, 10);
  });

  it('move and control water', () => {
    const l = learner('water');
    expect(l.check(1)).toBe(false);
    l.send('LIC-202', 'SET_LEVEL_SETPOINT', 70);
    l.until(1, 2);
    l.wait(30);
    expect(l.e.s.xv201.pos).toBeGreaterThan(90);
    const before = { flow: l.e.s.pump.flow, bar: l.e.s.pump.dischargeBar };
    expect(l.check(2)).toBe(false);
    l.send('LIC-202', 'SET_MODE', 'MANUAL');
    l.send('XV-201', 'SET_VALVE_POSITION', 20);
    l.until(2, 2);
    l.wait(20);
    expect(l.e.s.pump.flow).toBeLessThan(before.flow);
    expect(l.e.s.pump.dischargeBar).toBeGreaterThan(before.bar);
    expect(l.check(3)).toBe(false);
    l.send('LIC-202', 'SET_MODE', 'AUTO');
    l.send('LIC-202', 'SET_LEVEL_SETPOINT', 60);
    l.until(3, 2);
  });

  it('hold a temperature', () => {
    const l = learner('heat');
    expect(l.check(2)).toBe(false);
    l.send('TIC-301', 'SET_SETPOINT', 50);
    l.until(2, 60);
    expect(l.check(3)).toBe(false);
    l.send('TIC-301', 'SET_SETPOINT', 60);
    l.until(3, 2);
  });

  it('test the generator', () => {
    const l = learner('utilities');
    expect(l.check(2)).toBe(false);
    l.send('G-01', 'START');
    expect(l.until(2, 20)).toBeLessThan(13);
    expect(l.e.snapshot().equipment['ATS-01'].state).toBe('UTILITY');
    expect(l.check(3)).toBe(false);
    l.send('G-01', 'STOP');
    l.until(3, 2);
  });

  it('emergency stop, reset and restart', () => {
    const l = learner('control');
    expect(l.check(2)).toBe(false);
    l.send('CV-101', 'ESTOP');
    l.until(2, 2);
    expect(l.refused('CV-101', 'START')).toBe(true);
    l.wait(30);
    l.send('CV-101', 'RESET');
    l.wait(2);
    expect(l.check(3)).toBe(false);
    l.send('CV-101', 'START');
    l.until(3, 30);
  });

  it('recover from a motor trip', () => {
    const l = learner('overload');
    expect(l.check(0)).toBe(true);
    expect(l.check(1)).toBe(false);
    l.act(1);
    l.until(1, 10);
    const trip = l.until(2, 120);
    expect(trip).toBeGreaterThan(40);
    expect(trip).toBeLessThan(80);
    l.wait(1);
    expect(l.check(3)).toBe(false);
    l.send('ALARMS', 'ACK_ALL');
    l.until(3, 2);
    expect(l.check(4)).toBe(false);
    l.act(4);
    l.until(4, 2);
    expect(l.refused('M-101', 'RESET')).toBe(true);
    l.wait(90);
    expect(l.check(5)).toBe(false);
    l.send('M-101', 'RESET');
    l.send('M-101', 'START');
    l.until(5, 30);
  });

  it('ride through a power cut', () => {
    const l = learner('power-cut');
    expect(l.check(1)).toBe(false);
    l.send('GRID-01', 'INJECT_FAULT', 'GRID_FAILURE');
    l.until(1, 2);
    expect(l.check(2)).toBe(false);
    const transfer = l.until(2, 30);
    expect(transfer).toBeGreaterThan(11);
    expect(transfer).toBeLessThan(15);
    // The pump coasts for a while after the cut; the lesson tells the learner to wait.
    for (let i = 0; l.e.s.m201.state !== 'STOPPED' && i < 60; i++) l.wait(1);
    expect(l.e.s.t).toBeLessThan(60);
    expect(l.check(3)).toBe(false);
    l.send('P-201', 'START');
    l.send('M-101', 'START');
    l.send('AG-301', 'START');
    l.until(3, 30);
    expect(l.check(4)).toBe(false);
    l.send('GRID-01', 'CLEAR_FAULT', 'GRID_FAILURE');
    l.until(4, 15);
    l.wait(5);
    expect(l.check(0), 'the process keeps running after the transfer back').toBe(true);
  });

  it('spot a lying sensor', () => {
    const l = learner('sensor');
    expect(l.check(1)).toBe(false);
    l.act(1);
    l.until(1, 10);
    l.wait(5);
    expect(l.e.snapshot().equipment['LIC-202'].state).toBe('HOLD');
    expect(l.check(4)).toBe(false);
    l.act(4);
    l.until(4, 5);
  });

  it('trace a chain of failures', () => {
    const l = learner('cooling');
    expect(l.check(1)).toBe(false);
    l.act(1);
    l.until(1, 10);
    expect(l.until(2, 200)).toBeGreaterThan(90);
    expect(l.check(3)).toBe(false);
    expect(l.until(3, 700)).toBeGreaterThan(400);
    expect(l.check(5)).toBe(false);
    l.act(5);
    l.until(5, 5);
  });
});
