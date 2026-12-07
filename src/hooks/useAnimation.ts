import { useEffect, useRef, type RefObject } from 'react';
import { reducedMotion, subscribeFrame } from '@/components/process-mimic/ticker';

/**
 * Rotate an SVG group in proportion to a normalized speed (0..1 of rated).
 * `revsAtRated` is the visual rotation rate in rev/s at rated speed (not the real shaft speed).
 */
export function useSpin(ref: RefObject<SVGGElement | null>, speedNorm: number, revsAtRated = 2) {
  const speed = useRef(speedNorm);
  speed.current = speedNorm;
  useEffect(() => {
    let angle = 0;
    return subscribeFrame((dt) => {
      if (!ref.current || reducedMotion()) return;
      angle = (angle + speed.current * revsAtRated * 360 * dt) % 360;
      ref.current.setAttribute('transform', `rotate(${angle.toFixed(1)})`);
    });
  }, [ref, revsAtRated]);
}

/** Move a dashed stroke along a path in proportion to normalized flow (0..1). */
export function useFlowDash(ref: RefObject<SVGPathElement | SVGLineElement | null>, flowNorm: number, pxPerSecond = 40) {
  const flow = useRef(flowNorm);
  flow.current = flowNorm;
  useEffect(() => {
    let offset = 0;
    return subscribeFrame((dt) => {
      if (!ref.current || reducedMotion()) return;
      offset = (offset - flow.current * pxPerSecond * dt) % 1000;
      ref.current.setAttribute('stroke-dashoffset', offset.toFixed(1));
    });
  }, [ref, pxPerSecond]);
}
