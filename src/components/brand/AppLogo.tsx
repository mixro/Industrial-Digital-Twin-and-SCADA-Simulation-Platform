import { useId } from 'react';

/*
 * Northfield Smart Plant app mark: a plant above its digital twin, drawn as a striped
 * reflection, on a continuous-corner (squircle) tile. Same artwork as public/icons/icon.svg.
 */
const TILE =
  'M1024 512L1023 705L1021 766L1017 810L1011 845L1004 875L995 900L985 922L972 941L958 958L941 972L922 985L900 995L875 1004L845 1011L810 1017L766 1021L705 1023L512 1024L319 1023L258 1021L214 1017L179 1011L149 1004L124 995L102 985L83 972L66 958L52 941L39 922L29 900L20 875L13 845L7 810L3 766L1 705L0 512L1 319L3 258L7 214L13 179L20 149L29 124L39 102L52 83L66 66L83 52L102 39L124 29L149 20L179 13L214 7L258 3L319 1L512 0L705 1L766 3L810 7L845 13L875 20L900 29L922 39L941 52L958 66L972 83L985 102L995 124L1004 149L1011 179L1017 214L1021 258L1023 319Z';
const PLANT = 'M232 548V400L372 320V400L512 320V400L652 320V220H732V548Z';
const TWIN = 'M232 584.0V675.8L372 725.4V675.8L512 725.4V675.8L652 725.4V787.4H732V584.0Z';

export function AppLogo({ size = 28, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 1024 1024" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2AA8FF" />
          <stop offset="1" stopColor="#3C3FD8" />
        </linearGradient>
        <linearGradient id={`${id}shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={0.22} />
          <stop offset="0.5" stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <clipPath id={`${id}twin`}>
          <path d={TWIN} />
        </clipPath>
      </defs>
      <path d={TILE} fill={`url(#${id}bg)`} />
      <path d={TILE} fill={`url(#${id}shine)`} />
      <g transform="translate(512 512) scale(0.98) translate(-482 -504)">
        <path d={PLANT} fill="#fff" />
        <g clipPath={`url(#${id}twin)`} fill="#fff">
          <rect x="200" y="584" width="560" height="16" fillOpacity={0.62} />
          <rect x="200" y="612" width="560" height="16" fillOpacity={0.57} />
          <rect x="200" y="640" width="560" height="16" fillOpacity={0.52} />
          <rect x="200" y="668" width="560" height="16" fillOpacity={0.47} />
          <rect x="200" y="696" width="560" height="16" fillOpacity={0.42} />
          <rect x="200" y="724" width="560" height="16" fillOpacity={0.37} />
          <rect x="200" y="752" width="560" height="16" fillOpacity={0.32} />
          <rect x="200" y="780" width="560" height="16" fillOpacity={0.27} />
        </g>
      </g>
    </svg>
  );
}
