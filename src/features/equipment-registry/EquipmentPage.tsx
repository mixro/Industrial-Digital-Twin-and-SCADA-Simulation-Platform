import { Fragment, useMemo, useRef, useState } from 'react';
import type { DepartmentId, EquipmentType, RatedValue } from '@/types/contracts';
import { usePermissions, usePlant } from '@/store/plantStore';
import { EQUIPMENT_TYPES, useRegistry, validateEquipment, type NewEquipment, type RegistryEntry } from '@/store/registryStore';
import { Button, Card, ConfirmDialog, Field, Modal, PageHeader, Pill, inputClass } from '@/components/common/ui';
import { StatusBadge } from '@/components/status/StatusBadge';
import { DEPT_LABEL } from '@/app/router/routes';
import { ALARM_DEFS, alarmLimitRange } from '@sim/alarms/definitions';

const ALL_DEPTS: DepartmentId[] = ['electrical', 'motors', 'fluid', 'production', 'thermal', 'utilities', 'instrumentation'];

type RatingRow = { key: string; value: string; unit: string };
const toRows = (r: Record<string, RatedValue>): RatingRow[] => Object.entries(r).map(([key, v]) => ({ key, value: String(v.value), unit: v.unit }));
const fromRows = (rows: RatingRow[]): Record<string, RatedValue> => Object.fromEntries(rows.filter((r) => r.key.trim()).map((r) => [r.key.trim(), { value: Number(r.value), unit: r.unit.trim() }]));

// ------------------------------------------------------------------ operating limits (alarm thresholds)

function LimitRow({ alarmKey }: { alarmKey: string }) {
  const def = ALARM_DEFS.find((d) => d.key === alarmKey)!;
  const range = alarmLimitRange(alarmKey)!;
  const current = usePlant((s) => s.snapshot?.alarmLimits[alarmKey]);
  const send = usePlant((s) => s.send);
  const setSaved = useRegistry((s) => s.setAlarmLimit);
  const perm = usePermissions();
  const [text, setText] = useState(String(current ?? def.threshold));
  const v = Number(text);
  const invalid = !Number.isFinite(v) || v < range.min || v > range.max;
  const apply = async (value: number | null) => {
    const r = await send(alarmKey, 'SET_ALARM_LIMIT', value ?? undefined);
    if (r.accepted) {
      setSaved(alarmKey, value);
      if (value === null) setText(String(def.threshold));
    }
  };
  return (
    <tr className="border-t border-[#1a2430]">
      <td className="py-1.5 pr-2">
        <div>{def.name}</div>
        <div className="text-[11px] text-faint">
          {def.kind === 'high' ? 'High' : 'Low'} limit · {def.priority} · default {def.threshold} {def.unit}
        </div>
      </td>
      <td className="pr-2">
        <input
          aria-label={`${def.name} limit`}
          className={`${inputClass} w-24 font-mono`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!perm.admin}
          aria-invalid={invalid}
        />{' '}
        <span className="text-muted">{def.unit}</span>
        {invalid && <div className="text-[11px] text-fault">Range {+range.min.toFixed(3)} to {+range.max.toFixed(3)}</div>}
      </td>
      <td className="whitespace-nowrap">
        <Button size="sm" disabled={!perm.admin || invalid || v === (current ?? def.threshold)} onClick={() => void apply(v)}>
          Apply
        </Button>{' '}
        {current !== undefined && (
          <Button size="sm" tone="ghost" disabled={!perm.admin} onClick={() => void apply(null)}>
            Restore default
          </Button>
        )}
      </td>
    </tr>
  );
}

// ------------------------------------------------------------------ edit / add dialog

