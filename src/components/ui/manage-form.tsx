'use client'

import { useActionState, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from './button'
import { FormError, FormSuccess } from './field'

type State = { error?: string; success?: string }

const INITIAL: State = {}

function SubmitButton({
  label,
  pendingLabel,
  variant,
  size,
}: {
  label: string
  pendingLabel: string
  variant?: 'primary' | 'secondary' | 'danger'
  size?: 'sm' | 'md'
}) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending} variant={variant} size={size}>
      {pending ? pendingLabel : label}
    </Button>
  )
}

/**
 * Обёртка для форм админки: состояние экшена, вывод ошибки и успеха, кнопка с
 * состоянием отправки. В конструкторе курса таких форм два десятка, и без
 * общей обёртки каждая тащила бы одинаковые двадцать строк.
 */
export function ManageForm({
  action,
  children,
  submitLabel,
  pendingLabel = 'Сохраняем…',
  variant,
  size = 'sm',
  footer,
}: {
  action: (state: State, formData: FormData) => Promise<State>
  children: ReactNode
  submitLabel: string
  pendingLabel?: string
  variant?: 'primary' | 'secondary' | 'danger'
  size?: 'sm' | 'md'
  footer?: ReactNode
}) {
  const [state, formAction] = useActionState(action, INITIAL)

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <FormError>{state.error}</FormError>
      <FormSuccess>{state.success}</FormSuccess>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton
          label={submitLabel}
          pendingLabel={pendingLabel}
          variant={variant}
          size={size}
        />
        {footer}
      </div>
    </form>
  )
}

/**
 * Кнопка удаления с подтверждением. Экшен принимает FormData и ничего не
 * возвращает, поэтому useActionState здесь не нужен.
 */
export function DeleteButton({
  action,
  hidden,
  label = 'Удалить',
  confirmText,
}: {
  action: (formData: FormData) => Promise<void>
  hidden: Record<string, string>
  label?: string
  confirmText: string
}) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(confirmText)) event.preventDefault()
      }}
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        className="rounded px-2 py-1 text-[0.75rem] font-semibold text-ink-faint transition-colors hover:bg-status-revision-bg hover:text-status-revision"
      >
        {label}
      </button>
    </form>
  )
}

/** Чекбокс с подписью и пояснением — в настройках их много. */
export function CheckboxField({
  name,
  label,
  description,
  defaultChecked,
}: {
  name: string
  label: string
  description?: string
  defaultChecked?: boolean
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="mt-0.5 size-4 shrink-0 accent-[#540016]"
      />
      <span>
        <span className="block text-[0.875rem] font-medium text-ink">
          {label}
        </span>
        {description && (
          <span className="mt-0.5 block text-[0.75rem] leading-snug text-ink-muted">
            {description}
          </span>
        )}
      </span>
    </label>
  )
}
