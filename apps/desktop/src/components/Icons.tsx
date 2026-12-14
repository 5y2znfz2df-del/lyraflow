import type { SVGProps } from 'react';

/** 统一线性图标（1.6px 描边，24 网格），避免引入图标库依赖。 */

const PATHS: Record<string, React.ReactNode> = {
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="7" y="5.5" width="3.2" height="13" rx="1.2" fill="currentColor" stroke="none" />
      <rect x="13.8" y="5.5" width="3.2" height="13" rx="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  prev: (
    <>
      <path d="M6.5 6v12" />
      <path d="M19 6.8v10.4L9.2 12z" fill="currentColor" stroke="none" />
    </>
  ),
  next: (
    <>
      <path d="M17.5 6v12" />
      <path d="M5 6.8v10.4L14.8 12z" fill="currentColor" stroke="none" />
    </>
  ),
  shuffle: (
    <>
      <path d="M4 7h3.2c1.6 0 3 1 3.9 2.4l3.8 5.2c.9 1.4 2.3 2.4 3.9 2.4H20" />
      <path d="M4 17h3.2c1.6 0 3-1 3.9-2.4l3.8-5.2c.9-1.4 2.3-2.4 3.9-2.4H20" />
      <path d="M17.6 4.4 20 6.9l-2.4 2.5M17.6 14.1 20 16.6l-2.4 2.5" />
    </>
  ),
  repeat: (
    <>
      <path d="M5 9.5A3.5 3.5 0 0 1 8.5 6H18" />
      <path d="M15.5 3.5 18 6l-2.5 2.5" />
      <path d="M19 14.5a3.5 3.5 0 0 1-3.5 3.5H6" />
      <path d="M8.5 20.5 6 18l2.5-2.5" />
    </>
  ),
  volume: (
    <>
      <path d="M4 9.5h3L12 5.5v13l-5-4H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6" />
      <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9.5h3L12 5.5v13l-5-4H4z" />
      <path d="m16 9.5 5 5M21 9.5l-5 5" />
    </>
  ),
  queue: (
    <>
      <path d="M4 6.5h11M4 12h11M4 17.5h7" />
      <path d="M17.5 13.5v6l4.5-3z" fill="currentColor" stroke="none" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h9M17 7h3M4 17h4M12 17h8" />
      <circle cx="15" cy="7" r="2.2" />
      <circle cx="10" cy="17" r="2.2" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.2" />
      <path d="m16 16 4 4" />
    </>
  ),
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  disc: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <circle cx="12" cy="12" r="2.2" />
    </>
  ),
  heart: <path d="M12 19.5s-7-4.3-7-9.2A4 4 0 0 1 12 7.6a4 4 0 0 1 7 2.7c0 4.9-7 9.2-7 9.2z" />,
  cloud: (
    <>
      <path d="M7.5 18a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.5 1.6A3.8 3.8 0 0 1 17.8 18z" />
    </>
  ),
  text: (
    <>
      <path d="M5 7h14M5 12h9M5 17h12" />
    </>
  ),
  sparkle: (
    <>
      <path d="M12 4.5 13.6 10l5.4 1.6-5.4 1.6L12 18.7l-1.6-5.5L5 11.6l5.4-1.6z" />
    </>
  ),
  plus: <path d="M12 5.5v13M5.5 12h13" />,
  info: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 10.8v5.4M12 7.8v.2" />
    </>
  ),
  fullscreen: (
    <>
      <path d="M5 9V5h4M19 9V5h-4M5 15v4h4M19 15v4h-4" />
    </>
  ),
  layers: (
    <>
      <path d="m12 4 8 4.5-8 4.5-8-4.5z" />
      <path d="m4 12.5 8 4.5 8-4.5" />
      <path d="m4 16.5 8 4.5 8-4.5" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
