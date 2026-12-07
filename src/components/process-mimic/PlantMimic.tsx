import { useMemo } from 'react';
import type { DepartmentId } from '@/types/contracts';
import { useEquipment, usePlant } from '@/store/plantStore';
import { EQUIPMENT_BY_ID } from '@sim/plant/config';
import { registryEntries, useRegistry } from '@/store/registryStore';
import { stateVisual } from '@/utils/stateVisual';
import {
  BoxSymbol,
  BreakerSymbol,
  ConveyorSymbol,
  GeneratorSymbol,
  GridSymbol,
  MotorSymbol,
  PipeFlow,
  PowerLine,
  PumpSymbol,
  ReceiverSymbol,
  SensorTag,
  TankSymbol,
  TowerSymbol,
  TransformerSymbol,
  ValveSymbol,
  VesselSymbol,
} from './symbols';

/** Upstream and downstream dependencies of an equipment item, from the plant dependency graph. */
export function relatedEquipment(id: string | null): Set<string> {
  const out = new Set<string>();
  const all = registryEntries();
  const byId = new Map(all.map((e) => [e.id, e]));
  if (!id || !byId.has(id)) return out;
  const up = (x: string) => {
    for (const d of byId.get(x)?.dependsOn ?? []) {
      if (!out.has(d)) {
        out.add(d);
        up(d);
      }
    }
  };
  const down = (x: string) => {
    for (const e of all) {
      if (e.dependsOn.includes(x) && !out.has(e.id)) {
        out.add(e.id);
        down(e.id);
      }
    }
  };
  up(id);
  down(id);
  return out;
}

export const PLANT_VIEW: [number, number, number, number] = [0, 0, 1200, 930];

