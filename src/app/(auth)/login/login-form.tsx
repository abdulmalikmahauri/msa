'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { loginAction, type ActionState } from '../actions'
import { Button } from '@/components/ui/button'
import { Field, FormError, TextInput } from '@/components/ui/field'

const INITIAL: ActionState = {}

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {pending ? 'Проверяем…' : 'Войти'}
    </Button>
  )
}

export function LoginForm() {
  const [state, formAction] = useActionState(loginAction, INITIAL)

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormError>{state.error}</FormError>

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
            invalid={Boolean(state.error)}
          />
        )}
      </Field>

      <Field label="Пароль" required>
        {(aria) => (
          <TextInput
            {...aria}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            invalid={Boolean(state.error)}
          />
        )}
      </Field>

      <SubmitButton />

      <Link
        href="/forgot"
        className="self-center text-[0.8125rem] font-semibold text-ink-muted underline decoration-gold underline-offset-4 transition-colors hover:text-burgundy"
      >
        Забыли пароль?
      </Link>
    </form>
  )
}
