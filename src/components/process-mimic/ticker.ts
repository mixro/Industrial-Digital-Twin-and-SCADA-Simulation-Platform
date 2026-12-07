/**
 * One shared requestAnimationFrame loop for all continuous motion (rotation, flow, products).
 * Subscribers mutate DOM attributes directly through refs, so 60 FPS motion never re-renders React.
 * Pauses automatically when the tab is hidden and respects reduced-motion settings.
 */
type Fn = (dtSeconds: number, now: number) => void;
const subs = new Set<Fn>();
let raf = 0;
let last = 0;

export function reducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  return document.documentElement.classList.contains('reduce-motion') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function loop(now: number) {
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  if (!document.hidden) for (const f of subs) f(dt, now);
  raf = requestAnimationFrame(loop);
}

export function subscribeFrame(f: Fn): () => void {
  subs.add(f);
  if (!raf && typeof requestAnimationFrame !== 'undefined') {
    last = 0;
    raf = requestAnimationFrame(loop);
  }
  return () => {
    subs.delete(f);
    if (!subs.size && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
}