/** Full plant 2D process mimic. Every animation is driven by engine state. */
export function PlantMimic({ dept, abnormalOnly, showLabels = true }: { dept?: DepartmentId | 'all'; abnormalOnly?: boolean; showLabels?: boolean }) {
  const selected = usePlant((s) => s.selected);
  const equipment = usePlant((s) => s.snapshot?.equipment);
  const registry = useRegistry((s) => s.entries);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const related = useMemo(() => relatedEquipment(selected), [selected, registry]);
  const bus = useEquipment('BUS-01');
  const grid = useEquipment('GRID-01');
  const cb = useEquipment('CB-01');
  const vfd = useEquipment('VFD-101');
  const m201 = useEquipment('M-201');
  const p201 = useEquipment('P-201');
  const xv200 = useEquipment('XV-200');
  const xv201 = useEquipment('XV-201');
  const t202 = useEquipment('T-202');
  const gen = useEquipment('G-01');
  const ats = useEquipment('ATS-01');
  const h301 = useEquipment('H-301');
  const ag301 = useEquipment('AG-301');
  const tcv = useEquipment('TCV-301');
  const p401 = useEquipment('P-401');
  const c401 = useEquipment('C-401');
  const leak = (p201?.activeFaults ?? []).includes('PIPE_LEAK');
  const en = bus?.energized ?? false;

  const dim = (id: string) => {
    const def = EQUIPMENT_BY_ID[id];
    if (dept && dept !== 'all' && def && def.department !== dept) return true;
    if (abnormalOnly && equipment) {
      const k = stateVisual(equipment[id]?.state).kind;
      if (k === 'running' || k === 'stopped' || k === 'info') return true;
    }
    return false;
  };
  const p = (id: string) => ({ dimmed: dim(id), highlighted: related.has(id) });

  return (
    <g className={showLabels ? '' : 'hide-labels'} fontFamily="Inter">
      {/* Area backgrounds */}
      <g aria-hidden="true">
        <rect x={20} y={14} width={320} height={900} rx={10} fill="#0f151c" stroke="#1a2430" />
        <text x={34} y={36} fontSize={11} letterSpacing={1.5} fill="#7d8d9d">ELECTRICAL</text>
        <rect x={355} y={14} width={830} height={210} rx={10} fill="#0f151c" stroke="#1a2430" />
        <text x={369} y={36} fontSize={11} letterSpacing={1.5} fill="#7d8d9d">MOTORS &amp; PRODUCTION LINE 1</text>
        <rect x={355} y={240} width={830} height={374} rx={10} fill="#0f151c" stroke="#1a2430" />
        <text x={369} y={262} fontSize={11} letterSpacing={1.5} fill="#7d8d9d">WATER TRANSFER</text>
        <text x={34} y={660} fontSize={11} letterSpacing={1.5} fill="#7d8d9d">STANDBY SUPPLY</text>
        <rect x={355} y={630} width={410} height={284} rx={10} fill="#0f151c" stroke="#1a2430" />
        <text x={369} y={652} fontSize={11} letterSpacing={1.5} fill="#7d8d9d">THERMAL PROCESS</text>
        <rect x={780} y={630} width={405} height={284} rx={10} fill="#0f151c" stroke="#1a2430" />
        <text x={794} y={652} fontSize={11} letterSpacing={1.5} fill="#7d8d9d">UTILITIES · COOLING WATER &amp; AIR</text>
      </g>

      {/* Electrical */}
      <PowerLine d="M80 92 V112" energized={grid?.energized ?? false} />
      <PowerLine d="M80 164 V206" energized={grid?.energized ?? false} />
      <PowerLine d="M80 232 V280" energized={en} />
      <PowerLine d="M40 280 H330" energized={en} width={7} />
      <text x={100} y={300} fontSize={10.5} fill="#9fb0c0">BUS-01 400 V</text>
      <PowerLine d="M90 280 V350" energized={en} />
      <PowerLine d="M240 280 V350" energized={en} />
      <GridSymbol id="GRID-01" x={60} y={52} {...p('GRID-01')} />
      <TransformerSymbol id="TX-01" x={62} y={112} {...p('TX-01')} />
      <BreakerSymbol id="CB-01" x={67} y={206} {...p('CB-01')} />
      <BoxSymbol id="AUX-01" x={40} y={350} w={110} h={44} title="Aux" {...p('AUX-01')} />
      <BoxSymbol id="MCC-01" x={185} y={350} w={120} h={44} title="MCC" {...p('MCC-01')} />
      <text x={40} y={430} fontSize={10.5} fill="#9fb0c0">CB-01 {cb?.state ?? ''}</text>

      {/* Feeders from MCC */}
      <PowerLine d="M305 360 H345 V140 H380" energized={en} />
      <PowerLine d="M305 384 H345 V544 H768" energized={en && (m201?.state === 'RUNNING' || m201?.state === 'STARTING')} />

      {/* Production */}
      <BoxSymbol id="VFD-101" x={380} y={118} w={110} h={44} title="VFD" {...p('VFD-101')} />
      <PowerLine d="M490 140 H520" energized={(vfd?.anim?.speed ?? 0) > 0} />
      <MotorSymbol id="M-101" x={520} y={116} {...p('M-101')} />
      <path d="M576 140 H620" stroke="#8b97a6" strokeWidth={5} />
      <ConveyorSymbol x={620} y={125} width={540} {...p('CV-101')} />

      {/* Water transfer */}
      <PipeFlow d="M380 330 H560" flowNorm={xv200?.anim?.flow ?? 0} dimmed={dim('XV-200')} />
      <text x={380} y={320} fontSize={10.5} fill="#9fb0c0">Make-up supply</text>
      <ValveSymbol id="XV-200" x={560} y={319} {...p('XV-200')} />
      <PipeFlow d="M592 330 H660 V380" flowNorm={xv200?.anim?.flow ?? 0} dimmed={dim('XV-200')} />
      <TankSymbol id="T-201" x={620} y={380} levelTag="LT201_LEVEL" {...p('T-201')} />
      <PipeFlow d="M700 488 H770" flowNorm={p201?.anim?.flow ?? 0} dimmed={dim('P-201')} />
      <PumpSymbol id="P-201" x={770} y={462} {...p('P-201')} />
      <path d="M796 514 V520" stroke="#8b97a6" strokeWidth={4} />
      <MotorSymbol id="M-201" x={768} y={520} sub={m201?.state} {...p('M-201')} />
      <PipeFlow d="M820 464 V420 H880" flowNorm={p201?.anim?.flow ?? 0} dimmed={dim('P-201')} />
      <ValveSymbol id="XV-201" x={880} y={409} positionTag="XV201_POS" {...p('XV-201')} />
      <PipeFlow d="M912 420 H1060 V380" flowNorm={xv201?.anim?.flow ?? 0} dimmed={dim('XV-201')} />
      {leak && (
        <g aria-label="Pipe leak">
          <path d="M985 428 q-4 10 0 14 q4 -4 0 -14z" fill="#60a5fa" />
          <text x={995} y={446} fontSize={10.5} fill="#f59e0b">▲ leak</text>
        </g>
      )}
      <TankSymbol id="T-202" x={1020} y={380} levelTag="LT202_LEVEL" {...p('T-202')} />
      <PipeFlow d="M1100 488 H1170" flowNorm={t202?.anim?.flow ?? 0} dimmed={dim('T-202')} />
      <text x={1108} y={510} fontSize={10.5} fill="#9fb0c0">to process</text>
      <SensorTag id="FT-201" x={930} y={440} tag="FT201_FLOW" dimmed={dim('P-201')} />
      <SensorTag id="PT-201" x={840} y={350} tag="PT201_PRESS" dimmed={dim('P-201')} />
      <SensorTag id="LIC-202" x={940} y={300} tag="LIC202_OUT" dimmed={dim('LIC-202')} />

      {/* Standby supply: G-01 through ATS-01 onto BUS-01 */}
      <PowerLine d="M115 790 V724" energized={gen?.energized ?? false} dimmed={dim('G-01')} />
      <PowerLine d="M60 702 H30 V280 H40" energized={en && ats?.state === 'GENERATOR'} dimmed={dim('ATS-01')} />
      <BoxSymbol id="ATS-01" x={60} y={680} w={110} h={44} title="ATS" sub={ats?.state === 'NO SUPPLY' ? '? NO SUPPLY' : `${ats?.state ?? ''} · ${ats?.mode ?? ''}`} {...p('ATS-01')} />
      <GeneratorSymbol id="G-01" x={91} y={790} {...p('G-01')} />

      {/* Thermal process */}
      <PipeFlow d="M930 846 H712" flowNorm={p401?.anim?.flow ?? 0} dimmed={dim('P-401')} />
      <PipeFlow d="M680 846 H648 V800" flowNorm={tcv?.anim?.flow ?? 0} dimmed={dim('TCV-301')} />
      <PipeFlow d="M637 790 H1040 V712 H1086" flowNorm={tcv?.anim?.flow ?? 0} dimmed={dim('TCV-301')} />
      <path d="M496 684 H585 V760" fill="none" stroke="#8b97a6" strokeWidth={4} opacity={dim('AG-301') ? 0.3 : 1} />
      <path d="M568 760 H602" stroke="#8b97a6" strokeWidth={4} opacity={dim('AG-301') ? 0.3 : 1} />
      <PowerLine d="M495 810 H540" energized={h301?.energized ?? false} dimmed={dim('H-301')} />
      <VesselSymbol id="TK-301" x={540} y={720} tempTag="TT301_TEMP" {...p('TK-301')} />
      <MotorSymbol id="AG-301" x={440} y={660} sub={ag301?.state} {...p('AG-301')} />
      <BoxSymbol id="H-301" x={395} y={790} w={100} h={40} title="Heater" {...p('H-301')} />
      <ValveSymbol id="TCV-301" x={680} y={835} positionTag="TCV301_POS" {...p('TCV-301')} />
      <SensorTag id="TIC-301" x={660} y={665} tag="TIC301_OUT" dimmed={dim('TIC-301')} />
      <SensorTag id="TT-301" x={660} y={715} tag="TT301_TEMP" dimmed={dim('TK-301')} />

      {/* Utilities: cooling water loop and compressed air */}
      <PipeFlow d="M1150 722 H1172 V846 H982" flowNorm={p401?.anim?.flow ?? 0} dimmed={dim('P-401')} />
      <TowerSymbol id="CT-401" x={1080} y={665} {...p('CT-401')} />
      <PumpSymbol id="P-401" x={930} y={820} {...p('P-401')} />
      <SensorTag id="FT-401" x={800} y={860} tag="FT401_FLOW" dimmed={dim('P-401')} />
      <SensorTag id="TT-401" x={1000} y={870} tag="TT401_SUPPLY" dimmed={dim('CT-401')} />
      <PipeFlow d="M900 712 H930" flowNorm={c401?.anim?.speed === 1 ? 1 : 0} dimmed={dim('C-401')} />
      <PipeFlow d="M974 690 H1030" flowNorm={0.4} dimmed={dim('R-401')} />
      <text x={982} y={680} fontSize={10.5} fill="#9fb0c0">air to DV-101</text>
      <BoxSymbol id="C-401" x={800} y={690} w={100} h={44} title="Air" sub={c401?.state === 'RUNNING' ? (c401.anim?.speed === 1 ? '● LOADED' : '○ UNLOADED') : undefined} {...p('C-401')} />
      <ReceiverSymbol id="R-401" x={930} y={670} {...p('R-401')} />
    </g>
  );
}
