import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Box } from 'lucide-react';
import type { DepartmentId } from '@/types/contracts';
import { usePlant } from '@/store/plantStore';
import { Card, PageHeader, Pill } from '@/components/common/ui';
import { MimicCanvas, MimicLegend } from '@/components/process-mimic/MimicCanvas';
import { PlantMimic, PLANT_VIEW } from '@/components/process-mimic/PlantMimic';
import { StatusBadge } from '@/components/status/StatusBadge';
import { EQUIPMENT } from '@sim/plant/config';
import { DEPT_LABEL } from '@/app/router/routes';

const FILTERS: (DepartmentId | 'all')[] = ['all', 'electrical', 'motors', 'fluid', 'production', 'thermal', 'utilities', 'instrumentation'];

/** Simplified list view used on small screens instead of the full SVG mimic. */
function CompactView() {
  const eq = usePlant((s) => s.snapshot?.equipment);
  const select = usePlant((s) => s.select);
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {EQUIPMENT.map((e) => (
        <li key={e.id}>
          <button type="button" onClick={() => select(e.id)} className="flex w-full items-center justify-between rounded-md border border-line bg-panel px-3 py-2 text-left text-xs">
            <span>
              <b className="font-mono">{e.id}</b> {e.name}
            </span>
            <StatusBadge state={eq?.[e.id]?.state} size="sm" breaker={e.type === 'breaker'} />
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function DigitalTwinPage() {
  const [dept, setDept] = useState<DepartmentId | 'all'>('all');
  const [abnormal, setAbnormal] = useState(false);
  const [labels, setLabels] = useState(true);
  const [compact, setCompact] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Digital Twin · Plant Mimic" subtitle="Select equipment to inspect it and issue commands. Drag to pan, scroll or use the buttons to zoom.">
        <Pill active={labels} onClick={() => setLabels(!labels)}>
          Labels
        </Pill>
        <Pill active={abnormal} onClick={() => setAbnormal(!abnormal)}>
          Abnormal only
        </Pill>
        <Pill active={compact} onClick={() => setCompact(!compact)}>
          Simplified view
        </Pill>
        <Link to="/plant-3d" className="flex items-center gap-1 text-xs text-link hover:underline">
          <Box size={14} aria-hidden="true" /> Open in 3D
        </Link>
      </PageHeader>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Department filter">
        {FILTERS.map((f) => (
          <Pill key={f} active={dept === f} onClick={() => setDept(f)}>
            {f === 'all' ? 'All areas' : DEPT_LABEL[f]}
          </Pill>
        ))}
      </div>
      <Card>
        {compact ? (
          <CompactView />
        ) : (
          <>
            <div className="hidden sm:block">
              <MimicCanvas view={PLANT_VIEW} label="Plant mimic">
                <PlantMimic dept={dept} abnormalOnly={abnormal} showLabels={labels} />
              </MimicCanvas>
            </div>
            <div className="sm:hidden">
              <CompactView />
            </div>
          </>
        )}
        <div className="mt-3">
          <MimicLegend />
        </div>
      </Card>
    </div>
  );
}