function EquipmentDialog({ entry, onClose }: { entry: RegistryEntry | 'new'; onClose: () => void }) {
  const isNew = entry === 'new';
  const entries = useRegistry((s) => s.entries);
  const saveEdit = useRegistry((s) => s.saveEdit);
  const resetEdit = useRegistry((s) => s.resetEdit);
  const add = useRegistry((s) => s.add);
  const toast = usePlant((s) => s.toast);
  const base = isNew ? null : entry;
  const [id, setId] = useState(base?.id ?? '');
  const [name, setName] = useState(base?.name ?? '');
  const [type, setType] = useState<EquipmentType>(base?.type ?? 'pump');
  const [dept, setDept] = useState<DepartmentId>(base?.department ?? 'utilities');
  const [location, setLocation] = useState(base?.location ?? '');
  const [description, setDescription] = useState(base?.description ?? '');
  const [notes, setNotes] = useState(base?.notes ?? '');
  const [deps, setDeps] = useState<string[]>(base?.dependsOn ?? []);
  const [ratings, setRatings] = useState<RatingRow[]>(base ? toRows(base.ratings) : [{ key: 'power', value: '', unit: 'kW' }]);
  const [touched, setTouched] = useState(false);

  const candidate = { id: id.trim(), name, location, description, dependsOn: deps, ratings: fromRows(ratings) };
  const errors = validateEquipment(candidate, entries, isNew);
  const ratingRowError = ratings.some((r) => r.key.trim() && (r.value.trim() === '' || !Number.isFinite(Number(r.value)))) ? 'Every rating needs a numeric value.' : undefined;
  const valid = Object.keys(errors).length === 0 && !ratingRowError;
  const limits = isNew ? [] : ALARM_DEFS.filter((d) => d.equipmentId === base!.id && d.kind !== 'state');

  const submit = () => {
    setTouched(true);
    if (!valid) return;
    if (isNew) {
      const e: NewEquipment = { ...candidate, type, department: dept, notes };
      add(e);
      toast('ok', `${e.id} added to the registry`);
    } else {
      saveEdit(base!.id, { name, location, description, notes, dependsOn: deps, ratings: candidate.ratings });
      toast('ok', `${base!.id} saved`);
    }
    onClose();
  };
  const err = (k: string) => (touched || k === 'id' ? errors[k] : undefined);

  return (
    <Modal
      open
      wide
      title={isNew ? 'Add equipment' : `Edit ${base!.id}`}
      onClose={onClose}
      footer={
        <>
          {!isNew && base!.modelled && base!.edited && (
            <Button
              tone="ghost"
              className="mr-auto"
              onClick={() => {
                resetEdit(base!.id);
                toast('info', `${base!.id} restored to the plant model values`);
                onClose();
              }}
            >
              Restore model values
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button tone="go" onClick={submit} disabled={touched && !valid}>
            {isNew ? 'Add equipment' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Equipment ID" error={id ? err('id') : touched ? 'Equipment ID is required.' : undefined} hint={isNew ? 'Unique tag, for example P-402' : 'IDs cannot change: commands, tags and history refer to them.'}>
          <input className={`${inputClass} font-mono`} value={id} onChange={(e) => setId(e.target.value.toUpperCase())} disabled={!isNew} autoFocus={isNew} />
        </Field>
        <Field label="Name" error={err('name')}>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Type" hint={isNew ? undefined : 'Fixed for simulated equipment'}>
          <select className={inputClass} value={type} onChange={(e) => setType(e.target.value as EquipmentType)} disabled={!isNew}>
            {EQUIPMENT_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Department">
          <select className={inputClass} value={dept} onChange={(e) => setDept(e.target.value as DepartmentId)} disabled={!isNew}>
            {ALL_DEPTS.map((d) => (
              <option key={d} value={d}>
                {DEPT_LABEL[d]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Location" error={err('location')}>
          <input className={inputClass} value={location} onChange={(e) => setLocation(e.target.value)} />
        </Field>
        <Field label="Description">
          <input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </div>

      <fieldset className="mt-4">
        <legend className="mb-1 text-xs font-semibold">Rated values</legend>
        <div className="flex flex-col gap-1.5">
          {ratings.map((r, i) => (
            <div key={i} className="flex gap-2">
              <input aria-label="Rating name" placeholder="name" className={`${inputClass} w-40`} value={r.key} onChange={(e) => setRatings(ratings.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} />
              <input aria-label="Rating value" placeholder="value" className={`${inputClass} w-28 font-mono`} value={r.value} onChange={(e) => setRatings(ratings.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
              <input aria-label="Rating unit" placeholder="unit" className={`${inputClass} w-24`} value={r.unit} onChange={(e) => setRatings(ratings.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))} />
              <Button size="sm" tone="ghost" aria-label={`Remove rating ${r.key}`} onClick={() => setRatings(ratings.filter((_, j) => j !== i))}>
                Remove
              </Button>
            </div>
          ))}
        </div>
        <Button size="sm" className="mt-2" onClick={() => setRatings([...ratings, { key: '', value: '', unit: '' }])}>
          Add rating
        </Button>
        {(touched && errors.ratings) || ratingRowError ? <div className="mt-1 text-[11px] text-fault">{errors.ratings ?? ratingRowError}</div> : null}
        {!isNew && base!.modelled && <p className="mt-1 text-[11px] text-faint">Registry ratings document the equipment. The simulation keeps using its engineered parameters (docs/models.md).</p>}
      </fieldset>

      <fieldset className="mt-4">
        <legend className="mb-1 text-xs font-semibold">Connections: depends on</legend>
        <div className="grid max-h-40 grid-cols-3 gap-1 overflow-y-auto rounded-md border border-line p-2 text-xs sm:grid-cols-5">
          {entries
            .filter((e) => e.id !== id)
            .map((e) => (
              <label key={e.id} className="flex items-center gap-1.5 font-mono">
                <input type="checkbox" checked={deps.includes(e.id)} onChange={(ev) => setDeps(ev.target.checked ? [...deps, e.id] : deps.filter((d) => d !== e.id))} />
                {e.id}
              </label>
            ))}
        </div>
        {errors.dependsOn && <div className="mt-1 text-[11px] text-fault">{errors.dependsOn}</div>}
      </fieldset>

      <Field label="Maintenance notes">
        <textarea className={`${inputClass} mt-4 min-h-16`} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>

      {limits.length > 0 && (
        <fieldset className="mt-4">
          <legend className="mb-1 text-xs font-semibold">Operating limits (alarm thresholds, applied to the running plant)</legend>
          <table className="w-full text-xs">
            <tbody>
              {limits.map((d) => (
                <LimitRow key={d.key} alarmKey={d.key} />
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[11px] text-faint">Limits apply at once, are logged as events, and may move up to ±50 % from the engineered value.</p>
        </fieldset>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ page

export default function EquipmentPage() {
  const eq = usePlant((s) => s.snapshot?.equipment);
  const select = usePlant((s) => s.select);
  const selected = usePlant((s) => s.selected);
  const toast = usePlant((s) => s.toast);
  const source = usePlant((s) => s.source);
  const perm = usePermissions();
  const { entries, remove, exportJson, importJson, resetAll } = useRegistry();
  const [q, setQ] = useState('');
  const [dept, setDept] = useState<DepartmentId | 'all'>('all');
  const [grouped, setGrouped] = useState(true);
  const [editing, setEditing] = useState<RegistryEntry | 'new' | null>(null);
  const [confirm, setConfirm] = useState<null | { title: string; body: string; run: () => void }>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(
    () => entries.filter((e) => (dept === 'all' || e.department === dept) && (!q || `${e.id} ${e.name} ${e.type} ${e.location}`.toLowerCase().includes(q.toLowerCase()))),
    [entries, q, dept],
  );
  const groups = grouped ? ALL_DEPTS.map((d) => [d, rows.filter((r) => r.department === d)] as const).filter(([, r]) => r.length) : ([['all', rows]] as const);
  const pushLimits = () => source?.configure({ alarmLimits: useRegistry.getState().alarmLimits });

  const download = () => {
    const blob = new Blob([exportJson()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'equipment-registry.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Equipment Registry" subtitle={`${entries.length} items. Select an ID to see live values, ratings and connections in the inspector.`}>
        {perm.admin && (
          <>
            <Button tone="go" onClick={() => setEditing('new')}>
              Add equipment
            </Button>
            <Button onClick={download}>Export</Button>
            <Button onClick={() => fileRef.current?.click()}>Import</Button>
            <Button
              tone="warn"
              onClick={() =>
                setConfirm({
                  title: 'Reset the registry?',
                  body: 'All edits, added equipment and changed alarm limits in this browser are removed. The plant model itself is unchanged.',
                  run: () => {
                    resetAll();
                    pushLimits();
                    toast('info', 'Registry reset to the plant model');
                  },
                })
              }
            >
              Reset
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const err = importJson(await f.text());
                if (err) toast('error', `Import failed: ${err}`);
                else {
                  pushLimits();
                  toast('ok', 'Registry imported');
                }
              }}
            />
          </>
        )}
      </PageHeader>
      {!perm.admin && <div className="text-xs text-muted">Switch to the Administrator role to edit ratings, operating limits and connections, or to add equipment.</div>}
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ID, name, type, location" aria-label="Search equipment" className="w-72 rounded-md border border-line-2 bg-panel-2 px-2.5 py-1.5 text-xs" />
        <Pill active={dept === 'all'} onClick={() => setDept('all')}>
          All
        </Pill>
        {ALL_DEPTS.map((d) => (
          <Pill key={d} active={dept === d} onClick={() => setDept(d)}>
            {DEPT_LABEL[d]}
          </Pill>
        ))}
        <Pill active={grouped} onClick={() => setGrouped(!grouped)}>
          Group by department
        </Pill>
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="px-2 py-1.5 font-medium">ID</th>
                <th className="font-medium">Name</th>
                <th className="font-medium">Type</th>
                <th className="font-medium">Department</th>
                <th className="font-medium">Location</th>
                <th className="font-medium">Depends on</th>
                <th className="font-medium">Model</th>
                <th className="font-medium">Status</th>
                {perm.admin && <th className="font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {groups.map(([g, list]) => (
                <Fragment key={g}>
                  {grouped && (
                    <tr>
                      <th colSpan={perm.admin ? 9 : 8} className="px-2 pb-1 pt-3 text-left text-[11px] font-semibold uppercase tracking-widest text-faint">
                        {DEPT_LABEL[g as DepartmentId]} · {list.length}
                      </th>
                    </tr>
                  )}
                  {list.map((e) => (
                    <tr key={e.id} className={`border-t border-[#1a2430] ${selected === e.id ? 'bg-[#0f2a30]' : ''}`}>
                      <td className="px-2 py-1.5">
                        <button type="button" className="font-mono text-link hover:underline" onClick={() => select(e.id)}>
                          {e.id}
                        </button>
                      </td>
                      <td>
                        {e.name}
                        {e.edited && e.modelled && <span className="ml-1.5 rounded border border-line-2 px-1 text-[10px] text-muted">edited</span>}
                      </td>
                      <td className="text-muted">{e.type}</td>
                      <td className="text-muted">{DEPT_LABEL[e.department]}</td>
                      <td className="text-muted">{e.location}</td>
                      <td className="font-mono text-muted">{e.dependsOn.join(', ')}</td>
                      <td className="text-muted">{e.modelSource}</td>
                      <td>{e.modelled ? <StatusBadge state={eq?.[e.id]?.state} size="sm" breaker={e.type === 'breaker'} /> : <span className="text-[11px] text-faint">not simulated</span>}</td>
                      {perm.admin && (
                        <td className="whitespace-nowrap">
                          <Button size="sm" onClick={() => setEditing(e)}>
                            Edit
                          </Button>{' '}
                          {!e.modelled && (
                            <Button
                              size="sm"
                              tone="danger"
                              onClick={() =>
                                setConfirm({
                                  title: `Remove ${e.id}?`,
                                  body: 'It is removed from the registry and from the connections of other equipment.',
                                  run: () => {
                                    remove(e.id);
                                    toast('info', `${e.id} removed`);
                                  },
                                })
                              }
                            >
                              Remove
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-faint">
          The simulated plant comes from sim/plant/config.ts. Registry changes are saved in this browser and can be exported as JSON. Added equipment is documented here but not simulated.
        </p>
      </Card>
      {editing && <EquipmentDialog key={editing === 'new' ? 'new' : editing.id} entry={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title ?? ''}
        body={confirm?.body ?? ''}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          confirm?.run();
          setConfirm(null);
        }}
      />
    </div>
  );
}
