'use client'

import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { acceptInviteAction, type ActionState } from '../../actions'
import { Button } from '@/components/ui/button'
import { Field, FormError, TextInput } from '@/components/ui/field'
import { MIN_PASSWORD_LENGTH } from '@/lib/domain/constants'

const INITIAL: ActionState = {}

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {pending ? 'Сохраняем…' : 'Задать пароль и начать'}
    </Button>
  )
}

export function InviteForm({ token }: { token: string }) {
  const [state, formAction] = useActionState(acceptInviteAction, INITIAL)

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />

      <FormError>{state.error}</FormError>

      <Field
        label="Пароль"
        hint={`Не короче ${MIN_PASSWORD_LENGTH} символов`}
        required
      >
        {(aria) => (
          <TextInput
            {...aria}
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            autoFocus
            required
          />
        )}
      </Field>

      <Field label="Повторите пароль" required>
        {(aria) => (
          <TextInput
            {...aria}
            name="passwordConfirm"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            required
          />
        )}
      </Field>

      <label className="flex cursor-pointer items-start gap-2.5 text-[0.8125rem] leading-relaxed text-ink-muted">
        <input
          type="checkbox"
          name="consent"
          required
          className="mt-0.5 size-4 shrink-0 accent-[#540016]"
        />
        <span>
          Согласен на обработку персональных данных: ФИО и email хранятся для
          доступа к обучению и связи с куратором.
        </span>
      </label>

      <SubmitButton />
    </form>
  )
}
