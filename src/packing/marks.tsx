import type { ReactNode } from 'react'

const paths: Record<string, ReactNode> = {
  packing: <path d="m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10m-5-17 9 5" />,
  machine: (
    <>
      <path d="M3 4h18v15H3zM6 7h8v7H6zM5 19v2m14-2v2m-2-8h1" />
      <circle cx="17.5" cy="8" r="1" />
    </>
  ),
  slide: <path d="M3 12h18m-5-5 5 5-5 5M8 7l-5 5 5 5" />,
  trash: <path d="M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7" />,
  lab: (
    <>
      <path d="M3 16v-6l6-6 4 4-6 6v3m14-1v-6l-6-6-3 3m6 11v-4l-3-3M2 21h7m6 0h7" />
    </>
  ),
  camera: (
    <>
      <path d="M3 7h12v11H3zM15 10l6-3v11l-6-3z" />
    </>
  ),
  layers: (
    <>
      <path d="m2 8 10-5 10 5-10 5zm1 5 9 5 9-5m-18 5 9 4 9-4" />
    </>
  ),
  play: <path d="m7 4 13 8-13 8z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <path d="M6 4h4v16H6zm8 0h4v16h-4z" fill="currentColor" stroke="none" />
    </>
  ),
  stop: <rect x="5" y="5" width="14" height="14" rx="1" fill="currentColor" stroke="none" />,
  record: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
    </>
  ),
  rotate: (
    <>
      <path d="M4 10a8 8 0 1 1 2 8M4 4v6h6" />
    </>
  ),
  grip: (
    <>
      <path d="M6 4v8l4 4m8-12v8l-4 4M9 21h6m-3 0v-5" />
    </>
  ),
  pointer: (
    <>
      <path d="m5 3 14 10-7 1-3 7z" />
    </>
  ),
  seek: (
    <>
      <path d="M4 5v14m15-14-10 7 10 7z" />
    </>
  ),
  sliders: (
    <>
      <path d="M3 7h6m5 0h7M3 17h11m5 0h2" />
      <circle cx="11" cy="7" r="2" />
      <circle cx="16" cy="17" r="2" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6v6l4 2" />
    </>
  ),
}
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {paths[name]}
    </svg>
  )
}
