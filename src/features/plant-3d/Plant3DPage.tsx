import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Maximize2, Minimize2, Moon, Pause, Play, Sun } from 'lucide-react';
import { usePlant } from '@/store/plantStore';
import { IconButton, PageHeader, Pill } from '@/components/common/ui';
import { stateVisual } from '@/utils/stateVisual';
import { fmtMeasurement } from '@/utils/format';
import { EQUIPMENT } from '@sim/plant/config';
import { PlantScene, type TimeOfDay } from './scene/PlantScene';
import { VIEWS } from './views';

/** The one live value worth showing next to each item's name. */
const LABEL_TAG: Record<string, string> = {
  'TX-01': 'TX01_LOAD',
  'BUS-01': 'BUS01_VLL',
  'VFD-101': 'VFD101_FOUT',
  'M-101': 'M101_SPEED',
  'CV-101': 'CV101_SPEED',
  'M-201': 'M201_CURRENT',
  'P-201': 'FT201_FLOW',
  'T-201': 'LT201_LEVEL',
  'T-202': 'LT202_LEVEL',
  'XV-201': 'XV201_POS',
  'LIC-202': 'LIC202_OUT',
  'TK-301': 'TT301_TEMP',
  'H-301': 'H301_POWER',
  'TCV-301': 'TCV301_POS',
  'TIC-301': 'TIC301_OUT',
  'G-01': 'G01_KW',
  'R-401': 'PT401_PRESS',
  'P-401': 'FT401_FLOW',
  'CT-401': 'TT401_SUPPLY',
};

const TOUR_SECONDS = 9;

function EquipmentLabel({
  id,
  name,
  setRef,
}: {
  id: string;
  name: string;
  setRef: (el: HTMLButtonElement | null) => void;
}) {
  const state = usePlant((s) => s.snapshot?.equipment[id]?.state);
  const m = usePlant((s) => (LABEL_TAG[id] ? s.snapshot?.values[LABEL_TAG[id]] : undefined));
  const selected = usePlant((s) => s.selected === id);
  const select = usePlant((s) => s.select);
  const v = stateVisual(state, { breaker: id === 'CB-01' });
  return (
    <button
      ref={setRef}
      type="button"
      onClick={() => select(id)}
      aria-label={`${id} ${name}, ${v.label}`}
      aria-pressed={selected}
      style={{
        visibility: 'hidden',
        borderColor: selected
          ? '#22d3ee'
          : v.kind === 'fault' || v.kind === 'warning'
            ? v.color
            : 'rgba(255,255,255,.22)',
      }}
      className="pointer-events-auto absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap rounded border bg-[#0c1218]/80 px-1.5 py-0.5 text-[11px] leading-4 text-[#e6edf3] shadow-md will-change-transform"
    >
      <span aria-hidden="true" style={{ color: v.color }}>
        {v.glyph}
      </span>
      <b className="font-semibold">{id}</b>
      {m && (
        <span className="tabular font-mono text-[10.5px] text-[#b9c7d4]">
          {fmtMeasurement(m)} {m.unit}
        </span>
      )}
    </button>
  );
}

