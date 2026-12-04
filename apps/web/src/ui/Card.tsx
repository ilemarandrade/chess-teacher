import type { HTMLAttributes } from 'react'

type Props = HTMLAttributes<HTMLElement> & { as?: 'section' | 'div' | 'article' }

// Canvas `.card`: no padding of its own, callers add it.
export function Card({ as: Tag = 'div', className, ...rest }: Props) {
  return <Tag className={['bg-paper border-[3px] border-ink shadow-card', className].filter(Boolean).join(' ')} {...rest} />
}
