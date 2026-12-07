import type { Measurement } from '@/types/contracts';
import { TAG_DEFS } from '@sim/plant/tags';

export const TAG_META = Object.fromEntries(TAG_DEFS.map((t) => [t.tag, t]));

export function fmtNum(v: number, precision = 1): string {
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString('en-US', { minimumFractionDigits: precision, maximumFractionDigits: precision });
}

export function fmtMeasurement(m: Measurement | undefined, precision?: number): string {
  if (!m) return '—';
  if (typeof m.value === 'boolean') return m.value ? 'ON' : 'OFF';
  return fmtNum(m.value, precision ?? TAG_META[m.tag]?.precision ?? 1);
}

/** Simulation seconds as hh:mm:ss on the simulation clock (base 06:00). */
export function fmtSimTime(t: number): string {
  const total = Math.floor(t) + 6 * 3600;
  const h = Math.floor(total / 3600) % 24;
  const m = Math.floor(total / 60) % 60;
  const s = total % 60;
  const day = Math.floor(total / 86400);
  const hms = [h, m, s].map((x) => String(x).padStart(2, '0')).join(':');
  return day > 0 ? `D${day + 1} ${hms}` : hms;
}

export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${m} min` : m ? `${m} min ${s % 60} s` : `${s} s`;
}

export function downloadText(filename: string, text: string, mime = 'text/plain') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
