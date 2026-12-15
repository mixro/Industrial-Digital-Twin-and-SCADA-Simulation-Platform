import { useSyncExternalStore } from 'react';

/** Colour theme. "system" follows the phone or computer's light/dark setting. */
export type ThemePref = 'system' | 'dark' | 'light';
export type Theme = 'dark' | 'light';

const KEY = 'scada.theme';
/** Browser/status bar colour per theme (matches --color-chrome). */
export const CHROME_COLOR: Record<Theme, string> = { dark: '#10161e', light: '#ffffff' };

const media =
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
const listeners = new Set<() => void>();

function readPref(): ThemePref {
  const v = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
  return v === 'dark' || v === 'light' || v === 'system' ? v : 'system';
}

let pref: ThemePref = readPref();

export const resolveTheme = (p: ThemePref): Theme => (p === 'system' ? (media?.matches ? 'light' : 'dark') : p);

/** Put the theme on <html> and on the browser/status bar colour. */
export function applyTheme() {
  const theme = resolveTheme(pref);
  const root = document.documentElement;
  root.classList.toggle('light', theme === 'light');
  root.style.colorScheme = theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', CHROME_COLOR[theme]));
}

export function setThemePref(p: ThemePref) {
  pref = p;
  localStorage.setItem(KEY, p);
  applyTheme();
  listeners.forEach((l) => l());
}

media?.addEventListener('change', () => {
  if (pref !== 'system') return;
  applyTheme();
  listeners.forEach((l) => l());
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useThemePref = () => useSyncExternalStore(subscribe, () => pref);
export const useTheme = (): Theme => useSyncExternalStore(subscribe, () => resolveTheme(pref));
