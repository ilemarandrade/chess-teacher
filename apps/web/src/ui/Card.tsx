import type { HTMLAttributes } from 'react'

type Props = HTMLAttributes<HTMLElement> & { as?: 'section' | 'div' | 'article' }

export function Card({ as: Tag = 'div', className, ...rest }: Props) {
  return <Tag className={['bg-paper border-[3px] border-ink shadow-card p-5', className].filter(Boolean).join(' ')} {...rest} />
}
