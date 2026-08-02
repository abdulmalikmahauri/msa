'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { requestPasswordResetAction, type ActionState } from '../actions'
import { Button } from '@/components/ui/button'
import {
  Field,
  FormError,
  FormSuccess,
  TextInput,
} from '@/components/ui/field'

const INITIAL: ActionState = {}

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {pending ? 'Отправляем…' : 'Прислать ссылку'}
    </Button>
  )
}

export function ForgotForm() {
  const [state, formAction] = useActionState(
    requestPasswordResetAction,
    INITIAL,
  )

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormError>{state.error}</FormError>
      <FormSuccess>{state.success}</FormSuccess>

      {!state.success && (
        <>
          <Field label="Email" required>
            {(aria) => (
              <TextInput
                {...aria}
                name="email"
                type="email"
                autoComplete="username"
                inputMode="email"
                autoFocus
                required
              />
            )}
          </Field>
          <SubmitButton />
        </>
      )}

      <Link
        href="/login"
        className="self-center text-[0.8125rem] font-semibold text-ink-muted underline decoration-gold underline-offset-4 transition-colors hover:text-burgundy"
      >
        Вернуться ко входу
      </Link>
    </form>
  )
}