export default function Plant3DPage() {
  const frame = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<PlantScene | null>(null);
  const labelEls = useRef(new Map<string, HTMLElement>());
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [view, setView] = useState<string | null>('plant');
  const [labels, setLabels] = useState(true);
  const [flow, setFlow] = useState(true);
  const [roof, setRoof] = useState(false);
  const [time, setTime] = useState<TimeOfDay>('day');
  const [tour, setTour] = useState(false);
  const [full, setFull] = useState(false);
  const selected = usePlant((s) => s.selected);
  const select = usePlant((s) => s.select);

  // Build after the first paint, so the page appears at once with a loading note.
  useEffect(() => {
    let unsubscribe = () => {};
    const start = setTimeout(() => {
      try {
        const s = new PlantScene(host.current!, {
          onPick: (id) => usePlant.getState().select(id),
          onUserMove: () => {
            setTour(false);
            setView(null);
          },
        });
        scene.current = s;
        s.setSnapshot(usePlant.getState().snapshot);
        unsubscribe = usePlant.subscribe((st) => s.setSnapshot(st.snapshot));
        s.flyTo(VIEWS[0].eye, VIEWS[0].target, true);
        const canvas = host.current!.querySelector('canvas');
        canvas?.addEventListener('webglcontextlost', () => scene.current === s && setStatus('failed'));
        s.ready.then(
          () => scene.current === s && setStatus('ready'),
          () => scene.current === s && setStatus('failed'),
        );
      } catch (e) {
        console.warn('3D plant could not start', e);
        setStatus('failed');
      }
    }, 30);
    return () => {
      clearTimeout(start);
      unsubscribe();
      const s = scene.current;
      scene.current = null;
      s?.dispose();
    };
  }, []);

  useEffect(() => {
    scene.current?.setLabels(labels ? [...labelEls.current].map(([id, el]) => ({ id, el })) : []);
  }, [labels, status]);
  useEffect(() => scene.current?.setFlow(flow), [flow, status]);
  useEffect(() => scene.current?.setRoof(roof), [roof, status]);
  useEffect(() => {
    if (status === 'ready') scene.current?.setTime(time);
  }, [time, status]);
  useEffect(() => scene.current?.select(selected), [selected, status]);

  const show = useCallback((id: string) => {
    const v = VIEWS.find((x) => x.id === id);
    if (!v) return;
    setView(id);
    scene.current?.flyTo(v.eye, v.target);
  }, []);

  useEffect(() => {
    if (!tour || status !== 'ready') return;
    let i = 1;
    show(VIEWS[i].id);
    const timer = setInterval(() => show(VIEWS[(i = (i + 1) % VIEWS.length)].id), TOUR_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [tour, status, show]);

  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  const goTo = (id: string) => {
    setTour(false);
    setView(null);
    select(id);
    scene.current?.focus(id);
  };

  return (
    <div className="flex h-full min-h-[560px] flex-col gap-3">
      <PageHeader
        title="3D Plant"
        subtitle="The whole plant in 3D, driven by the live simulation. Drag to orbit, scroll or pinch to zoom, right-drag to move, and select equipment to inspect it."
      >
        <label className="flex items-center gap-1.5 text-xs text-muted">
          Go to
          <select
            value=""
            onChange={(e) => e.target.value && goTo(e.target.value)}
            disabled={status !== 'ready'}
            aria-label="Go to equipment"
            className="max-w-52 rounded-md border border-line-2 bg-raised px-2 py-1 text-xs text-ink"
          >
            <option value="">Select equipment…</option>
            {EQUIPMENT.map((e) => (
              <option key={e.id} value={e.id}>
                {e.id} · {e.name}
              </option>
            ))}
          </select>
        </label>
        <Pill active={labels} onClick={() => setLabels(!labels)}>
          Labels
        </Pill>
        <Pill active={flow} onClick={() => setFlow(!flow)}>
          Process flow
        </Pill>
        <Pill active={roof} onClick={() => setRoof(!roof)}>
          Roof
        </Pill>
      </PageHeader>
      <div
        className="no-scrollbar -mx-1 flex shrink-0 gap-2 overflow-x-auto px-1 py-0.5"
        role="group"
        aria-label="Camera views"
      >
        {VIEWS.map((v) => (
          <Pill
            key={v.id}
            active={view === v.id}
            onClick={() => {
              setTour(false);
              show(v.id);
            }}
            style={{ flexShrink: 0 }}
          >
            {v.label}
          </Pill>
        ))}
      </div>
      <div ref={frame} className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-line bg-[#8fa3b1]">
        <div ref={host} className="absolute inset-0 overflow-hidden" role="group" aria-label="3D plant model">
          <div
            className={`pointer-events-none absolute inset-0 overflow-hidden ${labels && status === 'ready' ? '' : 'hidden'}`}
          >
            {EQUIPMENT.map((e) => (
              <EquipmentLabel
                key={e.id}
                id={e.id}
                name={e.name}
                setRef={(el) => {
                  if (el) labelEls.current.set(e.id, el);
                  else labelEls.current.delete(e.id);
                }}
              />
            ))}
          </div>
        </div>
        {status === 'ready' && (
          <>
            <div className="absolute right-2 top-2 flex gap-1">
              <IconButton
                label={tour ? 'Stop guided tour' : 'Start guided tour'}
                aria-pressed={tour}
                onClick={() => setTour(!tour)}
              >
                {tour ? <Pause size={14} /> : <Play size={14} />}
              </IconButton>
              <IconButton
                label={time === 'day' ? 'Switch to night' : 'Switch to day'}
                onClick={() => setTime(time === 'day' ? 'night' : 'day')}
              >
                {time === 'day' ? <Moon size={14} /> : <Sun size={14} />}
              </IconButton>
              {document.fullscreenEnabled && (
                <IconButton
                  label={full ? 'Exit full screen' : 'Full screen'}
                  onClick={() => void (full ? document.exitFullscreen() : frame.current?.requestFullscreen())}
                >
                  {full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </IconButton>
              )}
            </div>
            {flow && (
              <ul
                className="pointer-events-none absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] flex-wrap gap-x-3 gap-y-0.5 rounded bg-[#0c1218]/75 px-2 py-1 text-[11px] text-[#d5dee7]"
                aria-label="Flow colours"
              >
                {[
                  ['Electric power', '#ffd23f'],
                  ['Generator power', '#ff8f3f'],
                  ['Water', '#4fc3ff'],
                  ['Cooling supply', '#5b9dff'],
                  ['Cooling return', '#ff9a5c'],
                  ['Compressed air', '#e8f6ff'],
                ].map(([l, c]) => (
                  <li key={l} className="flex items-center gap-1.5">
                    <span className="h-1.5 w-3 rounded-sm" style={{ background: c }} aria-hidden="true" />
                    {l}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {status === 'loading' && (
          <div className="absolute inset-0 grid place-items-center bg-canvas text-[13px] text-muted" role="status">
            Building the 3D plant…
          </div>
        )}
        {status === 'failed' && (
          <div
            className="absolute inset-0 grid place-items-center bg-canvas p-6 text-center text-[13px] text-muted"
            role="alert"
          >
            <div>
              <p className="font-semibold text-ink">The 3D view could not start on this device.</p>
              <p className="mt-1">It needs WebGL 2, which may be turned off in the browser settings.</p>
              <Link to="/twin" className="mt-3 inline-block text-link hover:underline">
                Open the 2D digital twin →
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
