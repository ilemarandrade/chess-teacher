import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'danger'
type Size = 'md' | 'sm'

const BASE =
  'inline-flex items-center justify-center font-sans cursor-pointer no-underline border-[3px] border-ink ' +
  'focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan ' +
  'disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:translate-x-0 disabled:hover:translate-y-0'

// primary = canvas `.btn`, secondary = `.btn.s`, danger = the lesson's hang-up control (`.ctl.end`).
const VARIANTS: Record<Variant, string> = {
  primary:
    'text-cream bg-ink shadow-[5px_5px_0_#B58863] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[7px_7px_0_#B58863]',
  secondary:
    'text-ink bg-paper shadow-[5px_5px_0_#1A1512] hover:bg-cream hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[7px_7px_0_#1A1512]',
  danger: 'text-cream bg-brown shadow-[4px_4px_0_#1A1512] hover:bg-ink',
}

const SIZES: Record<Size, string> = {
  md: 'gap-2.5 min-h-[52px] px-6 py-3 text-[17px] font-bold',
  sm: 'gap-2.5 min-h-11 px-4 py-2 text-[15px] font-bold',
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  icon?: ReactNode // rendered after the label
}

export function Button({ variant = 'primary', size = 'md', type = 'button', className, icon, children, ...rest }: ButtonProps) {
  const cls = [BASE, VARIANTS[variant], SIZES[size], className].filter(Boolean).join(' ')
  return (
    <button type={type} className={cls} {...rest}>
      {children}
      {icon}
    </button>
  )
}
