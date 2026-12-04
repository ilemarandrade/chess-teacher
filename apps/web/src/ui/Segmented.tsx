interface Props {
  total: number
  filled: number
  current?: number
  label: string
}

type CellState = 'filled' | 'current' | 'empty'

const CELL: Record<CellState, string> = {
  filled: 'bg-ink',
  current: 'bg-tan',
  empty: 'bg-paper',
}

// Canvas `.seg`: progress bar of discrete cells; `current` is the index of the cell in progress.
export function Segmented({ total, filled, current, label }: Props) {
  return (
    <div role="img" aria-label={label} className="flex gap-1.5">
      {Array.from({ length: total }, (_, i) => {
        const state: CellState = i === current ? 'current' : i < filled ? 'filled' : 'empty'
        return <span key={i} data-state={state} className={`h-3.5 flex-1 border-[3px] border-ink ${CELL[state]}`} />
      })}
    </div>
  )
}
