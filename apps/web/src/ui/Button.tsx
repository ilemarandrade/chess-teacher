import type { ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router'

type Variant = 'primary' | 'secondary' | 'danger'
type Size = 'md' | 'sm'

const BASE =
  'inline-flex items-center justify-center gap-2 min-h-11 border-[3px] border-ink font-sans font-bold cursor-pointer no-underline ' +
  'transition-transform active:translate-x-0.5 active:translate-y-0.5 ' +
  'focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-tan ' +
  'disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brown text-cream shadow-btn',
  secondary: 'bg-paper text-ink shadow-btn',
  danger: 'bg-ink text-paper shadow-btn',
}

const SIZES: Record<Size, string> = {
  md: 'px-5 py-2 text-base',
  sm: 'px-3 py-1 text-sm',
}

const classes = (variant: Variant, size: Size, extra?: string) =>
  [BASE, VARIANTS[variant], SIZES[size], extra].filter(Boolean).join(' ')

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }

export function Button({ variant = 'primary', size = 'md', type = 'button', className, ...rest }: ButtonProps) {
  return <button type={type} className={classes(variant, size, className)} {...rest} />
}

type LinkButtonProps = LinkProps & { variant?: Variant; size?: Size }

export function LinkButton({ variant = 'primary', size = 'md', className, ...rest }: LinkButtonProps) {
  return <Link className={classes(variant, size, className)} {...rest} />
}
