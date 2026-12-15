/**
 * Visual state language (requirements 5.3). Colour is never the only cue:
 * every state also has a label and an icon glyph, and faults get a hatch pattern.
 */
export type VisualKind = 'running' | 'stopped' | 'transition' | 'warning' | 'fault' | 'unknown' | 'info';

export interface StateVisual {
  kind: VisualKind;
  color: string;
  /** Theme-aware CSS colour for HTML text and borders (SVG uses `color`). */
  css: string;
  glyph: string;
  label: string;
}

const C = {
  running: '#22c55e',
  stopped: '#8b97a6',
  transition: '#4ade80',
  warning: '#f59e0b',
  fault: '#ef4444',
  unknown: '#d946ef',
  info: '#7cc4ff',
};
const CSS: Record<VisualKind, string> = {
  running: 'var(--color-run)',
  stopped: 'var(--color-stop)',
  transition: 'var(--color-transition)',
  warning: 'var(--color-warn)',
  fault: 'var(--color-fault)',
  unknown: 'var(--color-comms)',
  info: 'var(--color-link)',
};
const G: Record<VisualKind, string> = { running: '●', stopped: '○', transition: '◐', warning: '▲', fault: '✕', unknown: '?', info: '■' };

const MAP: Record<string, VisualKind> = {
  RUNNING: 'running',
  ENERGIZED: 'running',
  AVAILABLE: 'running',
  CLOSED: 'running',
  OPEN: 'running',
  SORTING: 'running',
  AUTO: 'running',
  RUN: 'running',
  READY: 'stopped',
  NORMAL: 'running',
  ON: 'running',
  HEATING: 'running',
  UTILITY: 'running',
  STANDBY: 'stopped',
  GENERATOR: 'warning',
  CRANKING: 'transition',
  RAMPING: 'transition',
  COOLDOWN: 'transition',
  'LOCKED OUT': 'fault',
  'HIGH-HIGH': 'fault',
  STARTING: 'transition',
  STOPPING: 'transition',
  STOPPED: 'stopped',
  OFF: 'stopped',
  BYPASS: 'stopped',
  MANUAL: 'info',
  'DE-ENERGIZED': 'stopped',
  LOW: 'warning',
  HIGH: 'warning',
  HOLD: 'warning',
  TRIPPED: 'fault',
  FAULTED: 'fault',
  FAILED: 'fault',
  JAMMED: 'fault',
  'E-STOP': 'fault',
  'DRY RUN': 'fault',
  UNAVAILABLE: 'unknown',
  'NO SUPPLY': 'unknown',
  'COMMS LOST': 'unknown',
};

export function stateVisual(state: string | undefined, opts: { breaker?: boolean } = {}): StateVisual {
  if (!state) return { kind: 'unknown', color: C.unknown, css: CSS.unknown, glyph: G.unknown, label: 'UNKNOWN' };
  let kind = MAP[state] ?? 'info';
  // For a breaker, OPEN means de-energized downstream.
  if (opts.breaker && state === 'OPEN') kind = 'stopped';
  return { kind, color: C[kind], css: CSS[kind], glyph: G[kind], label: state };
}

export const PRIORITY_COLOR = { Critical: '#ff5c5c', High: '#ff8a3d', Medium: '#f5c542', Low: '#7cc4ff' } as const;
/** Theme-aware priority colours for HTML text. */
export const PRIORITY_CSS = { Critical: 'var(--color-crit)', High: 'var(--color-high)', Medium: 'var(--color-med)', Low: 'var(--color-low)' } as const;
export const PRIORITY_GLYPH = { Critical: '◆', High: '▲', Medium: '■', Low: '●' } as const;
