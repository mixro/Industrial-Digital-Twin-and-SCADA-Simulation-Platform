import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { DepartmentId, Role } from '@/types/contracts';
import { usePlant } from '@/store/plantStore';
import { useRegistry, type RegistryEntry } from '@/store/registryStore';
import { Card, PageHeader, Pill } from '@/components/common/ui';
import { StatusBadge } from '@/components/status/StatusBadge';
import { MimicLegend } from '@/components/process-mimic/MimicCanvas';
import { DEPT_LABEL, DEPT_PATH, NAV } from '@/app/router/routes';
import { ALARM_DEFS } from '@sim/alarms/definitions';
import { SCENARIOS } from '@sim/scenarios/scenarios';
import { TAG_DEFS } from '@sim/plant/tags';
import { PERMISSIONS } from '@sim/commands/permissions';
import { PRIORITY_CSS } from '@/utils/stateVisual';
import { COMPONENT_NOTES, DEPT_DOCS, FAQ, GLOSSARY, INTERLOCKS, PAGE_DOCS } from './content';

const DEPTS: DepartmentId[] = ['electrical', 'motors', 'fluid', 'production', 'thermal', 'utilities', 'instrumentation'];
const ROLES: { role: Role; summary: string }[] = [
  { role: 'Viewer', summary: 'Views the plant, measurements, trends, alarms and the event history. Cannot send commands.' },
  { role: 'Operator', summary: 'Viewer rights plus start/stop, setpoints, modes, breaker operation and alarm acknowledgement.' },
  { role: 'Simulation Engineer', summary: 'Operator rights plus scenarios, fault injection, simulation speed, pause and reset.' },
  { role: 'Administrator', summary: 'Engineer rights plus equipment registry editing and alarm limits.' },
];
const SECTIONS: [string, string][] = [
  ['about', 'What the system is'],
  ['start', 'Getting started'],
  ['tasks', 'What you can do'],
  ['pages', 'Pages'],
  ['departments', 'Departments'],
  ['components', 'Component reference'],
  ['scenarios', 'Scenarios'],
  ['alarms', 'Alarms'],
  ['interlocks', 'Interlocks and protections'],
  ['states', 'Status colours and symbols'],
  ['architecture', 'How it works'],
  ['glossary', 'Glossary'],
  ['faq', 'Questions'],
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-4">
      <Card title={<span id={`${id}-h`}>{title}</span>}>
        <div className="flex flex-col gap-3 text-[13px] leading-relaxed text-muted">{children}</div>
      </Card>
    </section>
  );
}

const linkClass = 'text-link hover:underline';

/** Equipment ID that opens the inspector, plus a link to see it on the mimic. */
function EquipmentLink({ id }: { id: string }) {
  const select = usePlant((s) => s.select);
  return (
    <button type="button" className={`font-mono ${linkClass}`} onClick={() => select(id)} title={`Inspect ${id}`}>
      {id}
    </button>
  );
}

