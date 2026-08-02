'use client'

import type { ComponentProps, ReactNode } from 'react'
import { useId } from 'react'
import { cn } from '@/lib/cn'

const CONTROL =
  'w-full rounded-md border bg-surface px-3.5 py-2.5 text-[0.9375rem] text-ink ' +
  'placeholder:text-ink-faint transition-colors duration-150 ' +
  'border-field hover:border-gold-deep ' +
  'focus:border-gold-deep focus:outline-none ' +
  'disabled:bg-surface-sunk disabled:text-ink-muted'

const CONTROL_INVALID = 'border-status-revision hover:border-status-revision'

type FieldShellProps = {
  label: string
  hint?: string
  error?: string
  required?: boolean
  children: (props: {
    id: string
    'aria-describedby': string | undefined
    'aria-invalid': boolean | undefined
    'aria-required': boolean | undefined
  }) => ReactNode
}

/**
 * Обёртка поля: подпись, подсказка и ошибка связаны с контролом через
 * aria-describedby, поэтому скринридер прочитает их вместе с полем.
 */
export function Field({
  label,
  hint,
  error,
  required,
  children,
}: FieldShellProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-[0.8125rem] font-semibold text-ink-muted"
      >
        {label}
        {required && <span className="ml-1 text-status-revision">*</span>}
      </label>

      {children({
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        // Иначе звёздочка остаётся чисто визуальной: поле выглядит
        // обязательным, но скринридер об этом не сообщает
        'aria-required': required ? true : undefined,
      })}

      {error && (
        <p id={errorId} className="text-[0.8125rem] text-status-revision">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="text-[0.8125rem] text-ink-faint">
          {hint}
        </p>
      )}
    </div>
  )
}

type TextInputProps = ComponentProps<'input'> & { invalid?: boolean }

export function TextInput({ className, invalid, ...props }: TextInputProps) {
  return (
    <input
      className={cn(CONTROL, invalid && CONTROL_INVALID, className)}
      {...props}
    />
  )
}

type TextAreaProps = ComponentProps<'textarea'> & { invalid?: boolean }

export function TextArea({ className, invalid, ...props }: TextAreaProps) {
  return (
    <textarea
      className={cn(CONTROL, 'min-h-32 resize-y leading-relaxed', invalid && CONTROL_INVALID, className)}
      {...props}
    />
  )
}

type SelectProps = ComponentProps<'select'> & { invalid?: boolean }

export function Select({ className, invalid, ...props }: SelectProps) {
  return (
    <select
      className={cn(CONTROL, 'cursor-pointer pr-9', invalid && CONTROL_INVALID, className)}
      {...props}
    />
  )
}

/** Сообщение об ошибке формы целиком — над кнопкой отправки. */
export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p
      role="alert"
      className="rounded-md border border-status-revision/25 bg-status-revision-bg px-3.5 py-2.5 text-[0.875rem] text-status-revision"
    >
      {children}
    </p>
  )
}

export function FormSuccess({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p
      role="status"
      className="rounded-md border border-status-approved/25 bg-status-approved-bg px-3.5 py-2.5 text-[0.875rem] text-status-approved"
    >
      {children}
    </p>
  )
}
