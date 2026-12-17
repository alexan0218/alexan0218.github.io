import type { SVGProps } from 'react';

/** Line glyphs on a 24×24 grid, drawn with currentColor. */
const GLYPHS = {
  about: <><circle cx="12" cy="8.5" r="3.6" /><path d="M4.5 20c1.3-3.6 4.2-5.4 7.5-5.4s6.2 1.8 7.5 5.4" /></>,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2.2" /><circle cx="9" cy="17" r="2.2" /></>,
  terminal: <><rect x="3" y="4.5" width="18" height="15" rx="3" /><path d="M7 10l3 2.5L7 15M12.5 15.5H17" /></>,
  timemachine: <><path d="M4.6 9A8 8 0 1 1 4 12" /><path d="M4 5v4h4" /><path d="M12 8v4.5l3 2" /></>,
  levels: <><path d="M3.5 7.5h17M3.5 16h17" strokeOpacity=".5" /><path d="M4.5 19l4.5-6.5 3.5 3L19.5 5" /></>,
  tomato: <><path d="M12 7.2c-4.6 0-8 2.9-8 6.6 0 3.7 3.4 6.4 8 6.4s8-2.7 8-6.4c0-3.7-3.4-6.6-8-6.6z" /><path d="M12 7.2V4M12 7.2l-3.2-1.6M12 7.2l3.2-1.6M12 7.2l-2 2.3M12 7.2l2 2.3" /></>,
  roadmap: <><circle cx="6" cy="5.5" r="2.2" /><circle cx="18" cy="12" r="2.2" /><circle cx="6" cy="18.5" r="2.2" /><path d="M8.2 5.5H13a3 3 0 0 1 3 3v1.3M15.8 14.2v1.3a3 3 0 0 1-3 3H8.2" /></>,
  cards: <><rect x="3.5" y="7.5" width="13" height="13" rx="2.5" /><path d="M7.5 7.5V6a2.5 2.5 0 0 1 2.5-2.5h8A2.5 2.5 0 0 1 20.5 6v8a2.5 2.5 0 0 1-2.5 2.5h-1.5" /><path d="M7 12.5h6M7 16h4" /></>,
  design: <><rect x="3.5" y="3.5" width="7" height="6" rx="1.5" /><rect x="13.5" y="14.5" width="7" height="6" rx="1.5" /><rect x="3.5" y="14.5" width="7" height="6" rx="1.5" /><path d="M7 9.5v5M10.5 17.5h3M10.5 6.5H17a1.5 1.5 0 0 1 1.5 1.5v6.5" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  unlock: <><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 7.7-1.5" /></>,
  face: <><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><path d="M9 9.5v1M15 9.5v1M12 9.5v3.5h-1M9.5 16c1.5 1 3.5 1 5 0" /></>,
  back: <path d="M14.5 6l-6 6 6 6" />,
  forward: <path d="M9.5 6l6 6-6 6" />,
  reload: <><path d="M19 12a7 7 0 1 1-2.1-5" /><path d="M19 4.5V8h-3.5" /></>,
  close: <path d="M7 7l10 10M17 7L7 17" />,
  code: <path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5" />,
  doc: <><path d="M6 3.5h8l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20z" /><path d="M14 3.5V8h4M9 12.5h6M9 16h6" /></>,
  play: <path d="M8 5.5v13l10.5-6.5z" />,
  pause: <path d="M8.5 5.5v13M15.5 5.5v13" />,
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="2" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  shelf: <><path d="M3 20h18M3 13h18" /><rect x="5" y="6" width="4" height="7" rx="1.5" /><rect x="11" y="8" width="4" height="5" rx="1.5" /><rect x="6" y="15" width="4" height="5" rx="1.5" /><rect x="13" y="14" width="4" height="6" rx="1.5" /></>,
  tilt: <><rect x="7" y="3" width="10" height="18" rx="2.5" transform="rotate(-14 12 12)" /><path d="M3 9c0-2 1-3.5 2.5-4.5M21 15c0 2-1 3.5-2.5 4.5" /></>,
  trash: <><path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7" /><path d="M10 11v6M14 11v6" /></>,
  list: <path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.3 3.6 5.2 3.6 8.5s-1.1 6.2-3.6 8.5c-2.5-2.3-3.6-5.2-3.6-8.5s1.1-6.2 3.6-8.5z" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  dot: <circle cx="12" cy="12" r="3" />,
} as const;

export type IconName = keyof typeof GLYPHS;

export function Icon({
  name,
  size = 24,
  weight = 1.7,
  ...rest
}: { name: IconName; size?: number; weight?: number } & Omit<SVGProps<SVGSVGElement>, 'stroke'>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {GLYPHS[name]}
    </svg>
  );
}
