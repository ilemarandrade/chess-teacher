import type { ReactNode } from 'react'

// Inline SVGs copied from the design canvas (square caps, miter joins, currentColor).
interface IconProps {
  size?: number
  className?: string
}

function make(defaultSize: number, strokeWidth: number, children: ReactNode) {
  return function Icon({ size = defaultSize, className }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
        aria-hidden="true"
        className={['flex-none', className].filter(Boolean).join(' ')}
      >
        {children}
      </svg>
    )
  }
}

export const IconArrowRight = make(
  18,
  3,
  <>
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="12 5 19 12 12 19" />
  </>,
)

export const IconArrowLeft = make(
  18,
  3,
  <>
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </>,
)

export const IconCheck = make(22, 3.5, <polyline points="20 6 9 17 4 12" />)

export const IconLock = make(
  20,
  3,
  <>
    <rect x="5" y="11" width="14" height="10" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </>,
)

export const IconGlobe = make(
  18,
  2.5,
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </>,
)

export const IconHelp = make(
  18,
  2.5,
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7" />
    <line x1="12" y1="17" x2="12" y2="17.01" />
  </>,
)

export const IconClock = make(
  15,
  3,
  <>
    <circle cx="12" cy="12" r="9" />
    <polyline points="12 7 12 12 15 14" />
  </>,
)

export const IconMic = make(
  20,
  2.5,
  <>
    <rect x="9" y="3" width="6" height="12" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </>,
)

// The canvas has no muted-microphone glyph: the mic plus a diagonal slash, same stroke language.
export const IconMicOff = make(
  20,
  2.5,
  <>
    <rect x="9" y="3" width="6" height="12" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    <line x1="4" y1="4" x2="20" y2="20" />
  </>,
)

export const IconBoard = make(
  20,
  2.5,
  <>
    <rect x="3" y="3" width="18" height="18" />
    <path d="M3 12h18M12 3v18" />
  </>,
)

// Hang-up handset.
export const IconPhone = make(20, 2.5, <path d="M3 14c5-5 13-5 18 0l-2.5 3.5-3.5-2V13a10 10 0 0 0-6 0v2.5l-3.5 2z" />)

// Static voice bars (the canvas draws them as `.vb` blocks; heights scaled from the call-only board).
const BARS: number[] = [7, 16, 12, 20, 10, 16, 6]
export const IconWave = make(
  24,
  0,
  <g fill="currentColor" stroke="none">
    {BARS.map((h, i) => (
      <rect key={i} x={1.5 + i * 3.3} y={12 - h / 2} width="2" height={h} />
    ))}
  </g>,
)
