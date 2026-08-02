import Link from 'next/link'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md'

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-md font-sans font-semibold ' +
  'transition-[transform,background-color,border-color,color,box-shadow] duration-150 ' +
  'ease-[cubic-bezier(0.22,1,0.36,1)] active:translate-y-px ' +
  'disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap'

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-burgundy text-white shadow-[0_1px_2px_rgb(84_0_22/0.2)] ' +
    'hover:bg-burgundy-deep hover:shadow-[0_4px_14px_-4px_rgb(84_0_22/0.45)]',
  secondary:
    'bg-surface text-ink border border-line-strong ' +
    'hover:border-gold hover:bg-gold-soft/40',
  ghost: 'text-ink-muted hover:text-burgundy hover:bg-surface-sunk',
  danger:
    'bg-status-revision text-white hover:brightness-95 ' +
    'shadow-[0_1px_2px_rgb(181_80_46/0.25)]',
}

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-[0.8125rem]',
  md: 'h-11 px-5 text-[0.9375rem]',
}

type ButtonProps = ComponentProps<'button'> & {
  variant?: Variant
  size?: Size
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(BASE, VARIANTS[variant], SIZES[size], className)}
      {...props}
    />
  )
}

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: Variant
  size?: Size
}

export function ButtonLink({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      className={cn(BASE, VARIANTS[variant], SIZES[size], className)}
      {...props}
    />
  )
}