function ComponentCard({ e }: { e: RegistryEntry }) {
  const select = usePlant((s) => s.select);
  const navigate = useNavigate();
  const state = usePlant((s) => s.snapshot?.equipment[e.id]?.state);
  return (
    <article id={`c-${e.id}`} className="scroll-mt-4 rounded-md border border-line bg-panel-2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[13px] font-semibold text-ink">
          <span className="font-mono">{e.id}</span> · {e.name}
        </h4>
        {e.modelled ? <StatusBadge state={state} size="sm" breaker={e.type === 'breaker'} /> : <span className="text-[11px] text-faint">registry only</span>}
      </div>
      <p className="mt-1 text-xs">{e.description}</p>
      {COMPONENT_NOTES[e.id] && <p className="mt-1 text-xs">{COMPONENT_NOTES[e.id]}</p>}
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
        <dt className="text-faint">Type · location</dt>
        <dd>
          {e.type} · {e.location}
        </dd>
        {Object.keys(e.ratings).length > 0 && (
          <>
            <dt className="text-faint">Ratings</dt>
            <dd className="font-mono">
              {Object.entries(e.ratings)
                .map(([k, v]) => `${k} ${v.value} ${v.unit}`)
                .join(' · ')}
            </dd>
          </>
        )}
        {e.dependsOn.length > 0 && (
          <>
            <dt className="text-faint">Depends on</dt>
            <dd className="flex flex-wrap gap-x-2">
              {e.dependsOn.map((d) => (
                <EquipmentLink key={d} id={d} />
              ))}
            </dd>
          </>
        )}
        <dt className="text-faint">Model</dt>
        <dd>{e.modelSource}</dd>
      </dl>
      <div className="mt-2 flex flex-wrap gap-3 text-xs">
        <button type="button" className={linkClass} onClick={() => select(e.id)}>
          Inspect live values
        </button>
        {e.modelled && (
          <button
            type="button"
            className={linkClass}
            onClick={() => {
              select(e.id);
              navigate('/twin');
            }}
          >
            Show on Digital Twin
          </button>
        )}
        <Link className={linkClass} to={DEPT_PATH[e.department]}>
          {DEPT_LABEL[e.department]} page
        </Link>
        <Link className={linkClass} to="/equipment">
          Registry
        </Link>
      </div>
    </article>
  );
}

