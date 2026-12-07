import { Link } from 'react-router-dom';
import { useEquipment, usePlant } from '@/store/plantStore';
import { useRegistry } from '@/store/registryStore';
import { TAG_DEFS } from '@sim/plant/tags';
import { StatusBadge } from '@/components/status/StatusBadge';
import { CloseButton } from '@/components/common/ui';
import { MeasurementCard } from '@/components/measurement/MeasurementCard';
import { AuxDriveControls, BreakerControls, DriveControls, GeneratorControls, UtilitySupplyControls, LevelControlFaceplate, LineControls, PumpControls, TemperatureControlFaceplate } from '@/components/faceplates/Faceplates';
import { DEPT_LABEL, DEPT_PATH } from '@/app/router/routes';
import { relatedEquipment } from '@/components/process-mimic/PlantMimic';

/** Instruments shown on the mimic that are not registry equipment map to their parent. */
const ALIAS: Record<string, string> = { 'FT-201': 'P-201', 'PT-201': 'P-201', 'TT-301': 'TK-301', 'FT-401': 'P-401', 'TT-401': 'CT-401' };

function controlsFor(id: string) {
  if (id === 'M-101' || id === 'VFD-101') return <DriveControls />;
  if (id === 'CV-101' || id === 'DV-101' || id === 'PE-101' || id === 'PE-102') return <LineControls />;
  if (id === 'M-201' || id === 'P-201') return <PumpControls />;
  if (id === 'CB-01') return <BreakerControls />;
  if (id === 'GRID-01' || id === 'TX-01') return <UtilitySupplyControls />;
  if (id === 'LIC-202' || id === 'XV-201' || id === 'T-202') return <LevelControlFaceplate />;
  if (id === 'TIC-301' || id === 'TCV-301' || id === 'H-301' || id === 'TK-301') return <TemperatureControlFaceplate />;
  if (id === 'G-01' || id === 'ATS-01') return <GeneratorControls />;
  if (id === 'AG-301' || id === 'P-401' || id === 'C-401' || id === 'CT-401') return <AuxDriveControls id={id} />;
  if (id === 'R-401') return <AuxDriveControls id="C-401" />;
  return null;
}

/** Right-side contextual inspector for the selected equipment (requirements 4.1, 5.5). */
export function InspectorDrawer() {
  const raw = usePlant((s) => s.selected);
  const select = usePlant((s) => s.select);
  const id = raw ? (ALIAS[raw] ?? raw) : null;
  const eq = useEquipment(id ?? '');
  const entries = useRegistry((s) => s.entries);
  if (!id) return null;
  const def = entries.find((e) => e.id === id);
  const tags = TAG_DEFS.filter((t) => t.equipmentId === id && t.signal === 'analog').slice(0, 10);
  const related = [...relatedEquipment(id)];
  const controls = controlsFor(id);
  return (
    <aside aria-label="Equipment inspector" className="flex max-h-[50vh] w-full shrink-0 flex-col gap-3 overflow-y-auto border-l border-line bg-[#10161e] p-4 lg:max-h-none lg:w-[340px]">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] tracking-widest text-faint">INSPECTOR</div>
          <div className="text-base font-semibold">
            {id} {def ? `· ${def.name}` : ''}
          </div>
          {def && <div className="text-xs text-muted">{def.description}</div>}
        </div>
        <CloseButton onClick={() => select(null)} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge state={eq?.state} breaker={def?.type === 'breaker'} />
        {eq?.mode && <span className="text-xs text-muted">Mode {eq.mode}</span>}
        <span className="text-[11px] text-faint">Source SIMULATION</span>
      </div>
      {eq && eq.activeFaults.length > 0 && (
        <div className="rounded-md border border-fault bg-[#2a1212] px-2 py-1.5 text-xs">Injected faults: {eq.activeFaults.join(', ')}</div>
      )}
      {controls && <div className="rounded-md border border-line bg-panel p-3">{controls}</div>}
      {tags.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {tags.map((t) => (
            <MeasurementCard key={t.tag} tag={t.tag} compact />
          ))}
        </div>
      )}
      {def && (
        <div className="text-xs text-muted">
          <div className="mb-1 font-semibold text-ink">Ratings</div>
          {Object.entries(def.ratings).map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-[#1a2430] py-1">
              <span>{k}</span>
              <span className="font-mono text-ink">
                {v.value} {v.unit}
              </span>
            </div>
          ))}
          <div className="mt-2">Model: {def.modelSource}</div>
          {def.notes && <div className="mt-2 whitespace-pre-wrap text-ink">Notes: {def.notes}</div>}
        </div>
      )}
      {related.length > 0 && (
        <div className="text-xs text-muted">
          <div className="mb-1 font-semibold text-ink">Connected (upstream and downstream)</div>
          <div className="flex flex-wrap gap-1">
            {related.map((r) => (
              <button key={r} type="button" onClick={() => select(r)} className="rounded border border-line-2 px-1.5 py-0.5 font-mono text-ink hover:border-select">
                {r}
              </button>
            ))}
          </div>
        </div>
      )}
      {def && (
        <Link className="text-xs text-link hover:underline" to={DEPT_PATH[def.department]}>
          Open {DEPT_LABEL[def.department]} page →
        </Link>
      )}
    </aside>
  );
}
