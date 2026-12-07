import { beforeEach, describe, expect, it } from 'vitest';
import { findCycle, mergeRegistry, useRegistry, validateEquipment } from '../registryStore';

const fresh = () => mergeRegistry({ edits: {}, added: [] });

describe('equipment registry validation', () => {
  it('rejects duplicate and malformed IDs', () => {
    const all = fresh();
    expect(validateEquipment({ id: 'P-201', name: 'x', location: 'y' }, all, true).id).toMatch(/already exists/);
    expect(validateEquipment({ id: 'p-201', name: 'x', location: 'y' }, all, true).id).toBeDefined();
    expect(validateEquipment({ id: 'PUMP', name: 'x', location: 'y' }, all, true).id).toMatch(/tag/);
    expect(validateEquipment({ id: 'P-402', name: 'x', location: 'y' }, all, true)).toEqual({});
  });

  it('rejects unknown connections and dependency loops', () => {
    const all = fresh();
    expect(validateEquipment({ id: 'P-402', dependsOn: ['NOPE-01'] }, all, true).dependsOn).toMatch(/Unknown/);
    // MCC-01 depends on BUS-01 (via CB-01, TX-01, GRID-01). Making GRID-01 depend on MCC-01 closes a loop.
    expect(findCycle('GRID-01', ['MCC-01'], all)).toMatch(/GRID-01 → MCC-01 → BUS-01/);
    expect(validateEquipment({ id: 'GRID-01', dependsOn: ['MCC-01'] }, all, false).dependsOn).toMatch(/loop/);
  });

  it('rejects ratings without a numeric value', () => {
    const all = fresh();
    expect(validateEquipment({ id: 'P-402', ratings: { power: { value: Number.NaN, unit: 'kW' } } }, all, true).ratings).toBeDefined();
  });
});

describe('registry store', () => {
  beforeEach(() => {
    localStorage.clear();
    useRegistry.getState().resetAll();
  });

  it('edits model equipment, adds and removes registry-only equipment, and persists', () => {
    const r = useRegistry.getState();
    r.saveEdit('P-201', { name: 'Transfer pump A', location: 'Pump house', description: 'd', ratings: { flow: { value: 26, unit: 'm³/h' } }, dependsOn: ['M-201', 'T-201'], notes: 'Seal replaced' });
    r.add({ id: 'P-402', name: 'Standby CW pump', type: 'pump', department: 'utilities', location: 'Cooling plant', description: '', dependsOn: ['MCC-01'], ratings: {}, notes: '' });
    let e = useRegistry.getState().entries;
    expect(e.find((x) => x.id === 'P-201')).toMatchObject({ name: 'Transfer pump A', edited: true, modelled: true, notes: 'Seal replaced' });
    expect(e.find((x) => x.id === 'P-402')).toMatchObject({ modelled: false });
    expect(JSON.parse(localStorage.getItem('scada.registry.v1')!).added).toHaveLength(1);

    useRegistry.getState().remove('P-201'); // model equipment cannot be removed
    useRegistry.getState().remove('P-402');
    e = useRegistry.getState().entries;
    expect(e.some((x) => x.id === 'P-201')).toBe(true);
    expect(e.some((x) => x.id === 'P-402')).toBe(false);
  });

  it('round-trips export and import, and refuses duplicates on import', () => {
    const r = useRegistry.getState();
    r.add({ id: 'F-501', name: 'Fan', type: 'fan', department: 'utilities', location: 'Roof', description: '', dependsOn: [], ratings: {}, notes: '' });
    r.setAlarmLimit('TK-301.TEMP_HIGH', 72);
    const json = useRegistry.getState().exportJson();
    useRegistry.getState().resetAll();
    expect(useRegistry.getState().importJson(json)).toBeNull();
    expect(useRegistry.getState().alarmLimits['TK-301.TEMP_HIGH']).toBe(72);
    const dup = JSON.parse(json);
    dup.added.push({ ...dup.added[0] });
    expect(useRegistry.getState().importJson(JSON.stringify(dup))).toMatch(/Duplicate/);
    expect(useRegistry.getState().importJson('nope')).toMatch(/JSON/);
  });
});