export default function DocumentationPage() {
  const entries = useRegistry((s) => s.entries);
  const location = useLocation();
  const [dept, setDept] = useState<DepartmentId | 'all'>('all');
  const pages = NAV.filter((n) => PAGE_DOCS[n.path]);
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  useEffect(() => {
    if (location.hash) setTimeout(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' }), 50);
  }, [location.hash]);

  const shown = entries.filter((e) => dept === 'all' || e.department === dept);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="System Documentation"
        subtitle="What the platform is, what you can do with it, and a reference for every page, department and component. Equipment IDs open the live inspector; page names take you to the page."
      />
      <nav aria-label="Documentation contents" className="flex flex-wrap gap-2">
        {SECTIONS.map(([id, label]) => (
          <Pill key={id} active={false} onClick={() => go(id)}>
            {label}
          </Pill>
        ))}
      </nav>

      <Section id="about" title="What the system is">
        <p>
          <b className="text-ink">Northfield Smart Plant</b> is an industrial digital twin and SCADA training platform. It simulates a small plant with seven connected departments: electrical supply,
          motors and drives, water transfer, a manufacturing line, a heated process vessel, utilities and the control system. Everything you see is calculated by a physics-based simulation engine
          that runs in your browser, so you can start and stop equipment, change setpoints, inject faults and watch alarms, interlocks and protections respond as they would on a real plant.
        </p>
        <p>
          It is built for training operators and engineers, testing control ideas and demonstrating how faults spread between departments. It is <b className="text-ink">not</b> connected to real equipment: the SIMULATION badge in the top bar is always shown,
          and live control of a real plant is disabled by design.
        </p>
        <p>
          The plant has {entries.filter((e) => e.modelled).length} simulated equipment items, {TAG_DEFS.length} tags, {ALARM_DEFS.length} alarm definitions and {SCENARIOS.length} predefined scenarios. The simulation runs at a fixed 0.1 s
          step and is deterministic: the same seed and the same actions always give the same result.
        </p>
      </Section>

      <Section id="start" title="Getting started">
        <ol className="list-decimal pl-5">
          <li>
            Pick a role in the top bar. Each role can do more than the one before it (see the table below). Your choice is remembered in this browser; you can also change your name in{' '}
            <Link className={linkClass} to="/settings">
              System Settings
            </Link>
            .
          </li>
          <li>
            Start on{' '}
            <Link className={linkClass} to="/">
              Plant Overview
            </Link>{' '}
            to see the plant in normal production, then open the{' '}
            <Link className={linkClass} to="/twin">
              Digital Twin
            </Link>{' '}
            and click any equipment.
          </li>
          <li>
            As Simulation Engineer, open the{' '}
            <Link className={linkClass} to="/lab">
              Simulation Lab
            </Link>{' '}
            and run <i>Motor overload and trip</i>. Follow it on{' '}
            <Link className={linkClass} to="/motors">
              Motors &amp; Drives
            </Link>{' '}
            and{' '}
            <Link className={linkClass} to="/alarms">
              Alarms &amp; Events
            </Link>
            .
          </li>
        </ol>
        <p>The top bar shows, from left to right: the SIMULATION badge, the simulation clock and speed, the engine connection, pause/resume and speed (engineers), the alarm counter (click it to open the alarm page) and your role.</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead>
              <tr className="text-left text-faint">
                <th className="py-1 font-medium">Role</th>
                <th className="font-medium">What it can do</th>
                <th className="font-medium">Commands allowed</th>
              </tr>
            </thead>
            <tbody>
              {ROLES.map((r) => (
                <tr key={r.role} className="border-t border-line-soft align-top">
                  <td className="py-1.5 pr-3 font-semibold text-ink">{r.role}</td>
                  <td className="pr-3">{r.summary}</td>
                  <td className="font-mono text-[11px]">{PERMISSIONS[r.role].length ? PERMISSIONS[r.role].join(', ') : 'none'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>Permissions are checked inside the simulation engine, not only by hiding buttons. A command your role may not send is rejected with a reason and logged.</p>
      </Section>

      <Section id="tasks" title="What you can do">
        <ul className="list-disc pl-5">
          <li>
            <b className="text-ink">Operate the plant:</b> start and stop motors, pumps, the line, the agitator and utilities; change VFD speed, level and temperature setpoints; switch controllers between AUTO and MANUAL; open and close the main
            breaker. Start from the{' '}
            <Link className={linkClass} to="/twin">
              Digital Twin
            </Link>{' '}
            or any department page.
          </li>
          <li>
            <b className="text-ink">Handle alarms:</b> see, filter and acknowledge alarms and read the event log on{' '}
            <Link className={linkClass} to="/alarms">
              Alarms &amp; Events
            </Link>
            .
          </li>
          <li>
            <b className="text-ink">Train on faults:</b> run scenarios or inject single faults in the{' '}
            <Link className={linkClass} to="/lab">
              Simulation Lab
            </Link>
            , then compare runs and export a report.
          </li>
          <li>
            <b className="text-ink">Test the standby supply:</b> cut the utility on{' '}
            <Link className={linkClass} to="/utilities">
              Utilities
            </Link>{' '}
            and watch the generator start and the transfer switch move the plant onto it.
          </li>
          <li>
            <b className="text-ink">Analyse trends:</b> compare measurements over 5 minutes to 7 days and export CSV on{' '}
            <Link className={linkClass} to="/trends">
              Trends &amp; Analytics
            </Link>
            .
          </li>
          <li>
            <b className="text-ink">Maintain the registry:</b> as Administrator, edit ratings, connections, notes and alarm limits, or add equipment, in the{' '}
            <Link className={linkClass} to="/equipment">
              Equipment Registry
            </Link>
            .
          </li>
        </ul>
      </Section>

      <Section id="pages" title="Pages">
        <div className="grid gap-3 lg:grid-cols-2">
          {pages.map(({ path, label, icon: Icon }) => (
            <div key={path} className="rounded-md border border-line bg-panel-2 p-3">
              <Link to={path} className="flex items-center gap-2 text-[13px] font-semibold text-link hover:underline">
                <Icon size={15} aria-hidden="true" /> {label}
              </Link>
              <p className="mt-1 text-xs">{PAGE_DOCS[path].summary}</p>
              <ul className="mt-1 list-disc pl-4 text-xs">
                {PAGE_DOCS[path].use.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <Section id="departments" title="Departments">
        <div className="flex flex-col gap-3">
          {DEPTS.map((d) => {
            const items = entries.filter((e) => e.department === d);
            return (
              <div key={d} className="rounded-md border border-line bg-panel-2 p-3">
                <Link to={DEPT_PATH[d]} className="text-[13px] font-semibold text-link hover:underline">
                  {DEPT_LABEL[d]}
                </Link>
                <dl className="mt-1 grid gap-1 text-xs sm:grid-cols-[110px_1fr]">
                  <dt className="text-faint">Purpose</dt>
                  <dd>{DEPT_DOCS[d].purpose}</dd>
                  <dt className="text-faint">How it works</dt>
                  <dd>{DEPT_DOCS[d].flows}</dd>
                  <dt className="text-faint">Dependencies</dt>
                  <dd>{DEPT_DOCS[d].depends}</dd>
                  <dt className="text-faint">Equipment</dt>
                  <dd className="flex flex-wrap gap-x-3">
                    {items.map((e) => (
                      <button key={e.id} type="button" className={`font-mono ${linkClass}`} onClick={() => go(`c-${e.id}`)} title={e.name}>
                        {e.id}
                      </button>
                    ))}
                  </dd>
                </dl>
              </div>
            );
          })}
        </div>
      </Section>

      <Section id="components" title="Component reference">
        <p>Every item in the equipment registry, with its role in the plant, ratings, connections and model. This list follows the registry, so edits made there appear here.</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter components by department">
          <Pill active={dept === 'all'} onClick={() => setDept('all')}>
            All
          </Pill>
          {DEPTS.map((d) => (
            <Pill key={d} active={dept === d} onClick={() => setDept(d)}>
              {DEPT_LABEL[d]}
            </Pill>
          ))}
        </div>
        <div className="grid gap-3 xl:grid-cols-2">
          {shown.map((e) => (
            <ComponentCard key={e.id} e={e} />
          ))}
        </div>
      </Section>

      <Section id="scenarios" title="Scenarios">
        <p>
          Run these from the{' '}
          <Link className={linkClass} to="/lab">
            Simulation Lab
          </Link>{' '}
          as Simulation Engineer. Each one injects faults at set times and lists what you should see.
        </p>
        <div className="flex flex-col gap-2">
          {SCENARIOS.map((s, i) => (
            <div key={s.id} className="rounded-md border border-line bg-panel-2 p-3 text-xs">
              <div className="font-semibold text-ink">
                {i + 1}. {s.name}{' '}
                <Link className={`font-normal ${linkClass}`} to={DEPT_PATH[s.department]}>
                  ({DEPT_LABEL[s.department]})
                </Link>
              </div>
              <p className="mt-1">{s.description}</p>
              <p className="mt-1">
                <span className="text-faint">Expected: </span>
                {s.expected}
              </p>
              <div className="mt-1 flex flex-wrap gap-x-2">
                <span className="text-faint">Affects:</span>
                {s.affected.map((a) => (
                  <EquipmentLink key={a} id={a} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section id="alarms" title="Alarms">
        <p>
          Alarms have four priorities and a four-state lifecycle: <i>active unacknowledged → active acknowledged → cleared</i>, or <i>active unacknowledged → cleared unacknowledged → cleared</i>. Each has a deadband and on/off delays to stop
          chattering. Administrators can move analog limits by up to ±50 % in the{' '}
          <Link className={linkClass} to="/equipment">
            Equipment Registry
          </Link>
          . Manage live alarms on{' '}
          <Link className={linkClass} to="/alarms">
            Alarms &amp; Events
          </Link>
          .
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-xs">
            <thead>
              <tr className="text-left text-faint">
                <th className="py-1 font-medium">Alarm</th>
                <th className="font-medium">Equipment</th>
                <th className="font-medium">Priority</th>
                <th className="font-medium">Condition</th>
                <th className="font-medium">Meaning</th>
              </tr>
            </thead>
            <tbody>
              {ALARM_DEFS.map((a) => (
                <tr key={a.key} className="border-t border-line-soft align-top">
                  <td className="py-1.5 pr-3 text-ink">{a.name}</td>
                  <td className="pr-3">
                    <EquipmentLink id={a.equipmentId} />
                  </td>
                  <td className="pr-3" style={{ color: PRIORITY_CSS[a.priority] }}>
                    {a.priority}
                  </td>
                  <td className="whitespace-nowrap pr-3 font-mono">{a.kind === 'state' ? 'state' : `${a.kind === 'high' ? '>' : '<'} ${a.threshold} ${a.unit}`}</td>
                  <td>{a.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="interlocks" title="Interlocks and protections">
        <ul className="flex flex-col gap-1.5">
          {INTERLOCKS.map((i) => (
            <li key={i.name}>
              <b className="text-ink">{i.name}:</b> {i.rule}{' '}
              <Link className={linkClass} to={i.link}>
                Open page
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="states" title="Status colours and symbols">
        <p>Colour is never the only cue: every state also has a symbol and a label, faults are hatched, and lost or unknown values are dashed.</p>
        <div className="flex flex-wrap gap-2">
          {['RUNNING', 'STOPPED', 'STARTING', 'HIGH', 'TRIPPED', 'NO SUPPLY', 'MANUAL'].map((s) => (
            <StatusBadge key={s} state={s} size="sm" />
          ))}
        </div>
        <MimicLegend />
        <p>
          Breakers follow the control-room convention: <b style={{ color: 'var(--color-fault)' }}>red = closed (live)</b>, <b style={{ color: 'var(--color-run)' }}>green = open</b>, <b style={{ color: 'var(--color-warn)' }}>amber = tripped</b>. Alarm priorities:{' '}
          {Object.entries(PRIORITY_CSS).map(([p, c]) => (
            <b key={p} className="mr-2" style={{ color: c }}>
              {p}
            </b>
          ))}
          . Tag quality: GOOD, UNCERTAIN, BAD (out of range or comms lost) and UNAVAILABLE.
        </p>
      </Section>

      <Section id="architecture" title="How it works">
        <ul className="list-disc pl-5">
          <li>
            <b className="text-ink">Simulation engine:</b> runs in a Web Worker at a fixed 0.1 s step and publishes a snapshot five times a second. Models include induction motors (torque–slip, inertia, thermal), the VFD, pump and system curves,
            tank mass balance, product tracking, a balanced three-phase bus, the vessel heat balance, the air receiver, the cooling tower and the generator. Equations and assumptions are in{' '}
            <a className={linkClass} href="https://github.com/mixro/Industrial-Digital-Twin-and-SCADA-Simulation-Platform/blob/main/docs/models.md" target="_blank" rel="noreferrer">
              docs/models.md
            </a>
            .
          </li>
          <li>
            <b className="text-ink">Data source:</b> the pages only talk to a data-source interface. Today it is the in-browser simulation; a backend (for example FastAPI over WebSocket) can replace it without changing the pages.
          </li>
          <li>
            <b className="text-ink">Speed:</b> engineers can pause or run from 0.5x to 360x. Physics always uses the same fixed step, so results do not depend on speed.
          </li>
          <li>
            <b className="text-ink">Storage:</b> alarms, events, scenario runs and the trend historian (10 s averages for 24 h, 2 min averages for 7 days per run) are kept in IndexedDB; the registry, role and settings in local storage. Retention is set in{' '}
            <Link className={linkClass} to="/settings">
              System Settings
            </Link>
            .
          </li>
          <li>
            <b className="text-ink">Limits:</b> everything runs in your browser, so permissions are training-grade, data stays on this computer, and registry-only equipment is documented but not simulated.
          </li>
        </ul>
      </Section>

      <Section id="glossary" title="Glossary">
        <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[140px_1fr]">
          {GLOSSARY.map(([t, d]) => (
            <div key={t} className="contents">
              <dt className="font-semibold text-ink">{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="faq" title="Questions">
        <dl className="flex flex-col gap-2">
          {FAQ.map(([q, a]) => (
            <div key={q}>
              <dt className="font-semibold text-ink">{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}
