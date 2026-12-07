import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import { IconButton } from '@/components/common/ui';
import { usePlant } from '@/store/plantStore';
import { MimicDefs } from './symbols';

type VB = [number, number, number, number];

/** SVG canvas with zoom (buttons + wheel), drag-to-pan, fit and reset view (requirements 4.2 page 2). */
export function MimicCanvas({ view, children, label, height = 'auto' }: { view: VB; children: ReactNode; label: string; height?: string }) {
  const [vb, setVb] = useState<VB>(view);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; vb: VB } | null>(null);
  const select = usePlant((s) => s.select);

  const zoom = useCallback((factor: number, cx?: number, cy?: number) => {
    setVb(([x, y, w, h]) => {
      const nw = Math.min(view[2] * 2, Math.max(view[2] / 5, w * factor));
      const nh = (nw / w) * h;
      const px = cx ?? x + w / 2;
      const py = cy ?? y + h / 2;
      return [px - ((px - x) * nw) / w, py - ((py - y) * nh) / h, nw, nh];
    });
  }, [view]);

  const toUser = (clientX: number, clientY: number) => {
    const el = svg.current;
    if (!el) return [0, 0];
    const r = el.getBoundingClientRect();
    return [vb[0] + ((clientX - r.left) / r.width) * vb[2], vb[1] + ((clientY - r.top) / r.height) * vb[3]];
  };

  return (
    <div className="relative overflow-hidden rounded-lg border border-line bg-[#0d1319]">
      <div className="absolute right-2 top-2 z-10 flex gap-1">
        <IconButton label="Zoom in" onClick={() => zoom(0.8)}>
          <Plus size={14} />
        </IconButton>
        <IconButton label="Zoom out" onClick={() => zoom(1.25)}>
          <Minus size={14} />
        </IconButton>
        <IconButton label="Fit to screen" onClick={() => setVb(view)}>
          <Maximize2 size={14} />
        </IconButton>
        <IconButton
          label="Reset view and selection"
          onClick={() => {
            setVb(view);
            select(null);
          }}
        >
          <RotateCcw size={14} />
        </IconButton>
      </div>
      <svg
        ref={svg}
        viewBox={vb.join(' ')}
        role="group"
        aria-label={label}
        className="block w-full touch-none select-none"
        style={{ height, cursor: drag.current ? 'grabbing' : 'grab' }}
        onWheel={(e) => {
          const [ux, uy] = toUser(e.clientX, e.clientY);
          zoom(e.deltaY > 0 ? 1.1 : 0.9, ux, uy);
        }}
        onPointerDown={(e) => {
          if ((e.target as Element).closest('[role="button"]')) return;
          drag.current = { x: e.clientX, y: e.clientY, vb };
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          const el = svg.current;
          if (!d || !el) return;
          const r = el.getBoundingClientRect();
          const dx = ((e.clientX - d.x) / r.width) * d.vb[2];
          const dy = ((e.clientY - d.y) / r.height) * d.vb[3];
          setVb([d.vb[0] - dx, d.vb[1] - dy, d.vb[2], d.vb[3]]);
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (d && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 4) select(null);
        }}
      >
        <MimicDefs />
        {children}
      </svg>
    </div>
  );
}

export function MimicLegend() {
  const items: [string, ReactNode][] = [
    ['Running', <span key="r" className="text-run">●</span>],
    ['Stopped', <span key="s" className="text-stop">○</span>],
    ['Starting / stopping', <span key="t" className="text-[#4ade80]">◐</span>],
    ['Warning', <span key="w" className="text-warn">▲</span>],
    ['Tripped / fault (hatched)', <span key="f" className="text-fault">✕</span>],
    ['Comms lost / unknown (dashed)', <span key="u" className="text-comms">?</span>],
    ['Selected', <span key="sel" className="text-select">▢</span>],
    ['Energized (solid yellow)', <span key="e" className="text-energized">━</span>],
    ['De-energized (dashed)', <span key="d" className="text-stop">┅</span>],
    ['Flow (moving blue dashes)', <span key="fl" className="text-flow">➔</span>],
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted" aria-label="Legend">
      {items.map(([l, i]) => (
        <li key={l} className="flex items-center gap-1">
          {i} {l}
        </li>
      ))}
    </ul>
  );
}
