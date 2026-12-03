interface Props {
  total: number
  filled: number
  current?: number
  label: string
}

const CELL: Record<string, string> = {
  filled: 'bg-ink',
  current: 'bg-tan',
  empty: 'bg-paper',
}

// Progress bar made of discrete cells; `current` is the index of the cell in progress.
export function Segmented({ total, filled, current, label }: Props) {
  return (
    <div role="img" aria-label={label} className="flex gap-1">
      {Array.from({ length: total }, (_, i) => {
        const state = i === current ? 'current' : i < filled ? 'filled' : 'empty'
        return <span key={i} data-state={state} className={`h-3 flex-1 border-2 border-ink ${CELL[state]}`} />
      })}
    </div>
  )
}
