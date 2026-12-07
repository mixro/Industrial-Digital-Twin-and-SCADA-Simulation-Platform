import { useMemo, useState } from 'react';
import type { DepartmentId } from '@/types/contracts';
import { usePlant } from '@/store/plantStore';
import { Card, PageHeader, Pill } from '@/components/common/ui';
import { StatusBadge } from '@/components/status/StatusBadge';
import { EQUIPMENT } from '@sim/plant/config';
import { DEPT_LABEL } from '@/app/router/routes';

const DEPTS = [...new Set(EQUIPMENT.map((e) => e.department))] as DepartmentId[];

export default function EquipmentPage() {
  const eq = usePlant((s) => s.snapshot?.equipment);
  const select = usePlant((s) => s.select);
  const selected = usePlant((s) => s.selected);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState<DepartmentId | 'all'>('all');
  const rows = useMemo(
    () => EQUIPMENT.filter((e) => (dept === 'all' || e.department === dept) && (!q || `${e.id} ${e.name} ${e.type} ${e.location}`.toLowerCase().includes(q.toLowerCase()))),
    [q, dept],
  );
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Equipment Registry" subtitle={`${EQUIPMENT.length} items in the plant model. Select a row to see live values, ratings and connections in the inspector.`} />
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ID, name, type, location" aria-label="Search equipment" className="w-72 rounded-md border border-line-2 bg-panel-2 px-2.5 py-1.5 text-xs" />
        <Pill active={dept === 'all'} onClick={() => setDept('all')}>
          All
        </Pill>
        {DEPTS.map((d) => (
          <Pill key={d} active={dept === d} onClick={() => setDept(d)}>
            {DEPT_LABEL[d]}
          </Pill>
        ))}
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-xs">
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
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} className={`border-t border-[#1a2430] ${selected === e.id ? 'bg-[#0f2a30]' : ''}`}>
                  <td className="px-2 py-1.5">
                    <button type="button" className="font-mono text-link hover:underline" onClick={() => select(e.id)}>
                      {e.id}
                    </button>
                  </td>
                  <td>{e.name}</td>
                  <td className="text-muted">{e.type}</td>
                  <td className="text-muted">{DEPT_LABEL[e.department]}</td>
                  <td className="text-muted">{e.location}</td>
                  <td className="font-mono text-muted">{e.dependsOn.join(', ')}</td>
                  <td className="text-muted">{e.modelSource}</td>
                  <td>
                    <StatusBadge state={eq?.[e.id]?.state} size="sm" breaker={e.type === 'breaker'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-faint">Editing ratings, limits and connections, and adding equipment with duplicate-ID validation, arrive in Phase 5. The registry is read from sim/plant/config.ts.</p>
      </Card>
    </div>
  );
}
